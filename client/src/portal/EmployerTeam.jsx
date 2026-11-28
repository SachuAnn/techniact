import { useEffect, useState } from 'react'
import { Camera, ChevronDown, UserRound } from 'lucide-react'
import { employerTeamGroups } from '../../../shared/team.js'
import { api, useApi } from '../api.js'
import { Avatar, Button, Field, useAction } from '../ui.jsx'
import { FormFields, FormPanel } from './Forms.jsx'
import { Load } from './Layout.jsx'

const optional = { required:false }
const fields = [
  ['name','Full name','text',{ maxLength:100 }],
  ['designation','Designation','text',{ maxLength:120 }],
  ['department','Department','text',{ ...optional,maxLength:100 }],
  ['email','Work email','email',{ ...optional,maxLength:254 }],
  ['phone','Phone','tel',{ ...optional,maxLength:35 }],
  ['bio','Short bio','textarea',{ ...optional,max:1500 }],
]
const endpoint = '/employer/profile/team'
const photoTypes = ['image/jpeg','image/png','image/webp']
const photoLimit = 5 * 1024 * 1024
const photoAccept = '.jpg,.jpeg,.png,.webp'

function validatePhoto(file) {
  if (file && (file.size > photoLimit || (file.type && !photoTypes.includes(file.type)))) {
    throw Error('Choose a JPEG, PNG, or WebP image up to 5 MB.')
  }
}

function usePhoto(file,photoId) {
  const [preview,setPreview] = useState('')
  useEffect(() => {
    setPreview('')
    if (!file && !photoId) return
    const controller = new AbortController()
    let url
    function show(blob) {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setPreview(url)
    }
    if (file) show(file)
    else api.get('/files/' + photoId,{ responseType:'blob',signal:controller.signal })
      .then(({ data }) => show(data)).catch(() => {})
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  },[file,photoId])
  return preview
}

function TeamMemberEditor({ slot,label,initial }) {
  const [member,setMember] = useState(initial)
  const [selectedPhoto,setSelectedPhoto] = useState(null)
  const [removePhoto,setRemovePhoto] = useState(false)
  const action = useAction()
  const preview = usePhoto(selectedPhoto,removePhoto ? undefined : member?.photo?.id)
  const path = endpoint + '/' + slot

  function save(entries) {
    action.run(async () => {
      validatePhoto(selectedPhoto)
      const body = new FormData()
      for (const [key] of fields) body.append(key,entries[key] || '')
      if (selectedPhoto) body.append('photo',selectedPhoto)
      else if (removePhoto) body.append('removePhoto','true')
      const { data } = await api.put(path,body)
      setMember(data)
      setSelectedPhoto(null)
      setRemovePhoto(false)
    },'Team profile saved.')
  }

  function clear() {
    if (!window.confirm('Remove this team profile and its photo?')) return
    action.run(async () => {
      await api.delete(path)
      setMember(null)
      setSelectedPhoto(null)
      setRemovePhoto(false)
    },'Team profile removed.')
  }

  return <article className="panel team-member">
    <div className="team-member-summary">
      {member || preview ? <Avatar name={member?.name || label} photo={preview} key={preview} /> : <span className="team-photo-placeholder"><UserRound size={23} strokeWidth={1.6} /></span>}
      <div><h4>{label}</h4>{member ? <><strong>{member.name}</strong><p>{member.designation}</p></> : <p>Empty slot</p>}</div>
    </div>
    <details className="team-member-details">
      <summary><Camera size={16} />{member ? 'Edit ' + label : 'Add ' + label}<ChevronDown size={16} className="team-chevron" /></summary>
      <FormPanel title={member ? 'Edit details' : 'Add details'} action={action} submit="Save profile" onSubmit={save}
        key={member?.updatedAt || slot}
        extra={member && <Button variant="outline" onClick={clear} disabled={action.busy}>Remove profile</Button>}>
        <FormFields fields={fields} data={member || {}} />
        <Field label="Upload photo" hint="JPEG, PNG, or WebP. Up to 5 MB."><input name="photo" type="file" accept={photoAccept} onChange={(event) => { setSelectedPhoto(event.target.files[0] || null);setRemovePhoto(false) }} /></Field>
        {member?.photo && !selectedPhoto && <label className="inline"><input type="checkbox" checked={removePhoto} onChange={(event) => setRemovePhoto(event.target.checked)} /> Remove current photo</label>}
      </FormPanel>
    </details>
  </article>
}

export function EmployerPhoto({ profile }) {
  const [photo,setPhoto] = useState(profile.companyPhoto)
  const [previousUrl,setPreviousUrl] = useState(profile.photo)
  const [selected,setSelected] = useState(null)
  const action = useAction()
  const preview = usePhoto(selected,photo?.id)
  const image = preview || previousUrl
  const path = '/employer/profile/photo'

  return <FormPanel title="Company profile photo" action={action} submit="Upload photo" onSubmit={(_entries,form) => action.run(async () => {
    if (!selected) throw Error('Choose an image to upload.')
    validatePhoto(selected)
    const body = new FormData()
    body.append('photo',selected)
    const { data } = await api.put(path,body)
    setPhoto(data)
    setPreviousUrl('')
    setSelected(null)
    form.reset()
  },'Profile photo updated.')} extra={(photo || previousUrl) && <Button variant="outline" disabled={action.busy} onClick={() => action.run(async () => {
    await api.delete(path)
    setPhoto(null)
    setPreviousUrl('')
  },'Profile photo removed.')}>Remove saved photo</Button>}>
    <div className="inline items-start gap-4"><Avatar key={image} name={profile.company || profile.name} photo={image} large />
      <Field label="Choose an image" hint="JPEG, PNG, or WebP. Up to 5 MB."><input name="photo" type="file" required accept={photoAccept} onChange={(event) => setSelected(event.target.files[0] || null)} /></Field>
    </div>
  </FormPanel>
}

export function EmployerTeam() {
  const source = useApi(endpoint,{})
  return <section className="spacing" aria-labelledby="employer-team-heading">
    <div><h2 id="employer-team-heading">Team profiles</h2><p>Add photos, designations, and details for up to two Directors and five employees.</p></div>
    <Load source={source}>{(members) => employerTeamGroups.map(({ label,slots }) => <section key={label} className="spacing">
      <h3>{label}</h3>
      <div className="team-grid">{slots.map((slot,index) => <TeamMemberEditor key={slot} slot={slot} label={label.slice(0,-1) + ' ' + (index+1)} initial={members[slot]} />)}</div>
    </section>)}</Load>
  </section>
}
