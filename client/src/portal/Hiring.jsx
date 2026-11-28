import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { arrangements, departments, jobTypes, levels } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { Button, dateLabel, Empty, ErrorBox, Field, Option, Status, useAction } from '../ui.jsx'
import { employerOptions, Files, FormFields, FormPanel, parseFields } from './Forms.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'

const statusList = ['Applied','Under Review','Shortlisted','Interview Scheduled','Rejected','Selected','Withdrawn']
const allowedBulk = ['Under Review','Shortlisted','Rejected','Selected']
const select = (values) => ({ values })
const optional = { required:false }
const fields = [['title','Job title'],['department','Department','select',select(departments)],['location','Location'],['type','Job type','select',select(jobTypes)],['level','Experience level','select',select(levels)],['arrangement','Work arrangement','select',select(arrangements)],['salaryMin','Minimum salary (USD)','number'],['salaryMax','Maximum salary (USD)','number'],['deadline','Application deadline','date'],['skills','Skills, comma separated','tags',optional],['description','Role overview','textarea'],['responsibilities','Responsibilities, one per line','lines',optional],['requirements','Requirements, one per line','lines',optional],['benefits','Benefits, one per line','lines',optional],['questions','Screening questions, one per line','lines',optional]]
export function Jobs({ role }) {
  const source = useApi('/' + role + '/jobs',[])
  const [q,setQ] = useState('')
  const [approval,setApproval] = useState('')
  return <div className="spacing"><PortalTitle title={role === 'admin' ? 'Job approvals & postings' : 'Recruitment'} action={<div className="inline"><Button to="/careers" variant="outline">View Careers</Button><Button to={'/' + role + '/jobs/new'}><Plus size={16} />Post a job</Button></div>}>{role === 'admin' ? 'Create and approve jobs. Approved openings appear on Careers while applications are open and the deadline is current.' : 'Submit openings for Admin approval and review applications from Careers.'}</PortalTitle>
    <div className="panel filters"><Field label="Search jobs"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job title or location" /></Field><Field label="Approval"><Option values={['Pending','Approved','Rejected']} value={approval} onChange={(e) => setApproval(e.target.value)} /></Field></div>
    <Load source={source} emptyTitle="No jobs posted yet">{(rows) => <Table rows={rows.filter((job) => (!approval || job.approval === approval) && (job.title + ' ' + job.location).toLowerCase().includes(q.toLowerCase()))} columns={[
      ['Job',(job) => <Link className="word-link" to={'/' + role + '/jobs/' + job.id}>{job.title}</Link>],['Department','department'],['Location','location'],['Approval',(job) => <Status>{job.approval}</Status>],
      ['Careers visibility',(job) => <Status>{job.careersStatus}</Status>],['Deadline',(job) => dateLabel(job.deadline)],
    ]} />}</Load>
  </div>
}
export function JobEditor({ role,edit = false }) {
  const { id } = useParams()
  const data = useApi(edit ? '/' + role + '/jobs/' + id : null)
  const catalog = useApi(role === 'admin' && !edit ? '/admin/options' : null)
  return <div className="spacing"><PortalTitle title={edit ? 'Edit job' : 'Post a job'} action={<Button variant="outline" to={'/' + role + '/jobs' + (edit ? '/' + id : '')}><ArrowLeft size={16} />Back</Button>} />
    {edit ? <Load source={data}>{(record) => <JobForm role={role} record={record} />}</Load> : role === 'admin' ? <Load source={catalog}>{(items) => items.employers.length ? <JobForm role={role} employers={items.employers} /> : <Empty title="No approved Employers"><p>Create an Employer account or approve an existing registration to post a job.</p><Button className="mt-3" to="/admin/users/new?role=employer&next=%2Fadmin%2Fjobs%2Fnew">Create Employer account</Button></Empty>}</Load> : <JobForm role={role} />}
  </div>
}
function JobForm({ role,record,employers }) {
  const navigate = useNavigate()
  const action = useAction()
  const descriptors = employers ? [['employerId','Hiring Employer','select',select(employerOptions(employers))],...fields] : fields
  return <FormPanel title="Job details" action={action} submit={record ? 'Save job' : role === 'admin' ? 'Save for approval' : 'Submit for approval'} onSubmit={(entries) => action.run(async () => {
    const body = parseFields(entries,descriptors)
    if (body.salaryMin > body.salaryMax) throw Error('Maximum salary must be at least the minimum.')
    const path = '/' + role + '/jobs'
    const { data } = record ? await api.put(path + '/' + record.id,body) : await api.post(path,body)
    navigate(path + '/' + data.id)
  },record ? 'Job updated.' : 'Job submitted for approval.')}><FormFields fields={descriptors} data={record} /></FormPanel>
}
export function JobWorkspace({ role }) {
  const { id } = useParams()
  const source = useApi('/' + role + '/jobs/' + id)
  return <div className="spacing"><Button to={'/' + role + '/jobs'} variant="outline" className="justify-self-start"><ArrowLeft size={16} />Back to jobs</Button><Load source={source}>{(job) => <><JobSummary job={job} role={role} reload={source.reload} />{role === 'employer' && <Applicants job={job} />}</>}</Load></div>
}
function JobSummary({ job,role,reload }) {
  const path = '/' + role + '/jobs/' + job.id
  const action = useAction()
  const navigate = useNavigate()
  const [reject,setReject] = useState(false)
  const patch = (route,body,message) => action.run(async () => { await api.patch(path + '/' + route,body);setReject(false);reload() },message)
  return <><PortalTitle eyebrow={job.department} title={job.title} action={<Button to={path + '/edit'} variant="outline">Edit job</Button>}>{job.location} · {job.type} · Closes {dateLabel(job.deadline)}</PortalTitle>
    <section className="panel spacing"><div className="inline"><span>Approval</span><Status>{job.approval}</Status><span className="ml-2">Careers</span><Status>{job.careersStatus}</Status></div>{job.approvalReason && <p>Approval feedback · {job.approvalReason}</p>}<p>{job.description}</p>
    <div className="inline">{job.careersStatus === 'Live' && <Button to={'/careers/' + job.id}>View on Careers</Button>}{role === 'admin' && job.approval !== 'Approved' && <Button disabled={action.busy} onClick={() => patch('approval',{ approval:'Approved' },'Job approved.')}>Approve for Careers</Button>}{role === 'admin' && job.approval !== 'Rejected' && <Button variant="outline" onClick={() => setReject(!reject)}>Reject job</Button>}
    {(job.open || role === 'admin') && <Button variant="outline" disabled={action.busy} onClick={() => { if (window.confirm((job.open ? 'Close' : 'Reopen') + ' this job?')) patch('close',{ open:!job.open },job.open ? 'Job closed.' : 'Job reopened.') }}>{job.open ? 'Close job' : 'Reopen job'}</Button>}
    <Button variant="outline" disabled={action.busy} onClick={() => { if (window.confirm('Delete this job?')) action.run(async () => { await api.delete(path);navigate('/' + role + '/jobs') },'Job deleted.') }}>Delete job</Button></div><ErrorBox error={action.error} />
    {reject && <FormPanel title="Reject job posting" action={action} submit="Confirm rejection" onSubmit={({ reason }) => patch('approval',{ approval:'Rejected',reason },'Job rejected.')}><Field label="Reason"><textarea name="reason" maxLength={1500} required /></Field></FormPanel>}</section>
  </>
}
function Applicants({ job }) {
  const [q,setQ] = useState('')
  const [status,setStatus] = useState('')
  const [view,setView] = useState('table')
  const [selected,setSelected] = useState([])
  const [appId,setAppId] = useState('')
  const path = '/employer/jobs/' + job.id + '/applications'
  const apps = useApi(path + '?' + new URLSearchParams({ q,status }),[])
  const action = useAction()
  const current = apps.value.find((item) => item.id === appId)
  const toggle = (id) => setSelected((old) => old.includes(id) ? old.filter((item) => item !== id) : [...old,id])
  return <section className="spacing"><div className="inline spread"><h2>Applicants</h2><div className="inline"><Button variant={view === 'table' ? 'primary' : 'outline'} onClick={() => setView('table')}>List view</Button><Button variant={view === 'board' ? 'primary' : 'outline'} onClick={() => setView('board')}>Pipeline board</Button></div></div>
    <div className="panel filters"><Field label="Find applicants"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" /></Field><Field label="Applicant status"><Option values={statusList} value={status} onChange={(e) => setStatus(e.target.value)} /></Field>
    {selected.length > 0 && <form className="inline" onSubmit={(e) => {
      e.preventDefault();const status = new FormData(e.currentTarget).get('status');action.run(async () => { await api.patch(path + '/bulk',{ ids:selected,status });setSelected([]);apps.reload() },'Applicant statuses updated.')
    }}><Field label={'Bulk action · ' + selected.length + ' selected'}><Option name="status" values={allowedBulk} required empty="Choose status" /></Field><Button type="submit" disabled={action.busy}>Apply</Button><Button variant="outline" onClick={() => setSelected([])}>Clear selection</Button></form>}</div>
    <ErrorBox error={action.error} /><Load source={apps} emptyTitle="No applicants match the filters">{(rows) => view === 'board' ? <div className="kanban" tabIndex={0} aria-label="Applicant pipeline">{statusList.map((status) => <section key={status}><h3>{status}</h3>{rows.filter((row) => row.status === status).map((row) => <article key={row.id} className="panel spacing"><strong className="text-sm">{row.name}</strong><Button variant="outline" onClick={() => setAppId(row.id)}>Review</Button></article>)}</section>)}</div> : <Table rows={rows} columns={[
      ['Select',(row) => <input type="checkbox" aria-label={'Select ' + row.name} disabled={row.status === 'Withdrawn'} checked={selected.includes(row.id)} onChange={() => toggle(row.id)} />],
      ['Candidate','name'],['Email','email'],['Status',(row) => <Status>{row.status}</Status>],['Applied',(row) => dateLabel(row.createdAt)],['Actions',(row) => <Button variant="outline" onClick={() => setAppId(row.id)}>Review</Button>],
    ]} />}</Load>
    {current && <ApplicantPanel key={current.id + current.updatedAt} application={current} role="employer" reload={apps.reload} onClose={() => setAppId('')} />}
  </section>
}
export function ApplicantPanel({ application:app,role,reload,onClose }) {
  const [status,setStatus] = useState(app.status === 'Applied' ? 'Under Review' : app.status)
  const action = useAction()
  const path = '/' + role + '/applications/' + app.id
  const exec = (task,message) => action.run(async () => { await task();reload() },message)
  return <section className="panel spacing"><div className="inline spread"><h2>{app.name}</h2>{onClose && <Button variant="outline" onClick={onClose}>Close review</Button>}</div>
    <p>{app.email}{app.phone && ' · ' + app.phone}{app.jobTitle && ' · ' + app.jobTitle}</p><div className="inline"><Status>{app.status}</Status>{app.conversionStatus && <span className="tag">Conversion {app.conversionStatus.toLowerCase()}</span>}</div>
    {app.resumeFile && app.status !== 'Withdrawn' && <Files files={[app.resumeFile]} previewPdf />}
    {app.coverLetter && <p className="whitespace-pre-wrap">{app.coverLetter}</p>}
    <p>Notice period · {app.noticePeriod || '—'} · Availability · {dateLabel(app.availability)}{app.expectedSalary != null && ' · Expected salary USD ' + app.expectedSalary.toLocaleString()}</p>
    {app.answers?.length > 0 && <div className="spacing"><h3>Screening answers</h3>{app.answers.map((answer) => <p key={answer.questionId}>{answer.question && <strong>{answer.question} · </strong>}{answer.answer}</p>)}</div>}
    {app.notes?.length > 0 && <div><h3>Internal notes</h3>{app.notes.map((note) => <p key={note.at}>{note.by} · {note.body}</p>)}</div>}
    {app.interviews.length > 0 && <div>{app.interviews.map((interview) => <p key={interview.id}>Interview · {new Date(interview.at).toLocaleString()} · <a className="word-link" href={interview.link}>Join</a></p>)}</div>}
    {app.status !== 'Withdrawn' && <FormPanel title="Update application" action={action} onSubmit={(values) => exec(() => api.patch(path + '/status',{
      status,feedback:values.feedback,note:values.note,rating:values.rating ? Number(values.rating) : undefined,
      interviewAt:values.interviewAt ? new Date(values.interviewAt).toISOString() : undefined,interviewLink:values.interviewLink || '',
    }),'Application updated.')}>
      <div className="form-grid"><Field label="Status"><Option values={statusList.slice(1,-1)} empty={false} name="status" value={status} onChange={(e) => setStatus(e.target.value)} /></Field><Field label="Internal rating (1–5)"><input name="rating" type="number" min="1" max="5" defaultValue={app.rating} /></Field>
        {status === 'Interview Scheduled' && <><Field label="Interview date and time"><input name="interviewAt" type="datetime-local" required /></Field><Field label="Meeting link"><input name="interviewLink" type="url" required /></Field></>}</div>
      <Field label="Feedback visible to the candidate"><textarea name="feedback" maxLength={2000} defaultValue={app.feedback} /></Field><Field label="Internal note"><textarea name="note" maxLength={2000} /></Field>
    </FormPanel>}
    {role === 'employer' && app.status === 'Selected' && !app.conversionStatus && <Button onClick={() => exec(() => api.post(path + '/convert'),'Conversion requested.')} className="justify-self-start">Request employee conversion</Button>}
    {role === 'admin' && <div className="spacing">{app.conversionStatus === 'Pending' && <FormPanel title="Employee conversion" action={action} submit="Approve conversion" onSubmit={({ workEmail }) => exec(() => api.patch(path + '/conversion',{ approved:true,workEmail }),'Employee record created.')} extra={<Button variant="outline" disabled={action.busy} onClick={() => exec(() => api.patch(path + '/conversion',{ approved:false }),'Conversion rejected.')}>Reject conversion</Button>}>
      <Field label="Public work email"><input type="email" name="workEmail" required /></Field>
    </FormPanel>}<Button variant="outline" className="justify-self-start" onClick={() => { if (window.confirm('Delete this application?')) exec(() => api.delete(path),'Application deleted.') }}>Delete application</Button></div>}
    <ErrorBox error={action.error} />
  </section>
}
