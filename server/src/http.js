import { z } from 'zod'
import { read } from './db.js'

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export function assert(condition, status, message) {
  if (!condition) throw new HttpError(status, message)
}
export const id = z.string().trim().min(1).max(100)
export const text = (max = 250) => z.string().trim().min(1).max(max)
export const optionalText = (max = 250) => z.string().trim().max(max).optional().default('')
export const email = z.email().max(254).transform((value) => value.toLowerCase())
export const date = z.iso.date()
export const timestamp = z.iso.datetime({ offset: true })
export const url = z.union([z.literal(''), z.url({ protocol: /^https?$/ })]).optional().default('')
export const amount = z.coerce.number().min(0).max(10_000_000)
export const tags = z.array(text(80)).max(30).optional().default([])
export function input(schema, value) {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new HttpError(400, [issue.path.join('.'), issue.message].filter(Boolean).join(' · '))
  }
  return parsed.data
}
export async function find(store, name, recordId) {
  const row = await store.get(name, recordId)
  assert(row, 404, 'Record not found.')
  return row
}
export const page = (items, query) => {
  const limit = Math.min(60, Math.max(1, Number.parseInt(query.limit, 10) || 9))
  const total = items.length
  const pages = Math.max(1, Math.ceil(total / limit))
  const current = Math.min(pages, Math.max(1, Number.parseInt(query.page, 10) || 1))
  return { items: items.slice((current - 1) * limit, current * limit), total, page: current, pages, limit }
}
export const match = (q, ...values) => !q || values.flat(Infinity).join(' ').toLowerCase().includes(String(q).trim().toLowerCase())
export const today = () => new Date().toISOString().slice(0, 10)
export const publicJob = (job) => !job.deletedAt && job.approval === 'Approved' && job.open && job.deadline >= today()
export const data = (fn) => async (req, res) => res.json(await fn(req))
export const query = (fn) => data((req) => read((store) => fn(store, req)))
