import { Router } from 'express'
import { z } from 'zod'
import { teamEmployeeSlots, teamMemberId } from '../../shared/team.js'
import { write } from './db.js'
import { assert, data, find, id, input, optionalText, query, text, today } from './http.js'
import { activity, notify } from './mail.js'
import { eligible } from './auth.js'
import { ownedFiles, projectUpload, saveFile } from './files.js'
import { profileRoutes } from './recruitment.js'
import { priorities, projectSchema } from './schemas.js'

export const projectActions = {
  review: { from:['Posted','Reassigned'], to:'Under Review' },
  accept: { from:['Posted','Reassigned','Under Review'], to:'In Progress' },
  reject: { from:['Posted','Reassigned','Under Review'], to:'Rejected' },
  submit: { from:['In Progress','Changes Requested'], to:'Submitted for Review' },
  approve: { from:['Submitted for Review'], to:'Approved' },
  changes: { from:['Submitted for Review'], to:'Changes Requested' },
  decline: { from:['Submitted for Review'], to:'Rejected' },
  complete: { from:['Approved'], to:'Completed' },
  cancel: { from:['Posted','Reassigned','Under Review','In Progress','Submitted for Review','Changes Requested','Approved','Rejected'], to:'Cancelled' },
  reassign: { from:['Posted','Reassigned','Under Review','Rejected','Cancelled','In Progress','Changes Requested'], to:'Reassigned' },
}
const pending = ['Posted','Reassigned','Under Review']
const terminal = ['Completed','Cancelled','Rejected']
const mutation = (fn) => data((req) => write((db) => fn(db, req)))
const timestamp = () => new Date().toISOString()
export const rejectionReasons = ['Capacity constraints','Skills mismatch','Timeline conflict','Budget constraints','Other']
export const directorRouter = Router()
export const employerProjects = Router()
export const sharedProjects = Router()

