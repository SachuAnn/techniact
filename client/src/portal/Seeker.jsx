import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../context.jsx'
import { Button, dateLabel, Empty, ErrorBox, Field, money, Option, Status, useAction } from '../ui.jsx'
import { JobSearch } from '../public/Careers.jsx'
import { Files, FormFields, FormPanel, parseFields, Repeat, repeatValues, upload, values } from './Forms.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'
import { EmployerPhoto, EmployerTeam } from './EmployerTeam.jsx'

const optional = { required:false }
export const baseFields = [['name','Full name'],['phone','Phone','tel',optional],['photo','Profile image URL','url',optional]]
export const companyFields = [...baseFields,['title','Title','text',optional],['company','Company','text',optional],['website','Company website','url',optional],['address','Address','text',optional],['summary','Company or professional overview','textarea',optional]]
const seekerFields = [...baseFields,['headline','Headline','text',optional],['preferredLocation','Preferred location','text',optional],['expectedSalary','Expected salary (USD)','number',optional],
  ['summary','Professional summary','textarea',optional],['skills','Skills','tags',optional],['education','Education','tags',optional],['certifications','Certifications','tags',optional],
  ['languages','Languages','tags',optional],['linkedin','LinkedIn URL','url',optional],['github','GitHub URL','url',optional],['portfolio','Portfolio URL','url',optional]]
