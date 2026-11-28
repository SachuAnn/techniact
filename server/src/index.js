import bcrypt from 'bcryptjs'
import { app } from './app.js'
import { config } from './config.js'
import { closeDb, initDb, write } from './db.js'
import { email, input } from './http.js'
import { password } from './auth.js'
import { flushMail } from './mail.js'
import { deadlineReminders } from './projects.js'
import { initializeSiteData } from './site-data.js'

await initDb()
await write(async (db) => {
  await initializeSiteData(db)
  if (config.bootstrapEmail && config.bootstrapPassword && !(await db.list('users',{ role:'admin' })).some((user) => !user.deletedAt)) {
    await db.put('users',{ name:'Platform administrator',email:input(email,config.bootstrapEmail),role:'admin',
      passwordHash:await bcrypt.hash(input(password,config.bootstrapPassword),12),verified:true,approved:true,blocked:false,emailNotifications:true })
  }
})
const server = app.listen(config.port,config.production ? '0.0.0.0' : '127.0.0.1',() => console.info('Techniact API listening on http://127.0.0.1:' + config.port))
const report = (error) => console.error(error)
const emailTimer = setInterval(() => flushMail().catch(report),8000)
const reminderTimer = setInterval(() => deadlineReminders().catch(report),60*60_000)
deadlineReminders().catch(report)
function shutdown() {
  clearInterval(emailTimer)
  clearInterval(reminderTimer)
  server.close(async () => { await closeDb(); process.exit(0) })
}
process.once('SIGTERM',shutdown)
process.once('SIGINT',shutdown)
