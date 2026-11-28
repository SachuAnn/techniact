import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react'
import { departments } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { Avatar, Button, dateLabel, ErrorBox, Field, money, Option, Status, useAction } from '../ui.jsx'
import { ProjectTable } from './Dashboard.jsx'
import { employerLabel, employerOptions, FilePicker, Files, FormFields, FormPanel, parseFields, Repeat, repeatValues, toOptions, upload, values } from './Forms.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'

const priority = ['Low','Medium','High','Critical']
const states = ['Draft','Posted','Reassigned','Under Review','In Progress','Submitted for Review','Changes Requested','Approved','Completed','Rejected','Cancelled']
const pending = ['Posted','Reassigned','Under Review']
const rejectReasons = ['Capacity constraints','Skills mismatch','Timeline conflict','Budget constraints','Other']
const option = (values, required = true) => ({ values,required })
const optional = { required:false }
const roleTitle = { employer:'Assigned Projects',director:'Projects',admin:'Projects',client:'Projects' }
export function Projects({ role }) {
  const source = useApi('/' + role + '/projects',[])
  const [filter,setFilter] = useState({})
  const canAssign = role === 'admin' || role === 'director'
  const filtered = (rows) => rows.filter((item) => (!filter.status || item.status === filter.status)
    && (!filter.priority || item.priority === filter.priority) && (!filter.deadline || item.deadline <= filter.deadline)
    && (!filter.q || [item.title || item.project?.title,...(item.employers || []).map(employerLabel)].join(' ').toLowerCase().includes(filter.q.trim().toLowerCase())))
  const update = (key,event) => setFilter((old) => ({ ...old,[key]:event.target.value }))
  return <div className="spacing"><PortalTitle title={roleTitle[role]} action={canAssign && <Button to={'/' + role + '/projects/new'}><Plus size={16} />Create project</Button>}>{role === 'employer' ? 'Review briefs, respond to Directors, and submit completed work.' : 'View project deadlines, status and delivery milestones.'}</PortalTitle><div className="panel filters"><Field label="Search projects"><input placeholder={canAssign ? 'Project title or employer' : 'Project title'} onChange={(event) => update('q',event)} /></Field><Field label="Status"><Option values={states} onChange={(event) => update('status',event)} /></Field><Field label="Priority"><Option values={priority} onChange={(event) => update('priority',event)} /></Field><Field label="Deadline on or before"><input type="date" onChange={(event) => update('deadline',event)} /></Field></div><Load source={source} emptyTitle="No projects yet">{(rows) => <ProjectTable role={role} rows={filtered(rows)} />}</Load></div>
}
const fields = [['title','Project title'],['department','Department','select',option(departments)],['priority','Priority','select',option(priority)],['budget','Budget (USD)','number'],['startDate','Start date','date'],['deadline','Deadline','date'],['description','Project brief','textarea'],['skills','Required skills, comma separated','tags',optional]]
function EmployeeChoices({ label,employees,selected,onChange }) {
  return <fieldset className="spacing">
    <legend>{label}</legend>
    {employees.length ? <div className="check-grid">{employees.map((employee) => <label className="inline text-sm" key={employee.id}>
      <input type="checkbox" checked={selected.includes(employee.id)} onChange={(event) => onChange(event.target.checked ? [...selected,employee.id] : selected.filter((id) => id !== employee.id))} />
      <span>{employee.name}{employee.designation && ' · ' + employee.designation}</span>
    </label>)}</div> : <p>Add employees to this Employer’s Company Profile or Employees page.</p>}
  </fieldset>
}
function AssignedEmployees({ employees }) {
  return employees?.length ? <ul className="grid gap-1">{employees.map((person) => <li key={person.id}>{person.name}{person.designation && <span className="text-sm text-slate-600"> · {person.designation}</span>}</li>)}</ul> : <p>No employees specified.</p>
}
export function ProjectEditor({ role, edit = false }) {
  const options = useApi('/' + role + '/options')
  const { id } = useParams()
  const project = useApi(edit ? '/' + role + '/projects/' + id : null)
  return <div className="spacing"><PortalTitle title={edit ? 'Edit project' : 'Create project'} action={<Button variant="outline" to={'/' + role + '/projects' + (edit ? '/' + id : '')}><ArrowLeft size={16} />Back</Button>} />
    <Load source={options}>{(catalog) => edit ? <Load source={project}>{(record) => <ProjectForm role={role} options={catalog} record={record} />}</Load> : <ProjectForm role={role} options={catalog} />}</Load>
  </div>
}
async function uploadProjectFiles(role, files) {
  if (files.length > 10 || files.some((file) => file.size > 10*1024*1024)) throw Error('Choose up to 10 PDF, DOC or ZIP files, each 10 MB or smaller.')
  const stored = []
  for (const file of files) stored.push(await upload('/' + role + '/uploads',file))
  return stored
}
function ProjectForm({ role, options, record }) {
  const path = '/' + role + '/projects'
  const action = useAction()
  const navigate = useNavigate()
  const [files,setFiles] = useState([])
  const [oldFiles,setOldFiles] = useState(record?.attachments || [])
  const [draft,setDraft] = useState(record?.draft || false)
  const assignments = record?.assignments || []
  const current = assignments.filter((item) => item.status !== 'Cancelled')
  const [newEmployers,setNewEmployers] = useState(() => record?.draft ? record.employerIds || [] : [])
  const [staffing,setStaffing] = useState(() => Object.fromEntries([
    ...(record?.staffing || []).map(({ employerId,employeeIds }) => [employerId,employeeIds]),
    ...current.map((item) => [item.employerId,(item.employees || []).map(({ id }) => id)]),
  ]))
  const choices = employerOptions(options.employers.filter((employer) => !assignments.some((item) => item.employerId === employer.id)))
  const employerIds = [...current.map((item) => item.employerId),...newEmployers.filter((id) => choices.some((choice) => choice.value === id))]
  const supportsDirectorChoice = role === 'admin' && !record
  const returnTo = encodeURIComponent('/admin/projects/new')
  const descriptors = [...fields,['clientId','Linked client','select',option(toOptions(options.clients),false)],
    ...(supportsDirectorChoice ? [['directorId','Posting Director','select',option(toOptions(options.directors))]] : [])]
  return <form className="panel spacing" onSubmit={(event) => {
    event.preventDefault();const form = new FormData(event.currentTarget);const entries = Object.fromEntries(form)
    action.run(async () => {
      if (!draft && !employerIds.length) throw Error('Choose at least one approved Employer to post this project.')
      const missing = employerIds.find((id) => !staffing[id]?.length)
      if (!draft && missing) throw Error('Choose at least one employee for every assigned Employer.')
      const employeePlan = employerIds.map((employerId) => ({ employerId,employeeIds:staffing[employerId] || [] }))
      const filesReady = await uploadProjectFiles(role,files)
      const body = { ...parseFields(entries,descriptors), employerIds,staffing:employeePlan,teamIds:form.getAll('team'),
        attachments:[...oldFiles,...filesReady].map((file) => file.id),draft,milestones:repeatValues(entries,'milestones') }
      const { data } = record ? await api.patch(path + '/' + record.id,body) : await api.post(path,body)
      navigate(path + '/' + data.id)
    }, record ? 'Project updated.' : draft ? 'Draft saved.' : 'Project posted.')
  }}>
    {supportsDirectorChoice && !options.directors.length && <div className="inline"><p>Create an approved Director account before posting a project.</p><Button to={'/admin/users/new?role=director&next=' + returnTo} variant="outline">Create Director account</Button></div>}
    <FormFields fields={descriptors} data={record || { priority:'Medium' }} />
    <fieldset><legend>Assigned employers {draft ? '(optional for a draft)' : '(required)'}</legend>
      {current.length > 0 && <ul className="grid gap-1 mb-2">{current.map((item) => <li className="inline text-sm" key={item.id}>{employerLabel({ name:item.employerName,company:item.employerCompany })}<Status>{item.status}</Status></li>)}</ul>}
      {choices.length > 0 && <div className="check-grid">{choices.map(({ value,label }) => <label key={value} className="inline break-all text-sm"><input type="checkbox" checked={newEmployers.includes(value)} onChange={(event) => setNewEmployers((items) => event.target.checked ? [...items,value] : items.filter((id) => id !== value))} />{label}</label>)}</div>}
      {current.length > 0 && <p className="text-sm">Use Reassign on the project page to transfer an existing assignment.</p>}
      {!current.length && !choices.length && <div className="inline"><p>No approved Employers are available to assign.</p>{role === 'admin' && <Button to={'/admin/users/new?role=employer&next=' + returnTo} variant="outline">Create Employer account</Button>}</div>}
    </fieldset>
    {employerIds.length > 0 && <section className="panel spacing"><div><h2>Assigned employees</h2><p>Choose at least one employee from each Employer’s team to post the project.</p></div>{employerIds.map((id) => {
      const prior = current.find((item) => item.employerId === id)
      const employer = options.employers.find((item) => item.id === id)
      const employees = [...new Map([...(prior?.employees || []),...(employer?.employees || [])].map((item) => [item.id,item])).values()]
      const label = employer ? employerLabel(employer) : prior?.employerName
      return <EmployeeChoices key={id} label={label} employees={employees} selected={staffing[id] || []} onChange={(selected) => setStaffing((old) => ({ ...old,[id]:selected }))} />
    })}</section>}
    <fieldset><legend>Team members visible to the client</legend><div className="check-grid">{options.employees.map((person) => <label key={person.id} className="inline text-sm"><input type="checkbox" name="team" value={person.id} defaultChecked={record?.teamIds?.includes(person.id)} />{person.name}</label>)}</div></fieldset>
    <Repeat name="milestones" title="Milestones" fields={[[ 'title','Milestone' ],['deadline','Due date','date'],['done','Completed','checkbox']]} initial={record?.milestones} />
    <FilePicker label="Project attachments" accept=".pdf,.doc,.zip" limit={10} files={files} setFiles={setFiles} />
    {oldFiles.map((file) => <div key={file.id} className="inline"><p>{file.name}</p><Button variant="outline" onClick={() => setOldFiles((items) => items.filter((item) => item.id !== file.id))}>Remove</Button></div>)}
    {(!record || record.draft) && <label className="inline"><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} />Save as draft</label>}
    <ErrorBox error={action.error} /><Button type="submit" disabled={action.busy} className="justify-self-start">{action.busy ? 'Saving…' : draft ? 'Save draft' : record ? 'Update project' : 'Post project'} <ArrowRight size={16} /></Button>
  </form>
}
export function ProjectDetail({ role }) {
  const { id } = useParams()
  const source = useApi('/' + role + '/projects/' + id)
  return <div className="spacing"><Button variant="outline" to={'/' + role + '/projects'} className="justify-self-start"><ArrowLeft size={16} />Back to projects</Button><Load source={source}>{(project) => <ProjectView project={project} role={role} reload={source.reload} />}</Load></div>
}
function ProjectView({ project,role,reload }) {
  const director = ['admin','director'].includes(role)
  const rolePath = '/' + role + '/projects/' + project.id
  return <>
    <PortalTitle eyebrow={project.department} title={project.title} action={director && !project.cancelled && <Button to={rolePath + '/edit'} variant="outline">Edit project</Button>}>{project.directorName} · {project.priority} priority · Due {dateLabel(project.deadline)}</PortalTitle>
    <div className="detail-layout"><div className="spacing"><article className="panel spacing"><div className="inline spread"><h2>Project brief</h2><Status>{project.status}</Status></div><p className="whitespace-pre-wrap">{project.description}</p><div className="badges">{project.skills.map((skill) => <span key={skill} className="tag">{skill}</span>)}</div><p>Start {dateLabel(project.startDate)} · Budget {money(project.budget)}</p><h3>Documents</h3><Files files={project.attachments} previewPdf /></article>
      {role === 'employer' && <EmployerActions project={project} reload={reload} />}
      {role === 'employer' && <section className="panel spacing"><h2>Assigned employees</h2><AssignedEmployees employees={project.assignments[0]?.employees} /></section>}
      {director && <DirectorActions role={role} project={project} reload={reload} />}
      {project.submissions?.length > 0 && <section className="panel spacing"><h2>{role === 'client' ? 'Approved deliverables' : 'Submitted work'}</h2>{project.submissions.map((submission) => <div className="spacing" key={submission.id}><strong>Version {submission.version} · {dateLabel(submission.createdAt)}</strong>{submission.notes && <p>{submission.notes}</p>}<Files files={submission.files} previewPdf /></div>)}</section>}
      {role !== 'client' && project.assignments?.length > 0 && <ProjectDiscussion role={role} project={project} reload={reload} />}
      {role === 'client' && <Button to={'/client/requests?project=' + project.id} className="justify-self-start">Send project feedback</Button>}
    </div><aside className="spacing"><section className="panel spacing"><h2>Milestones</h2>{role === 'client' && <div><progress className="progress" value={project.progress} max={100} aria-label="Project progress" /><p>{project.progress}% complete</p></div>}{project.milestones.length ? project.milestones.map((item) => <div key={item.id} className="inline spread"><div><strong className="text-sm">{item.title}</strong><p>{dateLabel(item.deadline)}</p></div><Status>{item.done ? 'Completed' : 'Pending'}</Status></div>) : <p>No milestones added.</p>}</section>
    <section className="panel spacing"><h2>Project team</h2>{project.team.length ? project.team.map((person) => <Link className="inline" key={person.id} to={'/employees/' + person.id}><Avatar name={person.name} photo={person.photo} /><div><strong className="text-sm">{person.name}</strong><p className="text-xs">{person.title}</p></div></Link>) : <p>No team members listed.</p>}</section>
    <section className="panel"><h2>Status history</h2><div className="timeline">{project.history.map((item) => <div key={item.id}><strong className="text-sm">{item.status}</strong><p>{item.actorName && item.actorName + ' · '}{dateLabel(item.createdAt)}</p>{item.comment && <p className="whitespace-pre-wrap">{item.comment}</p>}</div>)}</div></section></aside></div>
  </>
}
function EmployerActions({ project,reload }) {
  const assignment = project.assignments[0]
  const [operation,setOperation] = useState('')
  const [files,setFiles] = useState([])
  const action = useAction()
  const path = '/employer/projects/' + assignment.id
  const execute = (method,endpoint,body,message) => action.run(async () => { await api[method](path + endpoint,body);setOperation('');reload() },message)
  if (pending.includes(assignment.status)) return <section className="panel spacing"><h2>Respond to assignment</h2><div className="inline"><Button onClick={() => setOperation('accept')}>Accept</Button><Button variant="outline" onClick={() => setOperation('reject')}>Reject</Button>{assignment.status !== 'Under Review' && <Button variant="outline" onClick={() => setOperation('review')}>Review</Button>}</div><ErrorBox error={action.error} />
    {operation === 'accept' && <ResponseDialog title="Accept assignment" close={() => setOperation('')}><p>Accept this assignment and move it to In Progress?</p><ErrorBox error={action.error} /><div className="inline"><Button disabled={action.busy} onClick={() => execute('patch','/accept',{},'Project accepted.')}>Confirm acceptance</Button><Button variant="outline" onClick={() => setOperation('')}>Cancel</Button></div></ResponseDialog>}
    {operation === 'reject' && <ResponseDialog title="Reject assignment" close={() => setOperation('')}><form className="spacing" onSubmit={(event) => { event.preventDefault();execute('patch','/reject',values(event),'Project rejected.') }}>
      <Field label="Rejection reason"><Option name="reason" values={rejectReasons} empty="Select a reason" required /></Field><Field label="Explain your decision"><textarea name="comment" required maxLength={2000} /></Field><ErrorBox error={action.error} /><div className="inline"><Button type="submit" variant="danger" disabled={action.busy}>Confirm rejection</Button><Button variant="outline" onClick={() => setOperation('')}>Cancel</Button></div>
    </form></ResponseDialog>}
    {operation === 'review' && <FormPanel title="Request clarification" action={action} submit="Start review" onSubmit={(body) => execute('patch','/review',body,'Project moved to review.')} extra={<Button variant="outline" onClick={() => setOperation('')}>Cancel</Button>}><Field label="Question for the Director"><textarea name="comment" required maxLength={2000} /></Field></FormPanel>}</section>
  if (!['In Progress','Changes Requested'].includes(assignment.status)) return assignment.rejectionReason && <div className="panel"><p>Rejection reason · {assignment.rejectionReason} · {assignment.rejectionComment}</p></div>
  return <FormPanel title="Submit completed work" submit="Submit for review" action={action} onSubmit={(body) => action.run(async () => {
    if (!files.length) throw Error('Attach at least one deliverable.')
    const attached = await uploadProjectFiles('employer',files);await api.post(path + '/submit',{ notes:body.notes,files:attached.map((file) => file.id) });reload()
  },'Work submitted for review.')}>
    <FilePicker label="Deliverables" accept=".pdf,.doc,.zip" limit={10} files={files} setFiles={setFiles} /><Field label="Delivery notes"><textarea name="notes" maxLength={3000} required /></Field>
  </FormPanel>
}
function ResponseDialog({ title,close,children }) {
  const element = useRef(null)
  const heading = useId()
  useEffect(() => { element.current?.showModal() },[])
  return <dialog ref={element} aria-labelledby={heading} onCancel={close}><div className="spacing"><div className="inline spread"><h2 id={heading}>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={19} /></button></div>{children}</div></dialog>
}
function DirectorActions({ role,project,reload }) {
  const options = useApi('/' + role + '/options')
  const [mode,setMode] = useState('')
  const path = '/' + role + '/projects/' + project.id
  const action = useAction()
  const navigate = useNavigate()
  const submit = (to,body,message) => action.run(async () => { await api.patch(path + '/' + to,body);setMode('');reload() },message)
  const active = project.assignments
  const reassignable = active.filter((item) => ['Posted','Reassigned','Under Review','Rejected','Cancelled','In Progress','Changes Requested'].includes(item.status))
  const decision = active.filter((item) => ['Submitted for Review','Approved'].includes(item.status))
  return <section className="panel spacing"><h2>Manage assignments</h2>
    {active.length > 0 && <Table rows={active} columns={[[ 'Employer',(row) => employerLabel({ name:row.employerName,company:row.employerCompany }) ],['Assigned employees',(row) => <AssignedEmployees employees={row.employees} />],['Status',(row) => <Status>{row.status}</Status>],['Response',(row) => row.rejectionReason ? row.rejectionReason + ' · ' + row.rejectionComment : row.acceptedAt ? 'Accepted ' + dateLabel(row.acceptedAt) : '—']]} />}
    <div className="inline">
      {!project.draft && !project.cancelled && decision.length > 0 && <Button variant="outline" onClick={() => setMode('decision')}>Review work</Button>}
      {!project.cancelled && !project.draft && reassignable.length > 0 && <Button variant="outline" onClick={() => setMode('reassign')}>Reassign</Button>}
      {(project.cancelled || project.draft || active.some((row) => row.status !== 'Completed')) && <Button variant="outline" onClick={() => setMode(project.cancelled ? 'reopen' : 'cancel')}>{project.cancelled ? 'Reopen project' : 'Cancel project'}</Button>}
      {role === 'admin' && !project.cancelled && !project.draft && <Button variant="outline" onClick={() => setMode('override')}>Override status</Button>}
      {role === 'admin' && <Button variant="outline" onClick={() => { if (window.confirm('Delete this project?')) action.run(async () => { await api.delete(path);navigate('/admin/projects') },'Project deleted.') }}>Delete project</Button>}
    </div>
    {(mode === 'cancel' || mode === 'reopen') && <FormPanel title={mode === 'cancel' ? 'Confirm cancellation' : 'Reopen project'} action={action} submit={mode === 'cancel' ? 'Confirm cancellation' : 'Reopen project'} onSubmit={(body) => submit('lifecycle',{ ...body,action:mode },mode === 'cancel' ? 'Project cancelled.' : 'Project reopened.')}><Field label="Reason"><textarea name="reason" maxLength={2500} required /></Field></FormPanel>}
    {mode === 'reassign' && <Load source={options}>{(choices) => <ReassignForm rows={reassignable} employers={choices.employers} action={action} submit={(body) => submit('lifecycle',{ ...body,action:'reassign' },'Assignment updated.')} />}</Load>}
    {mode === 'decision' && <ReviewForm rows={decision} action={action} submit={(body) => submit('review',body,'Review saved.')} />}
    {mode === 'override' && <FormPanel title="Override assignment status" action={action} submit="Apply override" onSubmit={(body) => submit('override',body,'Status updated.')}><Field label="Assignment"><Option name="assignmentId" values={active.map((row) => ({ value:row.id,label:row.employerName + ' · ' + row.status }))} required /></Field><Field label="Status"><Option name="status" values={['Reassigned','Under Review','In Progress','Changes Requested','Rejected','Cancelled']} required /></Field><Field label="Reason"><textarea name="reason" maxLength={2500} required /></Field></FormPanel>}
  </section>
}
function ReassignForm({ rows,employers,action,submit }) {
  const [employerId,setEmployerId] = useState('')
  const [employeeIds,setEmployeeIds] = useState([])
  const employer = employers.find((item) => item.id === employerId)
  return <FormPanel title="Reassign an employer" action={action} submit="Reassign" onSubmit={(body) => submit({ ...body,employeeIds })}>
    <Field label="Current assignment"><Option name="assignmentId" values={rows.map((row) => ({ value:row.id,label:row.employerName + ' · ' + row.status }))} required /></Field>
    <Field label="Assign to"><Option name="employerId" value={employerId} onChange={(event) => { setEmployerId(event.target.value);setEmployeeIds([]) }} values={employerOptions(employers)} required /></Field>
    {employer && <EmployeeChoices label="Assigned employees" employees={employer.employees} selected={employeeIds} onChange={setEmployeeIds} />}
    <Field label="Reason"><textarea name="reason" maxLength={2500} required /></Field>
  </FormPanel>
}
function ReviewForm({ rows,action,submit }) {
  const [selection,setSelection] = useState(rows[0]?.id)
  const [decision,setDecision] = useState('')
  const current = rows.find((row) => row.id === selection)
  const choices = current?.status === 'Approved' ? [{ value:'complete',label:'Mark completed' }] : [{ value:'approve',label:'Approve' },{ value:'changes',label:'Request changes' },{ value:'decline',label:'Reject submission' }]
  return <FormPanel title="Review submitted work" action={action} submit="Save review" onSubmit={submit}><Field label="Assignment"><Option name="assignmentId" values={rows.map((row) => ({ value:row.id,label:row.employerName + ' · ' + row.status }))} value={selection} onChange={(e) => { setSelection(e.target.value);setDecision('') }} empty={false} /></Field><Field label="Decision"><Option name="action" required values={choices} value={decision} onChange={(e) => setDecision(e.target.value)} /></Field><Field label="Feedback"><textarea name="feedback" required={['changes','decline'].includes(decision)} maxLength={3000} /></Field></FormPanel>
}
function ProjectDiscussion({ project,reload }) {
  const [selected,setSelected] = useState(project.assignments[0].id)
  const action = useAction()
  return <section className="panel spacing"><h2>Project discussion</h2>{project.assignments.length > 1 && <Field label="Employer thread"><Option empty={false} value={selected} values={project.assignments.map((item) => ({ value:item.id,label:item.employerName }))} onChange={(e) => setSelected(e.target.value)} /></Field>}{project.comments.filter((comment) => comment.assignmentId === selected).map((comment) => <div key={comment.id}><strong>{comment.actorName}</strong><span className="text-xs ml-2">{dateLabel(comment.createdAt)}</span><p className="whitespace-pre-wrap">{comment.body}</p></div>)}{!project.cancelled && <form className="spacing" onSubmit={(event) => { event.preventDefault();const form = event.currentTarget;const entries = new FormData(form);action.run(async () => {
    await api.post('/projects/' + project.id + '/comments',{ assignmentId:selected,body:entries.get('body') });form.reset();reload()
  },'Comment sent.') }}><Field label="Add a comment"><textarea name="body" required maxLength={3500} /></Field><ErrorBox error={action.error} /><Button type="submit" disabled={action.busy} variant="outline" className="justify-self-start">Post comment</Button></form>}</section>
}
export function HiringRequest() {
  const options = useApi('/director/options')
  const action = useAction()
  const navigate = useNavigate()
  return <div className="spacing"><PortalTitle title="Request a job opening" /><Load source={options}>{(data) => <FormPanel title="Hiring request" action={action} submit="Send request" onSubmit={(body) => action.run(async () => { await api.post('/director/hiring-requests',body);navigate('/director/reports') },'Hiring request sent.')}>
    <FormFields fields={[[ 'employerId','Employer','select',option(toOptions(data.employers)) ],['title','Role title'],['description','Hiring needs','textarea']]} />
  </FormPanel>}</Load></div>
}
