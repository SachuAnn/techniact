import { Router } from 'express'
import { z } from 'zod'
import { read, write } from './db.js'
import { assert, data, find, id, input, match, optionalText, page, publicJob, query, text, today } from './http.js'
import { activity, notify } from './mail.js'
import { resumeUpload, saveFile } from './files.js'
import { applicantStatus, applySchema, employeeSchema, jobSchema, profileSchema, statuses } from './schemas.js'
import { listedJobs } from './public.js'
import { employerTeamRoutes } from './employer-team.js'

export const seekerRouter = Router()
export const hiringRouter = Router()
const mutation = (fn) => data((req) => write((db) => fn(db, req)))
export const profiles = { jobseeker:'jobseeker_profiles', employer:'employer_profiles', director:'director_profiles', client:'client_profiles' }
export const getProfile = (db, req) => db.get(profiles[req.user.role], req.user.id)
export async function putProfile(db,req) {
  const current = await getProfile(db,req)
  const { role,id:userId,email } = req.user
  return db.put(profiles[role],{
    ...input(profileSchema,req.body),id:userId,userId,email,
    ...(current?.createdAt ? { createdAt:current.createdAt } : {}),
    ...(role === 'employer' && current?.team ? { team:current.team } : {}),
    ...(role === 'employer' && current?.companyPhoto ? { companyPhoto:current.companyPhoto } : {}),
    ...(role === 'employer' && req.body.photo === undefined && current?.photo ? { photo:current.photo } : {}),
  })
}
export function profileRoutes(router) {
  router.get('/profile', query(getProfile))
  router.put('/profile', mutation(putProfile))
}
profileRoutes(seekerRouter)
profileRoutes(hiringRouter)
employerTeamRoutes(hiringRouter)
const searchQuery = z.object({ q:optionalText(160), department:optionalText(100), location:optionalText(120), type:optionalText(30),
  level:optionalText(30), arrangement:optionalText(30), min:optionalText(12), max:optionalText(12), sort:optionalText(20) })
