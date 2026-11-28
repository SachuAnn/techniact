import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import pg from 'pg'
import { PGlite } from '@electric-sql/pglite'
import { config } from './config.js'

export const models = [
  'users', 'jobseeker_profiles', 'employer_profiles', 'client_profiles', 'director_profiles',
  'employees', 'jobs', 'applications', 'application_status_history', 'saved_jobs', 'saved_searches',
  'resumes', 'screening_questions', 'interviews', 'projects', 'project_assignments',
  'project_comments', 'project_submissions', 'project_status_history', 'milestones',
  'service_requests', 'invoices', 'services', 'blog_posts', 'testimonials', 'contact_messages',
  'newsletter_subscribers', 'notifications', 'activity_logs', 'sessions', 'auth_tokens', 'settings',
]
const unique = {
  users: ['email'], employees: ['employeeCode'], applications: ['jobId', 'userId'],
  saved_jobs: ['jobId', 'userId'], project_assignments: ['projectId', 'employerId'],
  newsletter_subscribers: ['email'], services: ['slug'], blog_posts: ['slug'],
}
const indexed = {
  applications: ['jobId', 'userId'], application_status_history: ['applicationId'],
  jobs: ['employerId', 'approval'], saved_jobs: ['userId'], saved_searches: ['userId'],
  resumes: ['userId'], screening_questions: ['jobId'], interviews: ['applicationId'],
  projects: ['directorId', 'clientId'], project_assignments: ['projectId', 'employerId'],
  project_comments: ['projectId'], project_submissions: ['assignmentId'],
  project_status_history: ['projectId'], milestones: ['projectId'], service_requests: ['clientId'],
  invoices: ['clientId'], notifications: ['userId'], sessions: ['userId'], auth_tokens: ['userId'],
}
let connection
async function open() {
  if (config.databaseUrl) return new pg.Pool({ connectionString: config.databaseUrl })
  if (config.localDb) await mkdir(dirname(config.localDb), { recursive: true })
  const db = new PGlite(config.localDb || undefined)
  await db.waitReady
  return db
}
export async function initDb() {
  if (connection) return connection
  connection = await open()
  const statements = [
    'CREATE TABLE IF NOT EXISTS write_lock (id integer PRIMARY KEY)',
    'INSERT INTO write_lock(id) VALUES (1) ON CONFLICT DO NOTHING',
    'CREATE TABLE IF NOT EXISTS files (id text PRIMARY KEY, bytes bytea NOT NULL, name text NOT NULL, mime text NOT NULL, owner_id text NOT NULL, scope text NOT NULL, created_at timestamptz DEFAULT now())',
  ]
  for (const name of models) {
    statements.push('CREATE TABLE IF NOT EXISTS ' + name + ' (id text PRIMARY KEY, data jsonb NOT NULL)')
    if (indexed[name]) statements.push('CREATE INDEX IF NOT EXISTS ' + name + '_data_gin ON ' + name + ' USING GIN (data jsonb_path_ops)')
    if (unique[name]) {
      const cols = unique[name].map((key) => "(data->>'" + key + "')")
      statements.push('CREATE UNIQUE INDEX IF NOT EXISTS ' + name + '_key ON ' + name + ' (' + cols.join(', ') + ')')
    }
    for (const key of indexed[name] || []) {
      statements.push('CREATE INDEX IF NOT EXISTS ' + name + '_' + key + "_idx ON " + name + " ((data->>'" + key + "'))")
    }
  }
  if (config.databaseUrl) await connection.query(statements.join('; '))
  else await connection.exec(statements.join('; '))
  return connection
}
function table(name) {
  if (!models.includes(name)) throw new Error('Unknown model')
  return name
}
function store(db) {
  const query = (sql, args) => db.query(sql, args)
  const get = async (name, id) => (await query('SELECT data FROM ' + table(name) + ' WHERE id=$1', [id])).rows[0]?.data
  return {
    query, get,
    async list(name, filter = {}) {
      const result = await query('SELECT data FROM ' + table(name) + ' WHERE data @> $1::jsonb ORDER BY data->>\'createdAt\' DESC, id', [JSON.stringify(filter)])
      return result.rows.map((row) => row.data)
    },
    async put(name, value) {
      const record = { createdAt: new Date().toISOString(), ...value, id: value.id || randomUUID(), updatedAt: new Date().toISOString() }
      await query('INSERT INTO ' + table(name) + ' (id,data) VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [record.id, JSON.stringify(record)])
      return record
    },
    async patch(name, id, value) {
      const current = await get(name, id)
      if (!current) return undefined
      return this.put(name, { ...current, ...value, id })
    },
    async remove(name, id) {
      const result = await query('DELETE FROM ' + table(name) + ' WHERE id=$1 RETURNING id', [id])
      return Boolean(result.rows[0])
    },
  }
}
export async function read(fn) {
  return fn(store(await initDb()))
}
export async function write(fn) {
  const db = await initDb()
  const work = async (tx) => {
    await tx.query('SELECT id FROM write_lock WHERE id=1 FOR UPDATE')
    return fn(store(tx))
  }
  if (!config.databaseUrl) return db.transaction(work)
  const tx = await db.connect()
  try {
    await tx.query('BEGIN')
    const result = await work(tx)
    await tx.query('COMMIT')
    return result
  } catch (error) {
    await tx.query('ROLLBACK')
    throw error
  } finally {
    tx.release()
  }
}
export async function closeDb() {
  if (!connection) return
  if (config.databaseUrl) await connection.end()
  else await connection.close()
  connection = undefined
}
