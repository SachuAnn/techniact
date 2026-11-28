import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { write } from './db.js'
import { assert, data, email, find, input, match, optionalText, page, publicJob, query, text } from './http.js'

export const publicRouter = Router()
export async function listedJobs(db, q) {
  const filterKeys = ['department','type','level','arrangement']
  const jobs = (await db.list('jobs')).filter((job) => publicJob(job)
    && match(q.q, job.title, job.description, job.department, job.skills)
    && match(q.location,job.location)
    && filterKeys.every((key) => !q[key] || job[key] === q[key])
    && (!q.min || job.salaryMax >= Number(q.min)) && (!q.max || job.salaryMin <= Number(q.max)))
  return jobs.sort((a,b) => q.sort === 'deadline' ? a.deadline.localeCompare(b.deadline) : b.createdAt.localeCompare(a.createdAt))
}
const visibleJob = ({ employerId, approvalReason, ...job }) => job
publicRouter.get('/jobs', query(async (db, req) => page((await listedJobs(db, req.query)).map(visibleJob), req.query)))
publicRouter.get('/jobs/:id', query(async (db, req) => {
  const job = await find(db, 'jobs', req.params.id)
  assert(publicJob(job), 404, 'This opening is unavailable.')
  const [similar, questions] = await Promise.all([listedJobs(db, { department: job.department }), db.list('screening_questions', { jobId:job.id })])
  return { job:visibleJob(job), similar:similar.filter((item) => item.id !== job.id).slice(0, 3).map(visibleJob), questions:questions.sort((a,b) => a.position-b.position) }
}))
publicRouter.get('/employees', query(async (db, req) => {
  const q = req.query
  const workers = (await db.list('employees')).filter((person) => match(q.q, person.name, person.title, person.skills)
    && match(q.location,person.location) && ['department','level'].every((key) => !q[key] || person[key] === q[key]))
  workers.sort((a,b) => q.sort === 'experience' ? b.years-a.years || a.name.localeCompare(b.name) : a.name.localeCompare(b.name))
  const safe = workers.map(({ id, name, title, department, location, years, level, photo, skills }) => ({ id, name, title, department, location, years, level, photo, skills }))
  return page(safe, q)
}))
publicRouter.get('/employees/:id', query(async (db, req) => {
  const { managedBy, ...person } = await find(db,'employees',req.params.id)
  return person
}))
publicRouter.get('/content', query(async (db) => {
  const [services, posts, testimonials, settings] = await Promise.all([db.list('services'), db.list('blog_posts'), db.list('testimonials'), db.get('settings','site')])
  return { services:services.sort((a,b) => (a.order || 0)-(b.order || 0)), posts:posts.filter((post) => post.published).sort((a,b) => b.date.localeCompare(a.date)), testimonials:testimonials.filter((item) => item.published), settings }
}))
const publicLimit = rateLimit({ windowMs: 60 * 60_000, limit:20, message:{ message:'Too many submissions. Try again later.' } })
publicRouter.post('/contact', publicLimit, data((req) => {
  const body = input(z.object({ name:text(100), email, organization:optionalText(150), topic:text(120), message:text(4000), consent:z.literal(true) }), req.body)
  return write(async (db) => { await db.put('contact_messages', body); return { message:'Your inquiry has been received.' } })
}))
publicRouter.post('/newsletter', publicLimit, data((req) => {
  const body = input(z.object({ email }), req.body)
  return write(async (db) => {
    if (!(await db.list('newsletter_subscribers', body)).length) await db.put('newsletter_subscribers', body)
    return { message:'You’re subscribed.' }
  })
}))