export const experienceFields = [['title','Title'],['company','Company'],['period','Period'],['description','Description']]
export function ProfileForm({ profile, role, path, onSaved }) {
  const action = useAction()
  const seeker = role === 'jobseeker'
  const fields = seeker ? seekerFields : role === 'employer' ? companyFields.filter(([key]) => key !== 'photo') : companyFields
  return <FormPanel title={seeker ? 'Personal and professional details' : 'Profile details'} action={action} onSubmit={(entries) => action.run(async () => {
    await api.put(path,{ ...parseFields(entries,fields), ...(seeker ? { experience:repeatValues(entries,'experience') } : {}) });onSaved?.()
  },'Profile updated.')}>
    <FormFields fields={fields} data={profile} />{seeker && <Repeat name="experience" title="Work experience" fields={experienceFields} initial={profile.experience} />}
  </FormPanel>
}
export function Profile({ role }) {
  const { user } = useAuth()
  const path = '/' + role + '/profile'
  const source = useApi(path)
  return <div className="spacing"><PortalTitle title={role === 'jobseeker' ? 'Profile & resumes' : role === 'director' ? 'Director profile' : 'Company profile'} />
    <div className="panel"><p>Account email <strong>{user.email}</strong></p>{role === 'jobseeker' && <p>List multiple skills, qualifications, or languages with commas.</p>}</div>
    <Load source={source}>{(profile) => <>{role === 'employer' && <EmployerPhoto profile={profile} />}<ProfileForm profile={profile} role={role} path={path} /></>}</Load>
    {role === 'employer' && <EmployerTeam />}
    {role === 'jobseeker' && <Resumes />}
  </div>
}
function Resumes() {
  const source = useApi('/jobseeker/resume',[])
  const action = useAction()
  return <div className="panel spacing"><h2>Resume versions</h2><form className="inline" onSubmit={(e) => {
    e.preventDefault();const form = e.currentTarget;const file = new FormData(form).get('file')
    action.run(async () => { if (!file.size || file.size > 5*1024*1024) throw Error('Choose a PDF or DOC file up to 5 MB.');await upload('/jobseeker/resume',file);form.reset();source.reload() },'Resume uploaded.')
  }}><Field label="Upload PDF or DOC" hint="Maximum 5 MB"><input type="file" name="file" accept=".pdf,.doc" required /></Field><Button type="submit" disabled={action.busy}>Upload version</Button></form>
  <ErrorBox error={action.error} /><Load source={source} emptyTitle="No resumes uploaded">{(rows) => <Table rows={rows} columns={[[ 'File',(row) => <Files files={[row.file]} previewPdf /> ],['Version','version'],['Uploaded',(row) => dateLabel(row.createdAt)],['Actions',(row) => <Button variant="outline" disabled={action.busy} onClick={() => { if (window.confirm('Remove this resume version?')) action.run(async () => { await api.delete('/jobseeker/resume/' + row.id);source.reload() },'Resume removed.') }}>Remove</Button>]]} />}</Load>
  </div>
}
export function SearchPortal() { return <div className="spacing"><PortalTitle title="Search Jobs" /><JobSearch portal /></div> }
export function Saved() {
  const saved = useApi('/jobseeker/saved-jobs',[])
  const searches = useApi('/jobseeker/saved-searches',[])
  const action = useAction()
  const change = (task,reload,message) => action.run(async () => { await task();reload() },message)
  return <div className="spacing"><PortalTitle title="Saved jobs & searches" action={<Button to="/jobseeker/search">Search jobs</Button>} />
    <h2>Saved jobs</h2><Load source={saved} emptyTitle="No bookmarked jobs">{(rows) => <Table rows={rows} columns={[
      ['Job',(row) => row.job?.available ? <Link className="word-link" to={'/careers/' + row.jobId}>{row.job.title}</Link> : row.job?.title || 'Unavailable'],
      ['Status',(row) => <Status>{row.job?.available ? 'Open' : 'Closed'}</Status>],['Location',(row) => row.job?.location || '—'],
      ['Actions',(row) => <Button variant="outline" onClick={() => change(() => api.delete('/jobseeker/saved-jobs/' + row.jobId),saved.reload,'Bookmark removed.')}>Remove</Button>],
    ]} />}</Load><h2>Saved searches</h2><Load source={searches} emptyTitle="No saved searches">{(rows) => <Table rows={rows} columns={[
      ['Search',(row) => <Link className="word-link" to={'/jobseeker/search?' + new URLSearchParams(row.filters)}>{row.name}</Link>],
      ['Email alerts',(row) => <label className="inline"><input aria-label={'Email alerts for ' + row.name} type="checkbox" checked={row.alerts} disabled={action.busy} onChange={(e) => change(() => api.patch('/jobseeker/saved-searches/' + row.id,{ alerts:e.target.checked }),searches.reload,'Alert preference saved.')} /> {row.alerts ? 'On' : 'Off'}</label>],
      ['Actions',(row) => <Button variant="outline" onClick={() => change(() => api.delete('/jobseeker/saved-searches/' + row.id),searches.reload,'Search removed.')}>Remove</Button>],
    ]} />}</Load>
  </div>
}
export function Applications() {
  const source = useApi('/jobseeker/applications')
  const action = useAction()
  return <div className="spacing"><PortalTitle title="My Applications" action={<Button to="/jobseeker/search">Find jobs</Button>} /><Load source={source} emptyTitle="You haven’t applied for any jobs yet">{(rows) => rows.map((item) => <article key={item.id} className="panel spacing">
    <div className="inline spread"><h2>{item.jobTitle}</h2><Status>{item.status}</Status></div><p>Applied {dateLabel(item.createdAt)}</p>
    <details><summary className="word-link">Application timeline</summary><div className="timeline">{item.history.map((event) => <div key={event.id}><strong>{event.status}</strong><p>{dateLabel(event.createdAt)} {event.feedback && ' · ' + event.feedback}</p></div>)}</div>
      {item.feedback && <p>Employer feedback · {item.feedback}</p>}{item.interviews.map((interview) => <p key={interview.id}>Interview on {new Date(interview.at).toLocaleString()} · <a className="word-link" href={interview.link}>Join interview</a></p>)}
    </details>
    {item.status === 'Applied' && <Button variant="outline" className="justify-self-start" disabled={action.busy} onClick={() => {
      if (window.confirm('Withdraw this application?')) action.run(async () => { await api.patch('/jobseeker/applications/' + item.id + '/withdraw');source.reload() },'Application withdrawn.')
    }}>Withdraw application</Button>}
  </article>)}</Load></div>
}
export function Apply() {
  const { id } = useParams()
  const job = useApi('/jobs/' + id)
  const profile = useApi('/jobseeker/profile')
  const resumes = useApi('/jobseeker/resume',[])
  const combined = { busy:job.busy || profile.busy || resumes.busy,error:job.error || profile.error || resumes.error,
    value:job.value && profile.value && { job:job.value,profile:profile.value,resumes:resumes.value },reload:() => { job.reload();profile.reload();resumes.reload() } }
  return <div className="spacing"><PortalTitle title="Apply for a role" action={<Button variant="outline" to={'/careers/' + id}><ArrowLeft size={16} />Back to job</Button>} />
    <Load source={combined}>{(data) => <ApplicationForm details={data.job} profile={data.profile} resumes={data.resumes} />}</Load></div>
}
function ApplicationForm({ details, profile, resumes }) {
  const [draft,setDraft] = useState(null)
  const [review,setReview] = useState(false)
  const [added,setAdded] = useState(null)
  const { user } = useAuth()
  const navigate = useNavigate()
  const action = useAction()
  const { job,questions } = details
  const choice = added && !resumes.some((item) => item.id === added.id) ? [...resumes,added] : resumes
  if (review) return <div className="panel spacing"><h2>Review your application</h2><div className="content-grid"><div><strong>{profile.name}</strong><p>{user.email} · {profile.phone}</p><p>{job.title}</p><p>Resume · {choice.find((item) => item.id === draft.resumeId)?.file.name}</p></div><div><p>Expected salary · {money(draft.expectedSalary)}</p><p>Notice period · {draft.noticePeriod || '—'}</p><p>Available · {dateLabel(draft.availability)}</p></div></div>{draft.coverLetter && <><h3>Cover letter</h3><p className="whitespace-pre-wrap">{draft.coverLetter}</p></>}{draft.answers.map((answer) => <div key={answer.questionId}><strong>{questions.find((question) => question.id === answer.questionId)?.label}</strong><p>{answer.answer}</p></div>)}
    <ErrorBox error={action.error} /><div className="inline"><Button variant="outline" onClick={() => setReview(false)}>Edit application</Button><Button disabled={action.busy} onClick={() => action.run(async () => { await api.post('/jobseeker/applications',draft);navigate('/jobseeker/applications') },'Application submitted. Check your email for confirmation.')}>Submit application <ArrowRight size={16} /></Button></div></div>
  return <div className="spacing"><form className="panel spacing" onSubmit={(e) => {
    e.preventDefault();const body = values(e)
    setDraft({ jobId:job.id,resumeId:body.resumeId,coverLetter:body.coverLetter,expectedSalary:body.expectedSalary ? Number(body.expectedSalary) : undefined,
      noticePeriod:body.noticePeriod,availability:body.availability,answers:questions.filter((item) => body[item.id]?.trim()).map((item) => ({ questionId:item.id,answer:body[item.id] })) });setReview(true)
  }}><h2>{job.title}</h2><p>{profile.name} · {user.email} · {profile.phone || 'Add your phone in Profile'}</p>
    <Field label="Resume"><Option name="resumeId" values={choice.map((item) => ({ value:item.id,label:item.file.name + ' (v' + item.version + ')' }))} defaultValue={draft?.resumeId || added?.id || choice[0]?.id || ''} empty="Select a resume" required /></Field>
    <div className="form-grid"><Field label="Expected salary (USD)"><input name="expectedSalary" type="number" min="0" defaultValue={draft?.expectedSalary ?? profile.expectedSalary} /></Field><Field label="Notice period"><input name="noticePeriod" placeholder="e.g. 30 days" maxLength={90} defaultValue={draft?.noticePeriod} /></Field><Field label="Availability date"><input name="availability" type="date" defaultValue={draft?.availability} /></Field></div>
    <Field label="Cover letter"><textarea name="coverLetter" maxLength={5000} defaultValue={draft?.coverLetter} /></Field>
    {questions.map((item) => <Field key={item.id} label={item.label} hint="Optional"><textarea name={item.id} maxLength={2000} defaultValue={draft?.answers.find((answer) => answer.questionId === item.id)?.answer} /></Field>)}
    <Button type="submit" className="justify-self-start">Review application <ArrowRight size={16} /></Button></form>
    <form className="panel spacing" onSubmit={(e) => { e.preventDefault();const form = e.currentTarget;const file = new FormData(form).get('file');action.run(async () => {
      if (file.size > 5*1024*1024) throw Error('Choose a file up to 5 MB.')
      setAdded(await upload('/jobseeker/resume',file));form.reset()
    },'Resume uploaded.') }}><h2>Upload another resume version</h2><Field label="PDF or DOC, maximum 5 MB"><input required name="file" type="file" accept=".pdf,.doc" /></Field><ErrorBox error={action.error} /><Button type="submit" variant="outline" disabled={action.busy} className="justify-self-start">Upload resume</Button></form>
  </div>
}