export async function projectEvent(db, actor, project, assignment, status, comment = '') {
  const events = await db.list('project_status_history',{ projectId:project.id })
  const event = await db.put('project_status_history', { projectId:project.id, assignmentId:assignment?.id || '', actorId:actor.id, actorName:actor.name, status, comment, sequence:events.length + 1 })
  await activity(db, actor, status, assignment ? 'project_assignments' : 'projects', assignment?.id || project.id, comment)
  return event
}
function overall(project, assignments) {
  if (project.cancelled) return 'Cancelled'
  if (project.draft) return 'Draft'
  if (!assignments.length) return 'Posted'
  const states = assignments.map((item) => item.status)
  for (const status of ['Submitted for Review','Changes Requested','In Progress','Under Review','Reassigned','Posted','Approved','Completed','Rejected','Cancelled']) {
    if (states.includes(status)) return status
  }
  return 'Posted'
}
async function transition(db, req, project, assignment, action, comment = '', extra = {}) {
  const rule = projectActions[action]
  assert(rule?.from.includes(assignment.status), 409, 'Cannot ' + action + ' while the assignment is ' + assignment.status + '.')
  assert(!project.draft && (!project.cancelled || action === 'reassign'), 409, 'This project is unavailable.')
  if (action === 'accept') await projectEvent(db, req.user, project, assignment, 'Accepted', comment)
  const updated = await db.patch('project_assignments', assignment.id, { ...extra, status:rule.to, ...(action === 'accept' ? { acceptedAt:timestamp() } : {}) })
  await projectEvent(db, req.user, project, assignment, rule.to, comment)
  const recipient = req.user.role === 'employer' ? project.directorId : assignment.employerId
  const path = req.user.role === 'employer' ? '/director/projects/' + project.id : '/employer/projects/' + assignment.id
  await notify(db, recipient, project.title + ' · ' + rule.to, comment || 'The assignment status changed.', path, true)
  return updated
}
export async function manage(db, req, projectId) {
  const project = await find(db, 'projects', projectId)
  assert(!project.deletedAt && (req.user.role === 'admin' || project.directorId === req.user.id), 404, 'Project unavailable.')
  return project
}
async function assigned(db, req, recordId) {
  const assignment = await db.get('project_assignments', recordId) || (await db.list('project_assignments',{ projectId:recordId, employerId:req.user.id }))[0]
  assert(assignment?.employerId === req.user.id, 404, 'Assignment unavailable.')
  const project = await find(db,'projects',assignment.projectId)
  assert(!project.deletedAt,404,'Assignment unavailable.')
  return { assignment, project }
}
async function validateTeam(db, ids) {
  for (const id of ids) await find(db,'employees',id)
}
async function member(db, role, id) {
  const user = await db.get('users',id)
  assert(user?.role === role && eligible(user),400,'Select an approved ' + role + ' account.')
  return user
}
async function employerEmployees(db,employerId,profile) {
  const registered = (await db.list('employees',{ managedBy:employerId })).map(({ id,name,title }) => ({ id,name,designation:title }))
  const team = teamEmployeeSlots.flatMap((slot) => {
    const employee = profile?.team?.[slot]
    return employee ? [{ id:'team:' + teamMemberId(employee,slot),name:employee.name,designation:employee.designation }] : []
  })
  return [...team,...registered]
}
async function selectEmployees(db,employerId,ids,existing = []) {
  const profile = await db.get('employer_profiles',employerId)
  const available = new Map([...existing,...await employerEmployees(db,employerId,profile)].map((item) => [item.id,item]))
  return [...new Set(ids)].map((id) => {
    const employee = available.get(id)
    assert(employee,400,'Select employees from the assigned Employer’s team.')
    return employee
  })
}
async function addAssignment(db, req, project, employerId, status, employees) {
  const employer = await member(db,'employer',employerId)
  const profile = await db.get('employer_profiles',employerId)
  const assignment = await db.put('project_assignments',{ projectId:project.id, directorId:project.directorId, employerId,
    employerName:employer.name, employerCompany:profile?.company || '', employees, status, priority:project.priority, deadline:project.deadline })
  await projectEvent(db,req.user,project,assignment,status)
  await notify(db,employerId,'Project assignment',project.title,'/employer/projects/' + assignment.id,true)
  return assignment
}
export async function saveProject(db, req, values, existing, directorId = req.user.id) {
  const body = input(projectSchema,values)
  const { employerIds, attachments, milestones, staffing, ...fields } = body
  const previous = existing ? await db.list('project_assignments',{ projectId:existing.id }) : []
  const cancelled = new Set(previous.filter((item) => item.status === 'Cancelled').map((item) => item.employerId))
  const selected = [...new Set(employerIds)].filter((employerId) => !cancelled.has(employerId))
  assert(!existing?.cancelled,409,'Reopen this project before editing.')
  assert(!body.draft || !existing || existing.draft,409,'A posted project cannot return to draft.')
  assert(body.draft || selected.length,400,'Choose at least one employer.')
  const current = previous.filter((assignment) => assignment.status !== 'Cancelled')
  assert(!existing || existing.draft || current.every((assignment) => selected.includes(assignment.employerId)),400,'Use Reassign to move existing work to another employer.')
  if (body.clientId) await member(db,'client',body.clientId)
  const plans = new Map(staffing.map(({ employerId,employeeIds }) => [employerId,employeeIds]))
  assert(plans.size === staffing.length && [...plans.keys()].every((id) => selected.includes(id)),400,'Choose employees only for employers assigned to this project.')
  const employeesByEmployer = new Map()
  for (const employerId of selected) {
    const prior = current.find((item) => item.employerId === employerId)
    if (!prior) await member(db,'employer',employerId)
    const ids = plans.get(employerId) ?? existing?.staffing?.find((plan) => plan.employerId === employerId)?.employeeIds
    assert(body.draft || (prior && ids === undefined) || ids?.length,400,'Choose at least one employee for each assigned Employer.')
    if (ids !== undefined) employeesByEmployer.set(employerId,await selectEmployees(db,employerId,ids,prior?.employees))
  }
  await validateTeam(db, body.teamIds)
  const items = await ownedFiles(db,attachments,req.user,'project')
  const director = await db.get('users',existing?.directorId || directorId)
  const draftStaffing = body.draft ? [...employeesByEmployer].map(([employerId,employees]) => ({ employerId,employeeIds:employees.map((employee) => employee.id) })) : []
  const project = await db.put('projects',{ ...existing,...fields,directorId:director.id,directorName:director.name,employerIds:selected,staffing:draftStaffing,attachments:items,cancelled:false })
  for (const row of await db.list('milestones',{ projectId:project.id })) await db.remove('milestones',row.id)
  for (const [position,row] of milestones.entries()) await db.put('milestones',{ ...row,projectId:project.id,position })
  if (!existing || existing.draft !== body.draft) await projectEvent(db,req.user,project,null,body.draft ? 'Draft' : 'Posted')
  else await activity(db,req.user,'Edited project','projects',project.id)
  if (!body.draft) {
    for (const employerId of selected) {
      const assignment = previous.find((item) => item.employerId === employerId)
      const employees = employeesByEmployer.get(employerId)
      if (!assignment) await addAssignment(db,req,project,employerId,'Posted',employees)
      else await db.patch('project_assignments',assignment.id,{ deadline:project.deadline,priority:project.priority,...(employees ? { employees } : {}) })
    }
    if (body.clientId && (existing?.draft || existing?.clientId !== body.clientId)) {
      await notify(db,body.clientId,'Project added',project.title,'/client/projects/' + project.id)
    }
  }
  return project
}
export async function projectView(db, project, role, assignment) {
  const all = await db.list('project_assignments',{ projectId:project.id })
  const visible = assignment ? [assignment] : all
  const [comments, history, milestones, team] = await Promise.all([
    db.list('project_comments',{ projectId:project.id }), db.list('project_status_history',{ projectId:project.id }),
    db.list('milestones',{ projectId:project.id }), Promise.all((project.teamIds || []).map((id) => db.get('employees',id))),
  ])
  const submissions = (await Promise.all(visible.map((item) => db.list('project_submissions',{ assignmentId:item.id })))).flat()
  history.sort((a,b) => a.createdAt.localeCompare(b.createdAt) || (a.sequence || 0)-(b.sequence || 0))
  const publicTeam = team.filter(Boolean).map(({ id,name,title,photo }) => ({ id,name,title,photo }))
  const common = { ...project, status:assignment?.status || overall(project,all), milestones:milestones.sort((a,b) => a.position-b.position), team:publicTeam }
  if (role === 'client') {
    const { employerIds, teamIds, staffing, ...safe } = common
    return { ...safe, submissions:submissions.filter((sub) => visible.some((item) => item.approvedSubmissionId === sub.id)).map(({ id, files,version,createdAt }) => ({ id,files,version,createdAt })),
      progress:common.status === 'Completed' ? 100 : milestones.length ? Math.round(milestones.filter((item) => item.done).length/milestones.length*100) : 0,
      history:history.filter((event) => ['Posted','In Progress','Approved','Completed','Cancelled'].includes(event.status)).map(({ id,status,createdAt }) => ({ id,status,createdAt })) }
  }
  const { employerIds, staffing, ...employerSafe } = common
  return { ...(assignment ? employerSafe : common), assignments:visible, submissions, comments:comments.filter((item) => !assignment || item.assignmentId === assignment.id).reverse(),
    history:history.filter((event) => !assignment || !event.assignmentId || event.assignmentId === assignment.id) }
}
profileRoutes(directorRouter)
async function summarizeProjects(db,projects) {
  return Promise.all(projects.filter((project) => !project.deletedAt).map(async (project) => {
    const assignments = await db.list('project_assignments',{ projectId:project.id })
    const employers = assignments.filter((item) => item.status !== 'Cancelled').map((item) => ({
      id:item.employerId,name:item.employerName,company:item.employerCompany,status:item.status,employees:item.employees || [],
    }))
    return { project:{ ...project,status:overall(project,assignments),employers },assignments }
  }))
}
export async function projectList(db,projects) {
  return (await summarizeProjects(db,projects)).map((item) => item.project)
}
export async function dashboard(db, projects) {
  const summaries = await summarizeProjects(db,projects)
  const rows = summaries.map((item) => item.project)
  const assignments = summaries.flatMap((item) => item.assignments)
  const byEmployer = Map.groupBy(assignments,(item) => item.employerId)
  const counts = { 'Projects posted':rows.filter((item) => !item.draft).length, Pending:0, Accepted:0, Rejected:0, 'Under review':0, 'In progress':0, Completed:0, Overdue:0 }
  for (const item of assignments) {
    if (['Posted','Reassigned'].includes(item.status)) counts.Pending++
    if (item.acceptedAt) counts.Accepted++
    if (item.status === 'Rejected') counts.Rejected++
    if (item.status === 'Under Review') counts['Under review']++
    if (item.status === 'In Progress') counts['In progress']++
    if (item.status === 'Completed') counts.Completed++
    if (item.deadline < today() && !terminal.includes(item.status)) counts.Overdue++
  }
  const performance = [...byEmployer.values()].map((group) => {
    const submitted = group.filter((item) => item.submittedAt)
    return { name:group[0].employerName, assignments:group.length, acceptance:Math.round(group.filter((item) => item.acceptedAt).length / group.length * 100),
      onTime:submitted.length ? Math.round(submitted.filter((item) => item.submittedAt.slice(0,10) <= item.deadline).length/submitted.length*100) : null }
  })
  const apps = await db.list('applications')
  const jobs = (await db.list('jobs')).filter((job) => !job.deletedAt)
  return { projects:rows, counts, performance, hiring:{ jobs:jobs.length, applicants:apps.length, selected:apps.filter((item) => item.status === 'Selected').length } }
}
directorRouter.get('/dashboard', query(async (db,req) => dashboard(db,await db.list('projects',{ directorId:req.user.id }))))
export async function projectOptions(db,req) {
  const users = (await db.list('users')).filter(eligible)
  const list = (role) => users.filter((user) => user.role === role).map(({ id,name }) => ({ id,name }))
  const employers = await Promise.all(users.filter((user) => user.role === 'employer').map(async ({ id,name,email }) => {
    const profile = await db.get('employer_profiles',id)
    return { id,name,company:profile?.company || '',employees:await employerEmployees(db,id,profile),...(req.user.role === 'admin' ? { email } : {}) }
  }))
  return { employers,clients:list('client'),directors:list('director'),employees:(await db.list('employees')).map(({ id,name }) => ({ id,name })) }
}
directorRouter.get('/options',query(projectOptions))
directorRouter.post('/hiring-requests', mutation(async (db,req) => {
  const body = input(z.object({ employerId:id,title:text(140),description:text(3500) }),req.body)
  await member(db,'employer',body.employerId)
  await notify(db,body.employerId,'Hiring request · ' + body.title,body.description,'/employer/jobs',true)
  await activity(db,req.user,'Requested job opening','users',body.employerId,body.title)
  return { message:'Hiring request sent.' }
}))
directorRouter.get('/projects', query(async (db,req) => projectList(db,await db.list('projects',{ directorId:req.user.id }))))
directorRouter.get('/projects/:id', query(async (db,req) => projectView(db,await manage(db,req,req.params.id),req.user.role)))
directorRouter.post('/projects', mutation((db,req) => saveProject(db,req,req.body)))
directorRouter.patch('/projects/:id', mutation(async (db,req) => saveProject(db,req,req.body,await manage(db,req,req.params.id))))
export const uploadProject = [projectUpload, mutation((db,req) => saveFile(db,req.file,req.user.id,'project'))]
directorRouter.post('/uploads', ...uploadProject)
employerProjects.post('/uploads', ...uploadProject)
employerProjects.get('/projects', query(async (db,req) => {
  const rows = await db.list('project_assignments',{ employerId:req.user.id })
  return (await Promise.all(rows.map(async (item) => ({ ...item, project:await db.get('projects',item.projectId) })))).filter((item) => item.project && !item.project.deletedAt)
}))
employerProjects.get('/projects/:id', query(async (db,req) => {
  const { project,assignment } = await assigned(db,req,req.params.id)
  return projectView(db,project,'employer',assignment)
}))
for (const action of ['accept','reject','review']) {
  employerProjects.patch('/projects/:id/' + action, mutation(async (db,req) => {
    const { project,assignment } = await assigned(db,req,req.params.id)
    const body = input(z.object({ comment:action === 'accept' ? optionalText(2000) : text(2000), reason:z.enum(rejectionReasons).optional() }),req.body || {})
    assert(action !== 'reject' || body.reason,400,'Select a rejection reason and explain your decision.')
    const comment = body.reason ? body.reason + ' · ' + body.comment : body.comment
    const updated = await transition(db,req,project,assignment,action,comment,action === 'reject' ? { rejectionReason:body.reason, rejectionComment:body.comment } : {})
    if (body.comment) await db.put('project_comments',{ projectId:project.id,assignmentId:assignment.id,actorId:req.user.id,actorName:req.user.name,body:comment })
    return updated
  }))
}
employerProjects.post('/projects/:id/submit', mutation(async (db,req) => {
  const { project,assignment } = await assigned(db,req,req.params.id)
  const body = input(z.object({ files:z.array(id).min(1).max(10),notes:text(3000) }),req.body)
  const files = await ownedFiles(db,body.files,req.user,'project')
  const prior = await db.list('project_submissions',{ assignmentId:assignment.id })
  const submission = await db.put('project_submissions',{ assignmentId:assignment.id,files,notes:body.notes,version:prior.length+1 })
  return transition(db,req,project,assignment,'submit',body.notes,{ submissionId:submission.id,submittedAt:timestamp() })
}))
export async function directorDecision(db,req) {
  const project = await manage(db,req,req.params.id)
  const body = input(z.object({ assignmentId:id, action:z.enum(['approve','changes','decline','complete']), feedback:optionalText(3000) }),req.body)
  const item = await find(db,'project_assignments',body.assignmentId)
  assert(item.projectId === project.id,404,'Assignment unavailable.')
  assert(!['changes','decline'].includes(body.action) || body.feedback,400,'Enter feedback for the employer.')
  const patch = body.action === 'approve' ? { approvedSubmissionId:item.submissionId, approvedAt:timestamp() } : {}
  const updated = await transition(db,req,project,item,body.action,body.feedback,patch)
  if (body.action === 'complete' && overall(project,await db.list('project_assignments',{ projectId:project.id })) === 'Completed') {
    for (const milestone of await db.list('milestones',{ projectId:project.id,done:false })) await db.patch('milestones',milestone.id,{ done:true })
  }
  if (body.feedback) await db.put('project_comments',{ projectId:project.id,assignmentId:item.id,actorId:req.user.id,actorName:req.user.name,body:body.feedback })
  if (body.action === 'approve') await notify(db,project.clientId,'Approved deliverable',project.title,'/client/projects/' + project.id)
  return updated
}
export async function lifecycle(db,req) {
  const project = await manage(db,req,req.params.id)
  const body = input(z.object({ action:z.enum(['reassign','cancel','reopen']), assignmentId:id.optional(), employerId:id.optional(), employeeIds:z.array(id).max(50).optional(),reason:text(2500) }),req.body)
  const assignments = await db.list('project_assignments',{ projectId:project.id })
  if (body.action === 'cancel') {
    assert(!project.cancelled && (project.draft || assignments.some((item) => item.status !== 'Completed')),409,'This project cannot be cancelled.')
    for (const item of assignments.filter((item) => projectActions.cancel.from.includes(item.status))) await transition(db,req,project,item,'cancel',body.reason)
    await projectEvent(db,req.user,project,null,'Cancelled',body.reason)
    return db.patch('projects',project.id,{ cancelled:true })
  }
  if (body.action === 'reopen') {
    assert(project.cancelled,409,'Only cancelled projects can be reopened.')
    for (const item of assignments.filter((item) => item.status === 'Cancelled')) await transition(db,req,project,item,'reassign',body.reason,{ rejectionReason:'',rejectionComment:'',acceptedAt:null,submittedAt:null })
    await projectEvent(db,req.user,project,null,project.draft ? 'Draft' : 'Posted',body.reason)
    return db.patch('projects',project.id,{ cancelled:false })
  }
  assert(!project.cancelled && !project.draft && body.assignmentId && body.employerId,400,'Select an active project, an assignment, and an employer.')
  const original = assignments.find((item) => item.id === body.assignmentId)
  assert(original && projectActions.reassign.from.includes(original.status),409,'This assignment cannot be reassigned.')
  await member(db,'employer',body.employerId)
  assert(body.employeeIds?.length,400,'Choose at least one employee for the reassignment.')
  const employees = await selectEmployees(db,body.employerId,body.employeeIds)
  const target = assignments.find((item) => item.employerId === body.employerId)
  if (target && target.id !== original.id) {
    assert(['Rejected','Cancelled'].includes(target.status),409,'The target employer already has this project.')
    if (original.status !== 'Cancelled') await transition(db,req,project,original,'cancel',body.reason)
    await transition(db,req,project,target,'reassign',body.reason,{ rejectionReason:'',rejectionComment:'',acceptedAt:null,submittedAt:null,employees })
  } else if (target) {
    await transition(db,req,project,target,'reassign',body.reason,{ rejectionReason:'',rejectionComment:'',acceptedAt:null,submittedAt:null,employees })
  } else {
    if (original.status !== 'Cancelled') await transition(db,req,project,original,'cancel',body.reason)
    await addAssignment(db,req,project,body.employerId,'Reassigned',employees)
  }
  return db.patch('projects',project.id,{ employerIds:[...new Set([...assignments.map((item) => item.employerId),body.employerId])] })
}
directorRouter.patch('/projects/:id/review', mutation(directorDecision))
directorRouter.patch('/projects/:id/lifecycle', mutation(lifecycle))
sharedProjects.post('/:id/comments', mutation(async (db,req) => {
  const project = await find(db,'projects',req.params.id)
  const body = input(z.object({ assignmentId:id,body:text(3500) }),req.body)
  const assignment = await find(db,'project_assignments',body.assignmentId)
  assert(assignment.projectId === project.id && (req.user.role === 'admin' || project.directorId === req.user.id || assignment.employerId === req.user.id),404,'Comment thread unavailable.')
  assert(!project.draft && !project.cancelled && !project.deletedAt,409,'This comment thread is closed.')
  const comment = await db.put('project_comments',{ projectId:project.id,assignmentId:assignment.id,actorId:req.user.id,actorName:req.user.name,body:body.body })
  const employer = req.user.role === 'employer'
  await notify(db,employer ? project.directorId : assignment.employerId,'Project comment · ' + project.title,body.body,employer ? '/director/projects/' + project.id : '/employer/projects/' + assignment.id)
  return comment
}))
export async function deadlineReminders() {
  const threshold = new Date(Date.now() + 3*86400_000).toISOString().slice(0,10)
  await write(async (db) => {
    for (const item of await db.list('project_assignments')) {
      if (terminal.includes(item.status) || item.status === 'Approved' || item.deadline > threshold || item.deadline < today() || item.remindedDeadline === item.deadline) continue
      const project = await db.get('projects',item.projectId)
      if (!project || project.cancelled || project.deletedAt) continue
      await notify(db,item.employerId,'Project deadline approaching',project.title + ' is due ' + item.deadline + '.', '/employer/projects/' + item.id,true)
      await db.patch('project_assignments',item.id,{ remindedDeadline:item.deadline })
    }
  })
}
