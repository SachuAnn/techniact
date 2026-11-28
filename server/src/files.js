import { randomUUID } from 'node:crypto'
import { extname, basename } from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { authenticate } from './auth.js'
import { read } from './db.js'
import { assert } from './http.js'

const signatures = {
  '.pdf': { bytes:Buffer.from('%PDF-'), mime:'application/pdf' },
  '.doc': { bytes:Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]), mime:'application/msword' },
  '.zip': { bytes:Buffer.from([0x50,0x4b,0x03,0x04]), mime:'application/zip' },
}
const imageSignatures = {
  '.jpg': { bytes:Buffer.from([0xff,0xd8,0xff]), mime:'image/jpeg' },
  '.jpeg': { bytes:Buffer.from([0xff,0xd8,0xff]), mime:'image/jpeg' },
  '.png': { bytes:Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), mime:'image/png' },
  '.webp': { bytes:Buffer.from('RIFF'), mime:'image/webp' },
}
export const resumeUpload = multer({ storage:multer.memoryStorage(), limits:{ fileSize:5*1024*1024, files:1, fields:1, parts:3 } }).single('file')
export const projectUpload = multer({ storage:multer.memoryStorage(), limits:{ fileSize:10*1024*1024, files:1, fields:1, parts:3 } }).single('file')
export const teamPhotoUpload = multer({ storage:multer.memoryStorage(), limits:{ fileSize:5*1024*1024,files:1,fields:7,parts:9,fieldSize:6000 } }).single('photo')
export async function saveFile(db, file, ownerId, scope) {
  assert(file, 400, 'Choose a file.')
  const name = basename(file.originalname.replaceAll(String.fromCharCode(92), '/')).replace(/[\x00-\x1f\x7f]/g, '').slice(-180)
  const ext = extname(name).toLowerCase()
  const photo = scope === 'team_photo'
  const signature = (photo ? imageSignatures : signatures)[ext]
  const validHeader = signature && file.buffer.subarray(0,signature.bytes.length).equals(signature.bytes)
  const validWebp = ext !== '.webp' || file.buffer.toString('ascii',8,12) === 'WEBP'
  const supported = validHeader && validWebp && (scope !== 'resume' || ext !== '.zip')
  assert(supported,400,photo ? 'Choose a valid JPEG, PNG, or WebP image.' : 'The file type does not match a supported PDF, DOC, or ZIP format.')
  const id = randomUUID()
  await db.query('INSERT INTO files(id,bytes,name,mime,owner_id,scope) VALUES($1,$2,$3,$4,$5,$6)', [id,file.buffer,name,signature.mime,ownerId,scope])
  return { id, name, mime:signature.mime, size:file.size }
}
export async function ownedFiles(db, ids, user, scope) {
  const files = []
  for (const id of new Set(ids)) {
    const { rows:[file] } = await db.query('SELECT id,name,mime,scope,owner_id,octet_length(bytes) AS size FROM files WHERE id=$1', [id])
    assert(file && file.scope === scope && (file.owner_id === user.id || user.role === 'admin'), 400, 'An attachment is unavailable.')
    files.push({ id:file.id, name:file.name, mime:file.mime, size:file.size })
  }
  return files
}
const hasFile = (files, id) => files?.some((item) => item.id === id)
async function canRead(db, user, file) {
  if (user.role === 'admin' || file.owner_id === user.id) return true
  if (file.scope === 'resume' && user.role === 'employer') {
    const applications = await db.list('applications', { resumeFile:{ id:file.id } })
    for (const application of applications) {
      const job = await db.get('jobs', application.jobId)
      if (job?.employerId === user.id && application.status !== 'Withdrawn') return true
    }
  }
  if (file.scope === 'project') {
    for (const project of await db.list('projects')) {
      if (!project.draft && !project.deletedAt && hasFile(project.attachments, file.id)) {
        if (project.clientId === user.id) return true
        const assignments = await db.list('project_assignments', { projectId:project.id, employerId:user.id })
        if (assignments.some((item) => item.status !== 'Cancelled')) return true
      }
    }
    for (const submission of await db.list('project_submissions')) {
      if (!hasFile(submission.files, file.id)) continue
      const assignment = await db.get('project_assignments', submission.assignmentId)
      const project = assignment && await db.get('projects', assignment.projectId)
      if (project?.deletedAt) continue
      if (project?.directorId === user.id) return true
      if (project?.clientId === user.id && assignment.approvedSubmissionId === submission.id) return true
    }
  }
  return false
}
export const filesRouter = Router()
filesRouter.get('/:id', authenticate, async (req, res) => {
  const file = await read(async (db) => {
    const { rows:[record] } = await db.query('SELECT id,name,mime,owner_id,scope FROM files WHERE id=$1', [req.params.id])
    assert(record && await canRead(db, req.user, record), 404, 'File unavailable.')
    const { rows:[result] } = await db.query('SELECT bytes FROM files WHERE id=$1', [record.id])
    return { ...record, bytes:result.bytes }
  })
  res.set('Cache-Control', 'private, no-store').attachment(file.name).type(file.mime).send(Buffer.from(file.bytes))
})