seekerRouter.get('/dashboard', query(async (db, req) => {
  const userId = req.user.id
  const [profile, apps, bookmarks, resumes, jobs, notifications] = await Promise.all([
    getProfile(db, req), db.list('applications', { userId }), db.list('saved_jobs', { userId }), db.list('resumes', { userId }),
    listedJobs(db, {}), db.list('notifications', { userId }),
  ])
  const fields = ['name','phone','headline','summary','education','experience','skills','preferredLocation']
  const score = (job) => job.skills.filter((skill) => profile?.skills?.some((item) => item.toLowerCase() === skill.toLowerCase())).length
  const suggested = jobs.filter((job) => !apps.some((app) => app.jobId === job.id)).sort((a,b) => score(b)-score(a))
  return { counts:Object.fromEntries(statuses.map((status) => [status, apps.filter((app) => app.status === status).length])),
    saved:bookmarks.length, completion:Math.round((fields.filter((key) => profile?.[key]?.length).length + Number(resumes.length > 0)) / (fields.length+1)*100),
    recommended:suggested.slice(0, 4), notifications:notifications.slice(0,5) }
}))
seekerRouter.get('/resume', query((db, req) => db.list('resumes', { userId:req.user.id })))
seekerRouter.post('/resume', resumeUpload, mutation(async (db, req) => {
  const resumes = await db.list('resumes', { userId:req.user.id })
  assert(resumes.length < 20, 409, 'Remove an unused resume before adding another version.')
  const file = await saveFile(db, req.file, req.user.id, 'resume')
  return db.put('resumes', { userId:req.user.id, file, version:Math.max(0, ...resumes.map((item) => item.version))+1 })
}))
seekerRouter.delete('/resume/:id', mutation(async (db, req) => {
  const resume = await find(db, 'resumes', req.params.id)
  assert(resume.userId === req.user.id, 404, 'Resume unavailable.')
  assert(!(await db.list('applications', { resumeId:resume.id })).length, 409, 'This resume is attached to an application.')
  await db.remove('resumes', resume.id)
  await db.query('DELETE FROM files WHERE id=$1', [resume.file.id])
  return { message:'Resume removed.' }
}))
seekerRouter.get('/saved-jobs', query(async (db, req) => {
  const bookmarks = await db.list('saved_jobs', { userId:req.user.id })
  return (await Promise.all(bookmarks.map(async (item) => {
    const job = await db.get('jobs', item.jobId)
    return { ...item, job:job && { id:job.id, title:job.title, department:job.department, location:job.location, available:publicJob(job) } }
  })))
}))
seekerRouter.post('/saved-jobs/:id', mutation(async (db, req) => {
  const job = await find(db, 'jobs', req.params.id)
  assert(publicJob(job), 404, 'Job unavailable.')
  const where = { userId:req.user.id, jobId:job.id }
  const [saved] = await db.list('saved_jobs', where)
  return saved || db.put('saved_jobs', where)
}))
seekerRouter.delete('/saved-jobs/:id', mutation(async (db, req) => {
  const [saved] = await db.list('saved_jobs', { userId:req.user.id, jobId:req.params.id })
  if (saved) await db.remove('saved_jobs', saved.id)
  return { message:'Bookmark removed.' }
}))
seekerRouter.get('/saved-searches', query((db, req) => db.list('saved_searches', { userId:req.user.id })))
seekerRouter.post('/saved-searches', mutation(async (db, req) => {
  const body = input(z.object({ name:text(90), filters:searchQuery, alerts:z.boolean() }), req.body)
  assert((await db.list('saved_searches', { userId:req.user.id })).length < 20, 409, 'You can save up to 20 searches.')
  return db.put('saved_searches', { ...body, userId:req.user.id })
}))
seekerRouter.patch('/saved-searches/:id', mutation(async (db, req) => {
  const record = await find(db, 'saved_searches', req.params.id)
  assert(record.userId === req.user.id, 404, 'Search unavailable.')
  return db.patch('saved_searches', record.id, input(z.object({ alerts:z.boolean() }), req.body))
}))
seekerRouter.delete('/saved-searches/:id', mutation(async (db, req) => {
  const record = await find(db, 'saved_searches', req.params.id)
  assert(record.userId === req.user.id, 404, 'Search unavailable.')
  await db.remove('saved_searches', record.id)
  return { message:'Search removed.' }
}))
async function history(db, application, actor, status, feedback = '') {
  return db.put('application_status_history', { applicationId:application.id, actorId:actor.id, actorName:actor.name, status, feedback })
}
async function applicationView(db, application, internal = false) {
  const job = await db.get('jobs', application.jobId)
  const [events, interviews, candidate] = await Promise.all([db.list('application_status_history', { applicationId:application.id }),
    db.list('interviews', { applicationId:application.id }), internal ? db.get('users', application.userId) : undefined])
  const { notes, rating, ...visible } = application
  return { ...visible, ...(internal ? { notes, rating, candidate:candidate && { name:candidate.name,email:candidate.email,phone:candidate.phone } } : {}),
    job:job ? { id:job.id, title:job.title, department:job.department } : null, history:events.reverse(), interviews }
}
seekerRouter.get('/applications', query(async (db, req) => {
  const apps = await db.list('applications', { userId:req.user.id })
  return Promise.all(apps.map((item) => applicationView(db,item)))
}))
export async function createApplication(db, user, body, actor = user) {
  const job = await find(db, 'jobs', body.jobId)
  assert(publicJob(job), 409, 'This job is no longer accepting applications.')
  const where = { jobId:job.id, userId:user.id }
  assert(!(await db.list('applications', where)).length, 409, 'You already applied to this job.')
  const resume = await find(db, 'resumes', body.resumeId)
  assert(resume.userId === user.id, 400, 'Choose a resume from the candidate’s account.')
  const questions = await db.list('screening_questions', { jobId:job.id })
  assert(body.answers.length === new Set(body.answers.map((answer) => answer.questionId)).size && body.answers.every((answer) => questions.some((question) => question.id === answer.questionId)), 400, 'A screening question changed. Reload the application.')
  const profile = await db.get('jobseeker_profiles',user.id)
  const answers = body.answers.map((answer) => ({ ...answer, question:questions.find((item) => item.id === answer.questionId).label }))
  const application = await db.put('applications', { ...body, ...where, answers, jobTitle:job.title, status:'Applied', resumeFile:resume.file, name:profile?.name || user.name, email:user.email, phone:profile?.phone || user.phone })
  await history(db, application, actor, 'Applied')
  await notify(db, user.id, 'Application received', 'We received your application for ' + job.title + '.', '/jobseeker/applications', true)
  await notify(db, job.employerId, 'New applicant', application.name + ' applied for ' + job.title + '.', '/employer/jobs/' + job.id)
  if (actor.id !== user.id) await activity(db,actor,'Created application','applications',application.id)
  return application
}
seekerRouter.post('/applications', mutation((db,req) => createApplication(db,req.user,input(applySchema,req.body))))
seekerRouter.patch('/applications/:id/withdraw', mutation(async (db, req) => {
  const application = await find(db, 'applications', req.params.id)
  assert(application.userId === req.user.id, 404, 'Application unavailable.')
  assert(application.status === 'Applied' && !application.reviewedAt, 409, 'You can withdraw before review begins.')
  await history(db, application, req.user, 'Withdrawn')
  await notify(db, req.user.id, 'Application withdrawn', 'You withdrew your application for ' + application.jobTitle + '.', '/jobseeker/applications', true)
  return db.patch('applications', application.id, { status:'Withdrawn' })
}))
export async function saveJob(db, actor, values, existing, employerId = actor.id) {
  const { questions, ...body } = input(jobSchema, values)
  if (!existing || existing.deadline !== body.deadline) assert(body.deadline >= today(), 400, 'Choose a deadline on or after today.')
  const job = await db.put('jobs', { ...existing, ...body, employerId:existing?.employerId || employerId, approval:actor.role === 'admin' ? existing?.approval || 'Pending' : 'Pending', open:existing?.open ?? true, questions })
  for (const question of await db.list('screening_questions', { jobId:job.id })) await db.remove('screening_questions', question.id)
  for (const [position,label] of questions.entries()) await db.put('screening_questions', { jobId:job.id, label, position })
  await activity(db, actor, existing ? 'Updated job' : 'Created job', 'jobs', job.id)
  if (actor.role === 'employer') for (const admin of await db.list('users', { role:'admin' })) {
    await notify(db, admin.id, 'Job approval requested', job.title, '/admin/jobs')
  }
  return job
}
export async function ownJob(db, req, jobId, archived = false) {
  const job = await find(db, 'jobs', jobId)
  assert((archived || !job.deletedAt) && (req.user.role === 'admin' || job.employerId === req.user.id), 404, 'Job unavailable.')
  return job
}
export function portalJob(job) {
  const careersStatus = publicJob(job) ? 'Live' : !job.open ? 'Closed' : job.deadline < today() ? 'Expired' : 'Hidden'
  return { ...job,careersStatus }
}
hiringRouter.get('/jobs', query(async (db, req) => (await db.list('jobs', { employerId:req.user.id })).filter((job) => !job.deletedAt).map(portalJob)))
hiringRouter.get('/jobs/:id', query(async (db, req) => portalJob(await ownJob(db, req, req.params.id))))
hiringRouter.post('/jobs', mutation((db, req) => saveJob(db, req.user, req.body)))
hiringRouter.put('/jobs/:id', mutation(async (db, req) => saveJob(db, req.user, req.body, await ownJob(db, req, req.params.id))))
hiringRouter.patch('/jobs/:id/close', mutation(async (db, req) => {
  const job = await ownJob(db, req, req.params.id)
  await activity(db, req.user, 'Closed job', 'jobs', job.id)
  return db.patch('jobs', job.id, { open:false })
}))
export async function removeJob(db, actor, job) {
  await db.patch('jobs',job.id,{ open:false,deletedAt:new Date().toISOString() })
  for (const row of await db.list('saved_jobs',{ jobId:job.id })) await db.remove('saved_jobs',row.id)
  await activity(db, actor, 'Deleted job', 'jobs', job.id)
  return { message:'Job deleted.' }
}
hiringRouter.delete('/jobs/:id', mutation(async (db, req) => removeJob(db, req.user, await ownJob(db, req, req.params.id))))
hiringRouter.get('/jobs/:id/applications', query(async (db, req) => {
  const job = await ownJob(db, req, req.params.id)
  const rows = (await db.list('applications', { jobId:job.id })).filter((item) => match(req.query.q, item.name,item.email) && (!req.query.status || item.status === req.query.status))
  return Promise.all(rows.map((item) => applicationView(db,item,true)))
}))
export async function updateApplicant(db, req, applicationId, values) {
  const body = input(applicantStatus, values)
  const app = await find(db, 'applications', applicationId)
  await ownJob(db, req, app.jobId,req.user.role === 'admin')
  assert(app.status !== 'Withdrawn', 409, 'This application was withdrawn.')
  if (body.status === 'Interview Scheduled') assert(body.interviewAt && body.interviewLink && Date.parse(body.interviewAt) > Date.now(), 400, 'Provide a future interview time and an interview link.')
  const patch = { status:body.status, reviewedAt:app.reviewedAt || new Date().toISOString(), feedback:body.feedback || app.feedback }
  if (body.note) patch.notes = [...(app.notes || []), { body:body.note, by:req.user.name, at:new Date().toISOString() }]
  if (body.rating) patch.rating = body.rating
  if (body.interviewAt && body.status === 'Interview Scheduled') await db.put('interviews', { applicationId:app.id, at:body.interviewAt, link:body.interviewLink })
  if (app.status !== body.status || body.interviewAt) {
    await history(db, app, req.user, body.status, body.feedback)
    await notify(db, app.userId, 'Application update', app.jobTitle + ' · ' + body.status, '/jobseeker/applications', true)
  }
  await activity(db, req.user, 'Reviewed applicant', 'applications', app.id, body.status)
  return db.patch('applications', app.id, patch)
}
hiringRouter.patch('/applications/:id/status', mutation((db, req) => updateApplicant(db, req, req.params.id, req.body)))
hiringRouter.patch('/jobs/:id/applications/bulk', mutation(async (db, req) => {
  const job = await ownJob(db, req, req.params.id)
  const { ids, status } = input(z.object({ ids:z.array(id).min(1).max(50), status:z.enum(['Under Review','Shortlisted','Rejected','Selected']) }), req.body)
  const changed = []
  for (const id of new Set(ids)) {
    const app = await find(db, 'applications', id)
    assert(app.jobId === job.id, 400, 'An application belongs to another job.')
    changed.push(await updateApplicant(db, req, id, { status }))
  }
  return changed
}))
hiringRouter.post('/applications/:id/convert', mutation(async (db, req) => {
  const app = await find(db,'applications',req.params.id)
  await ownJob(db, req, app.jobId)
  assert(app.status === 'Selected' && !app.conversionStatus, 409, 'Select the candidate before requesting conversion.')
  await db.patch('applications',app.id,{ conversionStatus:'Pending' })
  for (const admin of await db.list('users',{ role:'admin' })) await notify(db,admin.id,'Employee conversion requested',app.name,'/admin/applications')
  return { message:'Conversion requested.' }
}))
hiringRouter.get('/employees', query((db) => db.list('employees')))
hiringRouter.post('/employees', mutation(async (db, req) => {
  const employee = await db.put('employees', { ...input(employeeSchema,req.body), managedBy:req.user.id })
  await activity(db,req.user,'Created employee','employees',employee.id)
  return employee
}))
hiringRouter.put('/employees/:id', mutation(async (db, req) => {
  const employee = await find(db,'employees',req.params.id)
  assert(employee.managedBy === req.user.id, 403, 'You can edit employee records managed by your company.')
  await activity(db,req.user,'Updated employee','employees',employee.id)
  return db.patch('employees',employee.id,input(employeeSchema,req.body))
}))
hiringRouter.get('/dashboard', query(async (db, req) => {
  const jobs = (await db.list('jobs', { employerId:req.user.id })).filter((job) => !job.deletedAt)
  const apps = (await Promise.all(jobs.map((job) => db.list('applications',{ jobId:job.id })))).flat()
  const assigned = await db.list('project_assignments',{ employerId:req.user.id })
  const projects = []
  for (const item of assigned) {
    const project = await db.get('projects',item.projectId)
    if (project && !project.deletedAt) projects.push({ ...item,title:project.title })
  }
  return { counts:{ 'Active jobs':jobs.filter(publicJob).length, Applicants:apps.length, Shortlisted:apps.filter((app) => app.status === 'Shortlisted').length, Hired:apps.filter((app) => app.status === 'Selected').length, 'Assigned projects':projects.length, 'Pending responses':projects.filter((project) => ['Posted','Under Review'].includes(project.status)).length }, jobs:jobs.slice(0,5), projects:projects.slice(0,5) }
}))
export async function alertForJob(db, job) {
  if (!publicJob(job)) return
  for (const saved of await db.list('saved_searches',{ alerts:true })) {
    if ((await listedJobs(db,saved.filters)).some((item) => item.id === job.id)
      && !(await db.list('notifications',{ userId:saved.userId, link:'/careers/' + job.id, jobAlert:true })).length) {
      const note = await notify(db,saved.userId,'New job matching your search',job.title + ' · ' + saved.name,'/careers/' + job.id,true)
      if (note) await db.patch('notifications',note.id,{ jobAlert:true })
    }
  }
}
export { applicationView, history }
