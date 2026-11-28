import { z } from 'zod'
import { arrangements, departments, jobTypes, levels, locations } from '../../shared/content.js'
import { amount, date, email, id, optionalText, tags, text, timestamp, url } from './http.js'
export { arrangements, departments, jobTypes, levels, locations }
export const statuses = ['Applied','Under Review','Shortlisted','Interview Scheduled','Rejected','Selected','Withdrawn']
export const priorities = ['Low','Medium','High','Critical']
const slug = text(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const optionalDate = z.union([date, z.literal('')]).optional().default('')
const paragraphs = z.array(text(3500)).max(20).optional().default([])
const experience = z.object({ title: text(140), company: text(140), period: text(80), description: optionalText(1000) })
export const profileSchema = z.object({
  name:text(100), phone:optionalText(35), photo:url, headline:optionalText(150), summary:optionalText(2000),
  education:tags, experience:z.array(experience).max(20).optional().default([]), skills:tags, certifications:tags,
  languages:tags, expectedSalary:amount.optional(), preferredLocation:optionalText(120),
  linkedin:url, github:url, portfolio:url, company:optionalText(140), website:url, address:optionalText(220), title:optionalText(140),
})
export const employeeSchema = z.object({
  name:text(100), title:text(120), employeeCode:text(35), department:text(100), location:text(120),
  level:z.enum(levels), years:z.coerce.number().int().min(0).max(70), photo:url, email, phone:optionalText(35),
  bio:text(3000), skills:tags, education:tags, certifications:tags, experience:z.array(experience).max(20).optional().default([]),
  projects:tags, linkedin:url, github:url,
})
export const baseJob = z.object({
  title:text(140), department:text(100), location:text(120), type:z.enum(jobTypes), level:z.enum(levels),
  arrangement:z.enum(arrangements), salaryMin:amount, salaryMax:amount, skills:tags, description:text(5000),
  responsibilities:paragraphs, requirements:paragraphs, benefits:paragraphs, deadline:date, questions:tags,
})
export const jobSchema = baseJob.refine((job) => job.salaryMax >= job.salaryMin, 'Maximum salary must be at least the minimum.')
export const applySchema = z.object({
  jobId:id, resumeId:id, coverLetter:optionalText(5000), expectedSalary:amount.optional(),
  noticePeriod:optionalText(90), availability:optionalDate,
  answers:z.array(z.object({ questionId:id, answer:text(2000) })).max(30).optional().default([]),
})
export const applicantStatus = z.object({
  status:z.enum(statuses.filter((status) => !['Applied','Withdrawn'].includes(status))), feedback:optionalText(2000),
  interviewAt:timestamp.optional(), interviewLink:url, note:optionalText(2000), rating:z.coerce.number().int().min(1).max(5).optional(),
})
export const projectSchema = z.object({
  title:text(160), description:text(7500), department:text(100), skills:tags, priority:z.enum(priorities),
  budget:amount, startDate:date, deadline:date, clientId:z.union([id, z.literal('')]).optional().default(''),
  employerIds:z.array(id).max(20).optional().default([]), teamIds:z.array(id).max(50).optional().default([]),
  staffing:z.array(z.object({ employerId:id,employeeIds:z.array(id).max(50) })).max(20).optional().default([]),
  attachments:z.array(id).max(10).optional().default([]), draft:z.boolean().optional().default(false),
  milestones:z.array(z.object({ title:text(160), deadline:date, done:z.boolean().optional().default(false) })).max(20).optional().default([]),
}).refine(({ startDate, deadline }) => deadline >= startDate, 'Deadline must be on or after the start date.')
export const requestSchema = z.object({ title:text(160), description:text(5000), type:z.enum(['Service request','Support ticket','Project feedback']), projectId:z.union([id, z.literal('')]).optional().default('') })
export const invoiceSchema = z.object({ clientId:id, number:text(40), title:text(160), amount, dueDate:date, status:z.enum(['Open','Paid','Overdue','Void']) })
export const serviceSchema = z.object({ slug, name:text(100), icon:optionalText(40), description:text(600), detail:text(7000), capabilities:tags })
export const blogSchema = z.object({ slug, title:text(170), category:text(100), date, description:text(600), body:paragraphs, icon:optionalText(40), published:z.boolean().optional().default(true) })
export const testimonialSchema = z.object({ quote:text(1600), name:text(120), role:text(150), published:z.boolean().optional().default(true) })
