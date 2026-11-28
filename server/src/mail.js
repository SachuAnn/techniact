import nodemailer from 'nodemailer'
import { config } from './config.js'
import { read, write } from './db.js'

const transport = config.mail.host ? nodemailer.createTransport({
  host: config.mail.host, port: config.mail.port, secure: config.mail.port === 465,
  auth: config.mail.user ? { user: config.mail.user, pass: config.mail.password } : undefined,
}) : null

export async function mail(to, subject, text) {
  if (transport) return transport.sendMail({ from: config.mail.from, to, subject, text })
  if (config.production) throw new Error('SMTP is not configured')
  console.info('[development mail]', { to, subject, text })
}
export async function notify(db, userId, title, message, link = '', sendEmail = false) {
  if (!userId) return
  const user = await db.get('users', userId)
  if (!user || user.blocked) return
  return db.put('notifications', {
    userId, title, message, link, read: false,
    emailPending: sendEmail && user.emailNotifications !== false,
  })
}
export function activity(db, actor, action, model, targetId, detail = '') {
  return db.put('activity_logs', { actorId: actor.id, actorName: actor.name, action, model, targetId, detail })
}
let sending = false
export async function flushMail() {
  if (sending) return
  sending = true
  try {
    const pending = await read((db) => db.list('notifications', { emailPending: true }))
    for (const note of pending.slice(0, 30)) {
      try {
        const user = await read((db) => db.get('users', note.userId))
        if (user && user.emailNotifications !== false && !user.blocked) {
          await mail(user.email, note.title, note.message + (note.link ? '\n\n' + config.clientUrl + note.link : ''))
        }
        await write((db) => db.patch('notifications', note.id, { emailPending: false }))
      } catch (error) {
        console.error('Notification email will be retried:', error.message)
      }
    }
  } finally { sending = false }
}
