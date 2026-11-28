import { services } from '../../shared/content.js'
import { posts, testimonials } from './legacy-content.js'

const demoAccountIds = [
  'admin','director','director2','employer','employer2','client','client2',
  'jobseeker',...Array.from({ length:9 },(_,index) => 'jobseeker' + (index+2)),
]
const numbered = (prefix,count,start = 1) => new Set(Array.from({ length:count },(_,index) => prefix + (index+start)))

async function removeMatching(db,table,predicate) {
  const ids = new Set()
  for (const row of await db.list(table)) {
    if (!predicate(row)) continue
    await db.remove(table,row.id)
    ids.add(row.id)
  }
  return ids
}

async function removeLegacyDemo(db) {
  // The legacy fixtures had reserved IDs. Keep unrelated accounts and content.
  const users = new Set(demoAccountIds)
  const fixtureJobs = numbered('job-',17)
  const fixtureProjects = numbered('project-',5)
  const fixtureEmployees = numbered('employee-',24)

  const jobs = await removeMatching(db,'jobs',(item) => fixtureJobs.has(item.id) || users.has(item.employerId))
  const projects = await removeMatching(db,'projects',(item) => fixtureProjects.has(item.id) || users.has(item.directorId))
  await removeMatching(db,'employees',(item) => fixtureEmployees.has(item.id))
  for (const item of await db.list('employees')) {
    if (users.has(item.managedBy)) await db.patch('employees',item.id,{ managedBy:null })
  }

  const applications = await removeMatching(db,'applications',(item) => /^application-[0-9]-[01]$/.test(item.id) || users.has(item.userId))
  for (const table of ['application_status_history','interviews']) {
    await removeMatching(db,table,(item) => applications.has(item.applicationId))
  }
  await removeMatching(db,'screening_questions',(item) => jobs.has(item.jobId))
  await removeMatching(db,'saved_jobs',(item) => users.has(item.userId) || jobs.has(item.jobId))

  const assignments = await removeMatching(db,'project_assignments',(item) => projects.has(item.projectId) || users.has(item.employerId))
  for (const table of ['project_comments','project_status_history']) {
    await removeMatching(db,table,(item) => projects.has(item.projectId) || assignments.has(item.assignmentId))
  }
  await removeMatching(db,'project_submissions',(item) => assignments.has(item.assignmentId))
  await removeMatching(db,'milestones',(item) => projects.has(item.projectId))
  for (const project of await db.list('projects')) {
    const patch = {}
    if (users.has(project.clientId)) patch.clientId = ''
    if (project.employerIds?.some((id) => users.has(id))) patch.employerIds = project.employerIds.filter((id) => !users.has(id))
    if (project.teamIds?.some((id) => fixtureEmployees.has(id))) patch.teamIds = project.teamIds.filter((id) => !fixtureEmployees.has(id))
    if (Object.keys(patch).length) await db.patch('projects',project.id,patch)
  }

  for (const table of ['jobseeker_profiles','director_profiles','employer_profiles','client_profiles']) {
    await removeMatching(db,table,(item) => users.has(item.userId || item.id))
  }
  for (const table of ['saved_searches','resumes','notifications','sessions','auth_tokens']) {
    await removeMatching(db,table,(item) => users.has(item.userId))
  }
  await removeMatching(db,'invoices',(item) => users.has(item.clientId))
  await removeMatching(db,'service_requests',(item) => users.has(item.clientId))
  await removeMatching(db,'activity_logs',(item) => users.has(item.actorId))
  for (const id of users) await db.remove('users',id)

  const files = [...numbered('resume-file-',10,0),...numbered('brief-',5,0),'delivery-4']
  await db.query('DELETE FROM files WHERE id = ANY($1::text[]) OR (owner_id = ANY($2::text[]) AND scope <> $3)',[files,[...users],'project'])
  await db.remove('settings','demo-seed-v1')
}

export async function initializeSiteData(db) {
  const settings = await db.get('settings','site')
  const demo = await db.get('settings','demo-seed-v1')
  const oldBrand = /^nexatech(?: solutions)?$/i.test(settings?.companyName || '')
  if (demo) await removeLegacyDemo(db)

  if (demo || oldBrand) {
    for (const post of posts) {
      const saved = await db.get('blog_posts',post.slug)
      if (saved?.title === post.title && saved.description === post.description && JSON.stringify(saved.body) === JSON.stringify(post.body)) {
        await db.remove('blog_posts',post.slug)
      }
    }
    for (const [index,quote] of testimonials.entries()) {
      const id = 'testimonial-' + index
      const saved = await db.get('testimonials',id)
      if (saved?.quote === quote.quote && saved.name === quote.name && saved.role === quote.role) {
        await db.remove('testimonials',id)
      }
    }
  }

  if (!settings) {
    for (const [order,service] of services.entries()) {
      const existing = await db.list('services',{ slug:service.slug })
      if (!existing.length) await db.put('services',{ ...service,id:service.slug,order })
    }
    await db.put('settings',{ id:'site',companyName:'Techniact',contactEmail:'',linkedin:'',github:'' })
  } else if (oldBrand || settings.contactEmail === 'hello@nexatech.example') {
    await db.patch('settings','site',{
      companyName:oldBrand ? 'Techniact' : settings.companyName,
      contactEmail:settings.contactEmail === 'hello@nexatech.example' ? '' : settings.contactEmail,
    })
  }
}
