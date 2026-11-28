import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { employerTeamSlots, teamMemberId } from '../../shared/team.js'
import { write } from './db.js'
import { saveFile, teamPhotoUpload } from './files.js'
import { data, email, find, input, optionalText, query, text } from './http.js'

const slots = z.enum(employerTeamSlots)
const fields = z.object({
  name:text(100),
  designation:text(120),
  department:optionalText(100),
  email:z.union([email,z.literal('')]).optional().default(''),
  phone:optionalText(35),
  bio:optionalText(1500),
  removePhoto:z.enum(['true','false']).optional().default('false'),
})
const profileTable = 'employer_profiles'
export async function removeEmployerPhotos(db,ownerId) {
  await db.query('DELETE FROM files WHERE owner_id=$1 AND scope=$2',[ownerId,'team_photo'])
}
async function removePhoto(db, ownerId, photoId) {
  await db.query('DELETE FROM files WHERE id=$1 AND owner_id=$2 AND scope=$3',[photoId,ownerId,'team_photo'])
}

export function employerTeamRoutes(router) {
  router.put('/profile/photo',teamPhotoUpload,data((req) => write(async (db) => {
    const profile = await find(db,profileTable,req.user.id)
    const photo = await saveFile(db,req.file,req.user.id,'team_photo')
    await db.patch(profileTable,profile.id,{ companyPhoto:photo,photo:'' })
    if (profile.companyPhoto) await removePhoto(db,req.user.id,profile.companyPhoto.id)
    return photo
  })))
  router.delete('/profile/photo',data((req) => write(async (db) => {
    const profile = await find(db,profileTable,req.user.id)
    await db.patch(profileTable,profile.id,{ companyPhoto:null,photo:'' })
    if (profile.companyPhoto) await removePhoto(db,req.user.id,profile.companyPhoto.id)
    return { message:'Profile photo removed.' }
  })))
  router.get('/profile/team',query(async (db,req) => {
    const profile = await find(db,profileTable,req.user.id)
    return profile.team || {}
  }))

  router.put('/profile/team/:slot',teamPhotoUpload,data((req) => {
    const slot = input(slots,req.params.slot)
    const { removePhoto:removeRequested,...details } = input(fields,req.body)
    return write(async (db) => {
      const profile = await find(db,profileTable,req.user.id)
      const team = profile.team || {}
      const previous = team[slot]
      const photo = req.file ? await saveFile(db,req.file,req.user.id,'team_photo') : removeRequested === 'true' ? null : previous?.photo ?? null
      const member = { ...details,id:previous ? teamMemberId(previous,slot) : randomUUID(),slot,photo,updatedAt:new Date().toISOString() }
      await db.patch(profileTable,profile.id,{ team:{ ...team,[slot]:member } })
      if (previous?.photo && previous.photo.id !== photo?.id) await removePhoto(db,req.user.id,previous.photo.id)
      return member
    })
  }))

  router.delete('/profile/team/:slot',data((req) => {
    const slot = input(slots,req.params.slot)
    return write(async (db) => {
      const profile = await find(db,profileTable,req.user.id)
      const team = { ...profile.team }
      const photo = team[slot]?.photo
      delete team[slot]
      await db.patch(profileTable,profile.id,{ team })
      if (photo) await removePhoto(db,req.user.id,photo.id)
      return { message:'Team profile removed.' }
    })
  }))
}
