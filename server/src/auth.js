import { Router } from 'express'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { config } from './config.js'
import { read, write } from './db.js'
import { assert, data, email, input, optionalText, text } from './http.js'
import { activity, mail, notify } from './mail.js'

export const roles = ['admin', 'director', 'employer', 'client', 'jobseeker']
export const password = z.string().min(10).refine((value) => Buffer.byteLength(value) <= 72, 'Password must be at most 72 bytes.')
export const roleProfiles = { director: 'director_profiles', employer: 'employer_profiles', client: 'client_profiles', jobseeker: 'jobseeker_profiles' }
const maxAge = 14 * 24 * 60 * 60 * 1000
const cookie = { httpOnly: true, secure: config.cookieSecure, sameSite: config.cookieSameSite, path: '/api/auth' }
const digest = (value) => createHash('sha256').update(value).digest('hex')
export const safeUser = ({ passwordHash, ...user }) => user
export const eligible = (user) => user && user.verified && user.approved && !user.blocked
const signAccess = (user, sessionId) => jwt.sign({ sid: sessionId, role: user.role }, config.accessSecret, { subject: user.id, expiresIn: '15m', algorithm: 'HS256', issuer: 'nexatech-access' })
function claims(value, secret, issuer) {
  try { return jwt.verify(value, secret, { algorithms: ['HS256'], issuer }) }
  catch { assert(false, 401, 'Your session expired. Please sign in again.') }
}
async function createSession(store, user, sessionId = randomUUID()) {
  const refresh = jwt.sign({ jti: randomUUID(), sid: sessionId }, config.refreshSecret, { subject: user.id, expiresIn: '14d', algorithm: 'HS256', issuer: 'nexatech-refresh' })
  await store.put('sessions', { id: sessionId, userId: user.id, hash: digest(refresh), expires: Date.now() + maxAge })
  return { refresh, accessToken: signAccess(user, sessionId), user: safeUser(user) }
}
function setSession(res, { refresh, ...state }) {
  res.cookie('nx_refresh', refresh, { ...cookie, maxAge }).json(state)
}
export async function authenticate(req, _res, next) {
  assert(req.headers.authorization?.startsWith('Bearer '), 401, 'Sign in to continue.')
  const token = claims(req.headers.authorization.slice(7), config.accessSecret, 'nexatech-access')
  req.user = await read(async (db) => {
    const [user, session] = await Promise.all([db.get('users', token.sub), db.get('sessions', token.sid)])
    assert(eligible(user) && user.role === token.role && session?.userId === user.id && session.expires > Date.now(), 401, 'Your session expired. Please sign in again.')
    return safeUser(user)
  })
  req.sessionId = token.sid
  next()
}
export const rbac = (...allowed) => (req, _res, next) => {
  assert(allowed.includes(req.user.role), 403, 'Your role cannot access this resource.')
  next()
}
async function issueToken(db, userId, kind, ttl) {
  for (const old of await db.list('auth_tokens', { userId, kind })) await db.remove('auth_tokens', old.id)
  const raw = randomBytes(32).toString('hex')
  await db.put('auth_tokens', { id: digest(raw), userId, kind, expires: Date.now() + ttl })
  return raw
}
async function useToken(db, token, kind) {
  const row = await db.get('auth_tokens', digest(token))
  assert(row && row.kind === kind && row.expires > Date.now(), 400, 'This link has expired or already been used.')
  const user = await db.get('users', row.userId)
  assert(user && !user.blocked, 400, 'Account unavailable.')
  await db.remove('auth_tokens', row.id)
  return user
}
export async function revokeSessions(db, userId, except) {
  for (const session of await db.list('sessions', { userId })) if (session.id !== except) await db.remove('sessions', session.id)
}
const sendLink = (user, kind, token) => {
  const verify = kind === 'verify-email'
  const subject = verify ? 'Verify your Techniact email' : 'Reset your Techniact password'
  return mail(user.email, subject, subject + ': ' + config.clientUrl + '/auth/' + kind + '?token=' + token)
}
const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 30, message: { message: 'Too many attempts. Please try again shortly.' } })
const refreshLimit = rateLimit({ windowMs: 60_000, limit: 50, message: { message: 'Too many session requests.' } })
const credentials = z.object({ email, password: z.string().min(1).max(128), role: z.enum(roles).optional() })
const registration = z.object({ name: text(100), email, phone: text(35).regex(/^[0-9+(). -]{7,35}$/), password, role: z.enum(roles.filter((role) => role !== 'admin')) })
export const auth = Router()
auth.post('/register', authLimit, data(async (req) => {
  const { password: raw, ...details } = input(registration, req.body)
  const passwordHash = await bcrypt.hash(raw, 12)
  const created = await write(async (db) => {
    assert(!(await db.list('users', { email: details.email })).length, 409, 'An account already uses this email.')
    const approved = ['client', 'jobseeker'].includes(details.role)
    const user = await db.put('users', { ...details, passwordHash, approved, verified: false, blocked: false, emailNotifications: true })
    await db.put(roleProfiles[user.role], { id: user.id, userId: user.id, name: user.name, email: user.email, phone: user.phone })
    if (!approved) for (const admin of await db.list('users', { role: 'admin' })) {
      await notify(db, admin.id, 'New account approval', user.name + ' requested access as ' + user.role + '.', '/admin/users')
    }
    return { user, token: await issueToken(db, user.id, 'verify', 24 * 60 * 60_000) }
  })
  await sendLink(created.user, 'verify-email', created.token)
  return {
    message: created.user.approved ? 'Account created. Verify your email to sign in.' : 'Account requested. Verify your email and wait for administrator approval.',
    ...(!config.production && !config.mail.host ? { developmentToken: created.token } : {}),
  }
}))
auth.post('/verify-email', authLimit, data(async (req) => write(async (db) => {
  const { token } = input(z.object({ token: text(200) }), req.body)
  const user = await useToken(db, token, 'verify')
  await db.patch('users', user.id, { verified: true })
  return { message: 'Email verified. You can sign in after any required account approval.' }
})))
auth.post('/resend-verification', authLimit, data(async (req) => {
  const body = input(z.object({ email }), req.body)
  const result = await write(async (db) => {
    const [user] = await db.list('users', body)
    if (user && !user.verified && !user.blocked) return { user, token: await issueToken(db, user.id, 'verify', 24 * 60 * 60_000) }
  })
  if (result) await sendLink(result.user, 'verify-email', result.token)
  return { message: 'If verification is pending, a new link has been sent.', ...(result && !config.production && !config.mail.host ? { developmentToken: result.token } : {}) }
}))
auth.post('/login', authLimit, async (req, res) => {
  const body = input(credentials, req.body)
  const [user] = await read((db) => db.list('users', { email: body.email }))
  const correct = await bcrypt.compare(body.password, user?.passwordHash || '$2b$12$C6UzMDM.H6dfI/f/IKcEe.1f5J4uHwfP5U5pZXjUHE.PX.UEsVQ5O')
  assert(user && correct && (!body.role || body.role === user.role), 401, 'Email, password, or portal selection is incorrect.')
  assert(!user.blocked, 403, 'This account is blocked.')
  assert(user.verified, 403, 'Verify your email before signing in.')
  assert(user.approved, 403, 'Your account is awaiting administrator approval.')
  const state = await write(async (db) => {
    const latest = await db.get('users', user.id)
    assert(eligible(latest) && latest.passwordHash === user.passwordHash && latest.role === user.role, 401, 'Sign in again.')
    return createSession(db, latest)
  })
  setSession(res, state)
})
auth.post('/refresh', refreshLimit, async (req, res) => {
  const refresh = req.cookies.nx_refresh
  if (!refresh) { res.status(204).end(); return }
  const token = claims(refresh, config.refreshSecret, 'nexatech-refresh')
  const state = await write(async (db) => {
    const session = await db.get('sessions', token.sid)
    const user = await db.get('users', token.sub)
    assert(session?.userId === token.sub && session.expires > Date.now() && session.hash === digest(refresh) && eligible(user), 401, 'Your session expired. Please sign in again.')
    return createSession(db, user, session.id)
  })
  setSession(res, state)
})
auth.post('/logout', async (req, res) => {
  const refresh = req.cookies.nx_refresh
  let token
  try { if (refresh) token = claims(refresh, config.refreshSecret, 'nexatech-refresh') } catch {}
  if (token) await write(async (db) => {
    const session = await db.get('sessions', token.sid)
    if (session?.userId === token.sub && session.hash === digest(refresh)) await db.remove('sessions', token.sid)
  })
  res.clearCookie('nx_refresh', cookie).json({ message: 'Signed out.' })
})
auth.post('/forgot-password', authLimit, data(async (req) => {
  const body = input(z.object({ email }), req.body)
  const result = await write(async (db) => {
    const [user] = await db.list('users', body)
    if (user && !user.blocked && user.verified) return { user, token: await issueToken(db, user.id, 'reset', 30 * 60_000) }
  })
  if (result) await sendLink(result.user, 'reset-password', result.token)
  return { message: 'If the account exists, a password reset link has been sent.', ...(result && !config.production && !config.mail.host ? { developmentToken: result.token } : {}) }
}))
auth.post('/reset-password', authLimit, data(async (req) => {
  const body = input(z.object({ token: text(200), password }), req.body)
  const passwordHash = await bcrypt.hash(body.password, 12)
  return write(async (db) => {
    const user = await useToken(db, body.token, 'reset')
    await db.patch('users', user.id, { passwordHash })
    await revokeSessions(db, user.id)
    return { message: 'Password reset. Sign in with your new password.' }
  })
}))
auth.get('/me', authenticate, data(async (req) => ({ user: req.user })))
auth.patch('/settings', authenticate, data(async (req) => {
  const body = input(z.object({ emailNotifications: z.boolean() }), req.body)
  return write(async (db) => ({ user: safeUser(await db.patch('users', req.user.id, body)) }))
}))
auth.patch('/password', authenticate, data(async (req) => {
  const body = input(z.object({ currentPassword: text(128), password }), req.body)
  const user = await read((db) => db.get('users', req.user.id))
  assert(user && await bcrypt.compare(body.currentPassword, user.passwordHash), 400, 'Current password is incorrect.')
  const passwordHash = await bcrypt.hash(body.password, 12)
  return write(async (db) => {
    const latest = await db.get('users', user.id)
    assert(latest?.passwordHash === user.passwordHash, 409, 'Password changed. Please sign in again.')
    await db.patch('users', user.id, { passwordHash })
    await revokeSessions(db, user.id, req.sessionId)
    await activity(db, req.user, 'Changed password', 'users', user.id)
    return { message: 'Password updated.' }
  })
}))
auth.delete('/account', authenticate, rbac('jobseeker'), async (req, res) => {
  const body = input(z.object({ password: text(128), confirmation: z.literal('DELETE') }), req.body)
  const user = await read((db) => db.get('users', req.user.id))
  assert(user && await bcrypt.compare(body.password, user.passwordHash), 400, 'Current password is incorrect.')
  await write(async (db) => {
    const latest = await db.get('users', user.id)
    assert(latest?.passwordHash === user.passwordHash, 409, 'Password changed. Please sign in again.')
    await deleteUser(db, user)
  })
  res.clearCookie('nx_refresh', cookie).json({ message: 'Account deleted.' })
})
export async function deleteUser(db, user) {
  for (const application of await db.list('applications', { userId: user.id })) {
    for (const table of ['application_status_history', 'interviews']) {
      for (const record of await db.list(table, { applicationId: application.id })) await db.remove(table, record.id)
    }
    await db.remove('applications', application.id)
  }
  for (const table of ['saved_jobs', 'saved_searches', 'resumes', 'notifications', 'sessions', 'auth_tokens']) {
    for (const row of await db.list(table, { userId: user.id })) await db.remove(table, row.id)
  }
  await db.query('DELETE FROM files WHERE owner_id=$1 AND scope=$2', [user.id, 'resume'])
  if (roleProfiles[user.role]) await db.remove(roleProfiles[user.role], user.id)
  await db.remove('users', user.id)
}
