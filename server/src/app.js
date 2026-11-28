import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import express from 'express'
import compression from 'compression'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { config } from './config.js'
import { auth, authenticate, rbac } from './auth.js'
import { publicRouter } from './public.js'
import { hiringRouter, seekerRouter } from './recruitment.js'
import { directorRouter, employerProjects, sharedProjects } from './projects.js'
import { adminRouter, clientRouter, notificationsRouter } from './administration.js'
import { filesRouter } from './files.js'
import { assert } from './http.js'

export const app = express()
app.disable('x-powered-by')
app.use(compression())
if (config.production) app.set('trust proxy',1)
app.use(helmet({ contentSecurityPolicy:{ directives:{
  'img-src':["'self'",'blob:','data:','https:'],
  'upgrade-insecure-requests':config.production ? [] : null,
} }, crossOriginResourcePolicy:{ policy:'same-site' } }))
const allowedOrigin = new URL(config.clientUrl).origin
app.use('/api',cors({ origin:allowedOrigin, credentials:true }))
app.use('/api',(_req,res,next) => { res.set('Cache-Control','no-store');next() })
app.use('/api',rateLimit({ windowMs:60_000, limit:320, message:{ message:'Too many requests. Try again shortly.' } }))
app.use('/api',express.json({ limit:'256kb' }),cookieParser())
app.use('/api', (req,_res,next) => {
  assert(['GET','HEAD','OPTIONS'].includes(req.method) || !req.get('origin') || req.get('origin') === allowedOrigin,403,'Request origin is not allowed.')
  next()
})
app.get('/api/health',(_req,res) => res.json({ status:'ok' }))
app.use('/api/auth',auth)
app.use('/api',publicRouter)
app.use('/api/jobseeker',authenticate,rbac('jobseeker'),seekerRouter)
app.use('/api/employer',authenticate,rbac('employer'),hiringRouter,employerProjects)
app.use('/api/director',authenticate,rbac('director'),directorRouter)
app.use('/api/client',authenticate,rbac('client'),clientRouter)
app.use('/api/admin',authenticate,rbac('admin'),adminRouter)
app.use('/api/projects',authenticate,rbac('admin','director','employer'),sharedProjects)
app.use('/api/notifications',authenticate,notificationsRouter)
app.use('/api/files',filesRouter)
app.use('/api',(_req,res) => res.status(404).json({ message:'Endpoint unavailable.' }))
const dist = fileURLToPath(new URL('../../client/dist/',import.meta.url))
if (existsSync(dist + 'index.html')) {
  app.use('/assets',express.static(dist + 'assets',{ immutable:true,maxAge:'1y' }))
  app.use(express.static(dist,{ maxAge:'1h',setHeaders:(res,path) => { if (path.endsWith('.html')) res.set('Cache-Control','no-cache') } }))
  app.get('/{*path}',(_req,res) => res.set('Cache-Control','no-cache').sendFile(dist + 'index.html'))
}
app.use((error,_req,res,_next) => {
  const status = error.code === 'LIMIT_FILE_SIZE' || error.type === 'entity.too.large' ? 413 :
    error.code === '23505' ? 409 : error.name === 'MulterError' ? 400 : error.status >= 400 && error.status <= 599 ? error.status : 500
  if (status >= 500) console.error(error)
  const message = status >= 500 ? 'An unexpected error occurred.' : status === 413 ? 'The upload or request exceeds the allowed size.' :
    error.code === '23505' ? 'A record with these details already exists.' : error.message
  res.status(status).json({ message })
})
