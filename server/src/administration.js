import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { deleteUser, eligible, password, revokeSessions, roleProfiles, roles, safeUser } from './auth.js'
import { write } from './db.js'
import { removeEmployerPhotos } from './employer-team.js'
import { assert, data, email, find, id, input, match, optionalText, publicJob, query, text, url } from './http.js'
import { activity, notify } from './mail.js'
import { applicantStatus, applySchema, blogSchema, employeeSchema, invoiceSchema, profileSchema, requestSchema, serviceSchema, testimonialSchema } from './schemas.js'
import { alertForJob, applicationView, createApplication, ownJob, portalJob, profileRoutes, removeJob, saveJob, updateApplicant } from './recruitment.js'
import { dashboard, directorDecision, lifecycle, manage, projectEvent, projectList, projectOptions, projectView, saveProject, uploadProject } from './projects.js'

const mutation = (fn) => data((req) => write((db) => fn(db,req)))
export const adminRouter = Router()
export const clientRouter = Router()
export const notificationsRouter = Router()

notificationsRouter.get('/', query((db,req) => db.list('notifications',{ userId:req.user.id })))
notificationsRouter.patch('/read-all', mutation(async (db,req) => {
  for (const note of await db.list('notifications',{ userId:req.user.id,read:false })) await db.patch('notifications',note.id,{ read:true })
  return { message:'Notifications marked as read.' }
}))
notificationsRouter.patch('/:id', mutation(async (db,req) => {
  const note = await find(db,'notifications',req.params.id)
  assert(note.userId === req.user.id,404,'Notification unavailable.')
  return db.patch('notifications',note.id,{ read:true })
}))
profileRoutes(clientRouter)
const myProjects = async (db,clientId) => Promise.all((await db.list('projects',{ clientId,draft:false })).filter((project) => !project.deletedAt).map((project) => projectView(db,project,'client')))
clientRouter.get('/dashboard', query(async (db,req) => {
  const [projects,invoices,requests] = await Promise.all([myProjects(db,req.user.id),db.list('invoices',{ clientId:req.user.id }),db.list('service_requests',{ clientId:req.user.id })])
  return { projects, counts:{ 'Active projects':projects.filter((p) => !['Completed','Cancelled'].includes(p.status)).length, 'Open requests':requests.filter((item) => item.status !== 'Resolved').length, 'Unpaid invoices':invoices.filter((item) => ['Open','Overdue'].includes(item.status)).length } }
}))
clientRouter.get('/projects', query((db,req) => myProjects(db,req.user.id)))
clientRouter.get('/projects/:id', query(async (db,req) => {
  const project = await find(db,'projects',req.params.id)
  assert(project.clientId === req.user.id && !project.draft && !project.deletedAt,404,'Project unavailable.')
  return projectView(db,project,'client')
}))
clientRouter.get('/invoices', query((db,req) => db.list('invoices',{ clientId:req.user.id })))
clientRouter.get('/requests', query((db,req) => db.list('service_requests',{ clientId:req.user.id })))
clientRouter.post('/requests', mutation(async (db,req) => {
  const body = input(requestSchema,req.body)
  assert(body.type !== 'Project feedback' || body.projectId,400,'Select a project to send feedback.')
  const project = body.projectId ? await find(db,'projects',body.projectId) : null
  assert(!project || (project.clientId === req.user.id && !project.draft && !project.deletedAt),404,'Project unavailable.')
  const record = await db.put('service_requests',{ ...body,clientId:req.user.id,status:'Open' })
  if (project) await notify(db,project.directorId,body.type + ' · ' + project.title,body.description,'/director/projects/' + project.id,true)
  else for (const admin of await db.list('users',{ role:'admin' })) await notify(db,admin.id,body.type,body.title,'/admin/requests')
  return record
}))
adminRouter.get('/dashboard', query(async (db) => {
  const [users,jobs,apps,projects] = await Promise.all(['users','jobs','applications','projects'].map(async (table) => (await db.list(table)).filter((item) => !item.deletedAt)))
  const roleCounts = roles.map((role) => ({ label:role,value:users.filter((user) => user.role === role).length }))
  const monthly = Array.from({ length:6 },(_,i) => {
    const date = new Date()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() - 5 + i)
    const key = date.toISOString().slice(0,7)
    return { label:date.toLocaleString('en',{ month:'short',timeZone:'UTC' }),value:apps.filter((item) => item.createdAt.startsWith(key)).length }
  })
  const flow = await dashboard(db,projects)
  const active = flow.projects.filter((item) => !['Completed','Cancelled','Draft','Rejected'].includes(item.status))
  const pipeline = [...Map.groupBy(apps,(item) => item.status)].map(([label,group]) => ({ label,value:group.length }))
  return { counts:{ Users:users.length,'Jobs posted':jobs.length,'Live jobs':jobs.filter(publicJob).length,Applications:apps.length,'Active projects':active.length,'Pending approvals':users.filter((item) => !item.approved && !item.blocked).length+jobs.filter((item) => item.approval === 'Pending').length }, roleCounts,monthly,pipeline,flow }
}))
adminRouter.get('/users', query(async (db,req) => (await db.list('users')).filter((person) => !person.deletedAt && match(req.query.q,person.name,person.email,person.role)).map(safeUser)))
adminRouter.post('/users', mutation(async (db,req) => {
  const { password:raw,...body } = input(z.object({ name:text(100),email,phone:optionalText(35),password,role:z.enum(roles),approved:z.boolean().optional().default(true) }),req.body)
  assert(!(await db.list('users',{ email:body.email })).length,409,'This email is already registered.')
  const user = await db.put('users',{ ...body,passwordHash:await bcrypt.hash(raw,12),blocked:false,verified:true,emailNotifications:true })
  if (roleProfiles[user.role]) await db.put(roleProfiles[user.role],{ id:user.id,userId:user.id,name:user.name,email:user.email,phone:user.phone })
  await activity(db,req.user,'Created user','users',user.id,body.role)
  return safeUser(user)
}))
adminRouter.patch('/users/:id', mutation(async (db,req) => {
  const body = input(z.object({ name:text(100).optional(),phone:optionalText(35).optional(),role:z.enum(roles).optional(),approved:z.boolean().optional(),blocked:z.boolean().optional() }),req.body)
  const user = await find(db,'users',req.params.id)
  assert(!user.deletedAt,404,'User unavailable.')
  const roleChanged = body.role && user.role !== body.role
  assert(user.id !== req.user.id || (!roleChanged && body.approved !== false && body.blocked !== true),400,'You cannot lock or demote your own administrator account.')
  if (roleChanged) {
    if (user.role === 'employer') await removeEmployerPhotos(db,user.id)
    if (roleProfiles[user.role]) await db.remove(roleProfiles[user.role],user.id)
    if (roleProfiles[body.role]) await db.put(roleProfiles[body.role],{ id:user.id,userId:user.id,name:body.name || user.name,email:user.email,phone:body.phone || user.phone })
  }
  if (roleChanged || body.blocked === true || body.approved === false) await revokeSessions(db,user.id)
  const updated = await db.patch('users',user.id,body)
  if (body.approved === true && !user.approved) await notify(db,user.id,'Your account has been approved','You can sign in after verifying your email.','/login',true)
  await activity(db,req.user,'Updated user','users',user.id)
  return safeUser(updated)
}))
adminRouter.delete('/users/:id', mutation(async (db,req) => {
  const user = await find(db,'users',req.params.id)
  assert(!user.deletedAt,404,'User unavailable.')
  assert(user.id !== req.user.id,400,'You cannot delete the current administrator account.')
  if (user.role === 'jobseeker') await deleteUser(db,user)
  else {
    const deletedAt = new Date().toISOString()
    await revokeSessions(db,user.id)
    if (user.role === 'employer') await removeEmployerPhotos(db,user.id)
    if (roleProfiles[user.role]) await db.remove(roleProfiles[user.role],user.id)
    for (const table of ['auth_tokens','notifications']) {
      for (const row of await db.list(table,{ userId:user.id })) await db.remove(table,row.id)
    }
    for (const job of await db.list('jobs',{ employerId:user.id,open:true })) await db.patch('jobs',job.id,{ open:false })
    await db.patch('users',user.id,{ approved:false,blocked:true,verified:false,email:'deleted+' + user.id + '@techniact.example',passwordHash:'',phone:'',name:'Deactivated account',deletedAt })
  }
  await activity(db,req.user,'Deleted user','users',user.id)
  return { message:'User deleted.' }
}))
adminRouter.get('/jobs', query(async (db) => (await db.list('jobs')).filter((job) => !job.deletedAt).map(portalJob)))
adminRouter.get('/jobs/:id', query(async (db,req) => portalJob(await ownJob(db,req,req.params.id))))
adminRouter.post('/jobs', mutation(async (db,req) => {
  const employer = await db.get('users',input(id,req.body?.employerId))
  assert(employer?.role === 'employer' && eligible(employer),400,'Choose an approved employer.')
  return saveJob(db,req.user,req.body,undefined,employer.id)
}))
adminRouter.put('/jobs/:id', mutation(async (db,req) => saveJob(db,req.user,req.body,await ownJob(db,req,req.params.id))))
adminRouter.patch('/jobs/:id/approval', mutation(async (db,req) => {
  const job = await ownJob(db,req,req.params.id)
  const { approval, reason } = input(z.object({ approval:z.enum(['Approved','Rejected']),reason:optionalText(1500) }),req.body)
  assert(approval !== 'Rejected' || reason,400,'Enter a reason for rejection.')
  const updated = await db.patch('jobs',job.id,{ approval,approvalReason:reason })
  if (job.approval !== approval) {
    await notify(db,job.employerId,'Job ' + approval.toLowerCase(),job.title + (reason ? ' · ' + reason : ''),'/employer/jobs/' + job.id,true)
    await alertForJob(db,updated)
    await activity(db,req.user,'Job ' + approval.toLowerCase(),'jobs',job.id,reason)
  }
  return updated
}))
adminRouter.patch('/jobs/:id/close', mutation(async (db,req) => {
  const job = await ownJob(db,req,req.params.id)
  const { open } = input(z.object({ open:z.boolean().optional().default(false) }),req.body || {})
  const updated = await db.patch('jobs',job.id,{ open })
  await activity(db,req.user,open ? 'Opened job' : 'Closed job','jobs',job.id)
  if (open) await alertForJob(db,updated)
  return updated
}))
adminRouter.delete('/jobs/:id', mutation(async (db,req) => removeJob(db,req.user,await ownJob(db,req,req.params.id))))
adminRouter.get('/applications', query(async (db) => Promise.all((await db.list('applications')).map((item) => applicationView(db,item,true)))))
adminRouter.get('/candidates/:id/resumes', query(async (db,req) => {
  const candidate = await find(db,'users',req.params.id)
  assert(candidate.role === 'jobseeker',404,'Candidate unavailable.')
  return db.list('resumes',{ userId:candidate.id })
}))
adminRouter.post('/applications', mutation(async (db,req) => {
  const { userId,...values } = input(applySchema.extend({ userId:id }),req.body)
  const candidate = await find(db,'users',userId)
  assert(candidate.role === 'jobseeker' && eligible(candidate),400,'Choose an active candidate.')
  return createApplication(db,candidate,values,req.user)
}))
adminRouter.patch('/applications/:id/status', mutation((db,req) => updateApplicant(db,req,req.params.id,input(applicantStatus,req.body))))
adminRouter.delete('/applications/:id', mutation(async (db,req) => {
  const app = await find(db,'applications',req.params.id)
  for (const table of ['application_status_history','interviews']) {
    for (const row of await db.list(table,{ applicationId:app.id })) await db.remove(table,row.id)
  }
  await db.remove('applications',app.id)
  await activity(db,req.user,'Deleted application','applications',app.id)
  return { message:'Application deleted.' }
}))
adminRouter.patch('/applications/:id/conversion', mutation(async (db,req) => {
  const app = await find(db,'applications',req.params.id)
  assert(app.status === 'Selected' && app.conversionStatus === 'Pending',409,'There is no pending conversion.')
  const { approved, workEmail } = input(z.object({ approved:z.boolean(),workEmail:email.optional() }),req.body)
  assert(!approved || workEmail,400,'Enter the work email to publish on the employee profile.')
  const job = await find(db,'jobs',app.jobId)
  if (approved) {
    const profile = await db.get('jobseeker_profiles',app.userId)
    await db.put('employees', { name:app.name,title:job.title,employeeCode:'NX-' + app.id.slice(0,8).toUpperCase(),department:job.department,location:job.location,
      level:job.level,years:0,email:workEmail,phone:'',bio:'Joined the ' + job.department + ' team.',skills:profile?.skills || job.skills,
      certifications:profile?.certifications || [],education:[],experience:[],projects:[],photo:'',linkedin:'',github:'',managedBy:job.employerId })
  }
  await activity(db,req.user,approved ? 'Approved conversion' : 'Rejected conversion','applications',app.id)
  await notify(db,job.employerId,'Employee conversion ' + (approved ? 'approved' : 'rejected'),app.name,'/employer/jobs/' + job.id,true)
  return db.patch('applications',app.id,{ conversionStatus:approved ? 'Approved' : 'Rejected' })
}))
adminRouter.get('/projects',query(async (db) => projectList(db,await db.list('projects'))))
adminRouter.get('/projects/:id',query(async (db,req) => projectView(db,await manage(db,req,req.params.id),'admin')))
adminRouter.post('/projects',mutation(async (db,req) => {
  const director = await db.get('users',input(id,req.body.directorId))
  assert(director?.role === 'director' && eligible(director),400,'Choose an approved director.')
  return saveProject(db,req,req.body,undefined,director.id)
}))
adminRouter.patch('/projects/:id',mutation(async (db,req) => saveProject(db,req,req.body,await manage(db,req,req.params.id))))
adminRouter.patch('/projects/:id/review',mutation(directorDecision))
adminRouter.patch('/projects/:id/lifecycle',mutation(lifecycle))
adminRouter.patch('/projects/:id/override',mutation(async (db,req) => {
  const body = input(z.object({ assignmentId:id,status:z.enum(['Reassigned','Under Review','In Progress','Changes Requested','Rejected','Cancelled']),reason:text(2500) }),req.body)
  const project = await manage(db,req,req.params.id)
  const assignment = await find(db,'project_assignments',body.assignmentId)
  assert(assignment.projectId === project.id && !project.draft && !project.cancelled,409,'Assignment unavailable.')
  assert(!['Rejected','Cancelled'].includes(assignment.status) || body.status === 'Reassigned',409,'Reassign rejected or cancelled work first.')
  const updated = await db.patch('project_assignments',assignment.id,{ status:body.status })
  await projectEvent(db,req.user,project,assignment,body.status,'Admin override · ' + body.reason)
  await notify(db,assignment.employerId,'Assignment updated',project.title + ' · ' + body.status,'/employer/projects/' + assignment.id,true)
  await notify(db,project.directorId,'Assignment updated',project.title + ' · ' + body.status,'/director/projects/' + project.id,true)
  return updated
}))
adminRouter.delete('/projects/:id',mutation(async (db,req) => {
  const project = await manage(db,req,req.params.id)
  await db.patch('projects',project.id,{ deletedAt:new Date().toISOString() })
  await activity(db,req.user,'Deleted project','projects',project.id)
  return { message:'Project deleted.' }
}))
adminRouter.post('/uploads',...uploadProject)
adminRouter.get('/options',query(projectOptions))
const crud = [
  ['employees','employees',employeeSchema],['services','services',serviceSchema],['posts','blog_posts',blogSchema],
  ['testimonials','testimonials',testimonialSchema],['invoices','invoices',invoiceSchema],
]
for (const [path,table,schema] of crud) {
  adminRouter.get('/' + path,query((db) => db.list(table)))
  adminRouter.get('/' + path + '/:id',query((db,req) => find(db,table,req.params.id)))
  for (const method of ['post','put']) adminRouter[method]('/' + path + (method === 'put' ? '/:id' : ''),mutation(async (db,req) => {
    const body = input(schema,req.body)
    if (table === 'invoices') {
      const client = await find(db,'users',body.clientId)
      assert(client.role === 'client',400,'Choose a client.')
    }
    const current = req.params.id && await find(db,table,req.params.id)
    const row = await db.put(table,{ ...current,...body })
    await activity(db,req.user,current ? 'Updated ' + path : 'Created ' + path,table,row.id)
    return row
  }))
  adminRouter.delete('/' + path + '/:id',mutation(async (db,req) => {
    const row = await find(db,table,req.params.id)
    if (table === 'employees') {
      for (const project of await db.list('projects')) if (project.teamIds?.includes(row.id)) await db.patch('projects',project.id,{ teamIds:project.teamIds.filter((id) => id !== row.id) })
    }
    await db.remove(table,row.id)
    await activity(db,req.user,'Deleted ' + path,table,row.id)
    return { message:'Record deleted.' }
  }))
}
adminRouter.get('/clients',query((db) => db.list('client_profiles')))
adminRouter.put('/clients/:id',mutation(async (db,req) => {
  const client = await find(db,'users',req.params.id)
  assert(client.role === 'client' && !client.deletedAt,404,'Client unavailable.')
  return db.put('client_profiles',{ ...input(profileSchema,req.body),id:client.id,userId:client.id,email:client.email })
}))
for (const [path,table] of [['requests','service_requests'],['activity','activity_logs'],['contact','contact_messages'],['newsletter','newsletter_subscribers']]) {
  adminRouter.get('/' + path,query((db) => db.list(table)))
}
adminRouter.patch('/requests/:id',mutation(async (db,req) => {
  const record = await find(db,'service_requests',req.params.id)
  const body = input(z.object({ status:z.enum(['Open','In Progress','Resolved']),response:optionalText(3000) }),req.body)
  await notify(db,record.clientId,record.title + ' · ' + body.status,body.response || 'Your request was updated.','/client/requests',true)
  await activity(db,req.user,'Updated request','service_requests',record.id,body.status)
  return db.patch('service_requests',record.id,body)
}))
adminRouter.get('/settings',query((db) => db.get('settings','site')))
adminRouter.put('/settings',mutation(async (db,req) => {
  const body = input(z.object({ companyName:text(120),contactEmail:email,linkedin:url,github:url }),req.body)
  await activity(db,req.user,'Updated site settings','settings','site')
  return db.put('settings',{ ...body,id:'site' })
}))
