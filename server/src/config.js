import { config as loadEnv } from 'dotenv'
import { fileURLToPath } from 'node:url'

export const serverPath = (name) => fileURLToPath(new URL('../' + name, import.meta.url))
loadEnv({ path: serverPath('.env'), quiet: true })
const env = process.env
const production = env.NODE_ENV === 'production'
const clientUrl = env.CLIENT_URL || 'http://127.0.0.1:5174'
const accessSecret = env.JWT_ACCESS_SECRET || (production ? '' : 'local-access-secret-not-for-deployment')
const refreshSecret = env.JWT_REFRESH_SECRET || (production ? '' : 'local-refresh-secret-not-for-deployment')
const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : production
const cookieSameSite = env.COOKIE_SAME_SITE || 'lax'

export const config = {
  production, clientUrl, accessSecret, refreshSecret, cookieSecure, cookieSameSite,
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || '',
  localDb: env.LOCAL_DB_DIR === 'memory' ? '' : serverPath(env.LOCAL_DB_DIR || '.data/postgres'),
  mail: {
    host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER, password: env.SMTP_PASSWORD,
    from: env.MAIL_FROM || 'Techniact <no-reply@techniact.example>',
  },
  bootstrapEmail: env.BOOTSTRAP_ADMIN_EMAIL,
  bootstrapPassword: env.BOOTSTRAP_ADMIN_PASSWORD,
}
if (production && (
  !config.databaseUrl || !env.CLIENT_URL || accessSecret.length < 32 ||
  refreshSecret.length < 32 || accessSecret === refreshSecret || !cookieSecure
)) {
  throw new Error('Production requires DATABASE_URL, CLIENT_URL, secure cookies, and two distinct JWT secrets of at least 32 characters.')
}
if (!['lax', 'strict', 'none'].includes(cookieSameSite) || (cookieSameSite === 'none' && !cookieSecure)) {
  throw new Error('Invalid refresh cookie configuration.')
}
