import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { departments, levels } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { roleNames, useAuth } from '../context.jsx'
import { Button, dateLabel, ErrorBox, Field, money, Option, Status, useAction } from '../ui.jsx'
import { FormFields, FormPanel, parseFields, Repeat, repeatValues, toOptions } from './Forms.jsx'
import { ApplicantPanel } from './Hiring.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'
import { experienceFields, ProfileForm } from './Seeker.jsx'

const optional = { required:false }
const select = (values) => ({ values })
const roles = Object.entries(roleNames).map(([value,label]) => ({ value,label }))
const userFields = [['name','Full name'],['email','Email','email'],['phone','Phone','tel',optional],['password','Temporary password','password',{ hint:'Use at least 10 characters.',maxLength:72 }],['role','Account role','select',select(roles)],['approved','Account approved','checkbox']]
export function Users() {
  const [params] = useSearchParams()
  const [search,setSearch] = useState(params.get('q') || '')
  const [edit,setEdit] = useState(null)
  const [filter,setFilter] = useState('')
  const { user } = useAuth()
  const action = useAction()
  const source = useApi('/admin/users?q=' + encodeURIComponent(search),[])
  const mutate = (task,message) => action.run(async () => { await task();setEdit(null);source.reload() },message)
  return <div className="spacing"><PortalTitle title="User management" action={<Button to="/admin/users/new"><Plus size={16} />Create account</Button>}>Approve access, manage roles, and review account status.</PortalTitle>
    <div className="filters panel"><Field label="Find users"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email or role" /></Field><Field label="Account state"><Option values={['Pending','Approved','Blocked']} value={filter} onChange={(e) => setFilter(e.target.value)} /></Field></div><ErrorBox error={action.error} />
    <Load source={source} emptyTitle="No matching accounts">{(rows) => <Table rows={rows.filter((row) => !filter || filter === accountStatus(row))} columns={[
      ['Name','name'],['Email','email'],['Role',(row) => roleNames[row.role]],['Verification',(row) => row.verified ? 'Verified' : 'Awaiting email'],
      ['State',(row) => <Status>{accountStatus(row)}</Status>],['Actions',(row) => <div className="inline"><Button variant="outline" onClick={() => setEdit(row)}>Edit</Button>{row.id !== user.id && <><Button variant="outline" disabled={action.busy} onClick={() => mutate(() => api.patch('/admin/users/' + row.id,row.blocked ? { blocked:false } : row.approved ? { blocked:true } : { approved:true }),row.blocked ? 'User unblocked.' : row.approved ? 'User blocked.' : 'User approved.')}>{row.blocked ? 'Unblock' : row.approved ? 'Block' : 'Approve'}</Button>{!row.approved && !row.blocked && <Button variant="outline" onClick={() => mutate(() => api.patch('/admin/users/' + row.id,{ approved:false,blocked:true }),'Registration rejected.')}>Reject</Button>}<Button variant="outline" disabled={action.busy} onClick={() => { if (window.confirm('Delete account for ' + row.name + '?')) mutate(() => api.delete('/admin/users/' + row.id),'User deleted.') }}>Delete</Button></>}</div>],
    ]} />}</Load>
    {edit && <FormPanel key={edit.id} title={'Edit ' + edit.name} action={action} onSubmit={(body) => mutate(() => api.patch('/admin/users/' + edit.id,{ ...body,approved:body.approved === 'on' }),'Account updated.')} extra={<Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>}><FormFields fields={[userFields[0],userFields[2],userFields[4],userFields[5]]} data={edit} /></FormPanel>}
  </div>
}
function accountStatus(user) { return user.blocked ? 'Blocked' : user.approved ? 'Approved' : 'Pending' }
export function CreateUser({ clientOnly = false }) {
  const navigate = useNavigate()
  const action = useAction()
  const [params] = useSearchParams()
  const requestedRole = params.get('role')
  const role = ['director','employer'].includes(requestedRole) ? requestedRole : ''
  const requestedReturn = params.get('next')
  const back = clientOnly ? '/admin/clients' : role && ['/admin/projects/new','/admin/jobs/new'].includes(requestedReturn) ? requestedReturn : '/admin/users'
  const fields = clientOnly ? userFields.filter(([name]) => name !== 'role') : userFields
  return <div className="spacing"><PortalTitle title={clientOnly ? 'Create client account' : role ? 'Create ' + roleNames[role] + ' account' : 'Create user account'} action={<Button to={back} variant="outline"><ArrowLeft size={16} />Back</Button>} />
    <FormPanel title="Account details" action={action} submit="Create account" onSubmit={(body) => action.run(async () => {
      if (body.password.length < 10) throw Error('Use a password with at least 10 characters.')
      await api.post('/admin/users',{ ...parseFields(body,fields),...(clientOnly ? { role:'client' } : {}) })
      navigate(back)
    },'Account created.')}><FormFields fields={fields} data={{ role }} /></FormPanel>
  </div>
}
const employees = {
  title:'Employees', singular:'employee', columns:[['Employee','name'],['ID','employeeCode'],['Designation','title'],['Department','department'],['Location','location']],
  fields:[['name','Full name'],['title','Designation'],['employeeCode','Employee ID'],['department','Department','select',select(departments)],['location','Location'],
    ['level','Experience level','select',select(levels)],['years','Years of experience','number',{ max:70 }],['photo','Photo URL','url',optional],['email','Public email','email'],['phone','Public phone','tel',optional],
    ['bio','Biography','textarea',{ max:3000 }],['skills','Skills, comma separated','tags',optional],['education','Education, comma separated','tags',optional],
    ['certifications','Certifications, comma separated','tags',optional],['projects','Projects, comma separated','tags',optional],['linkedin','LinkedIn URL','url',optional],['github','GitHub URL','url',optional]],
}
const descriptors = {
  employees,
  services:{ title:'Services',singular:'service',columns:[['Service','name'],['Slug','slug'],['Description','description']],
    fields:[['name','Service name'],['slug','URL slug'],['icon','Icon','select',{ values:['code','cloud','brain','shield','layers','compass'],required:false }],['description','Short description','textarea',{ max:600 }],['detail','Detail page content','textarea',{ max:7000 }],['capabilities','Capabilities, comma separated','tags',optional]] },
  posts:{ title:'Blog posts',singular:'post',columns:[['Title','title'],['Category','category'],['Publish date',(row) => dateLabel(row.date)],['State',(row) => <Status>{row.published ? 'Published' : 'Draft'}</Status>]],
    fields:[['title','Post title'],['slug','URL slug'],['category','Category'],['date','Publish date','date'],['icon','Icon','select',{ values:['code','cloud','brain','shield','layers','compass'],required:false }],['description','Summary','textarea',{ max:600 }],['body','Article, one paragraph per line','lines'],['published','Published','checkbox']] },
  testimonials:{ title:'Testimonials',singular:'testimonial',columns:[['Name','name'],['Role','role'],['Quote','quote'],['State',(row) => <Status>{row.published ? 'Published' : 'Draft'}</Status>]],
    fields:[['name','Author name'],['role','Author title and company'],['quote','Quote','textarea',{ max:1600 }],['published','Published','checkbox']] },
  invoices:{ title:'Invoices',singular:'invoice',columns:[['Invoice','number'],['Title','title'],['Amount',(row) => money(row.amount)],['Due',(row) => dateLabel(row.dueDate)],['Status',(row) => <Status>{row.status}</Status>]],
    fields:[['number','Invoice reference'],['title','Description'],['amount','Amount (USD)','number'],['dueDate','Due date','date'],['status','Payment status','select',select(['Open','Paid','Overdue','Void'])]] },
}
export function Records({ kind, role = 'admin' }) {
  const record = descriptors[kind]
  const [search,setSearch] = useState('')
  const { user } = useAuth()
  const url = '/' + role + '/' + kind
  const source = useApi(url,[])
  const action = useAction()
  return <div className="spacing"><PortalTitle title={record.title} action={<Button to={url + '/new'}><Plus size={16} />Add {record.singular}</Button>} /><div className="panel filters"><Field label={'Search ' + record.title.toLowerCase()}><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field></div><ErrorBox error={action.error} />
    <Load source={source}>{(rows) => <Table rows={rows.filter((row) => [row.name,row.title,row.employeeCode,row.slug,row.number].join(' ').toLowerCase().includes(search.toLowerCase()))} columns={[...record.columns,
      ['Actions',(row) => <div className="inline">{kind === 'employees' && <Button variant="outline" to={'/employees/' + row.id}>Public profile</Button>}{(role === 'admin' || row.managedBy === user.id) && <Button variant="outline" to={url + '/' + row.id + '/edit'}>Edit</Button>}
      {role === 'admin' && <Button variant="outline" disabled={action.busy} onClick={() => { if (window.confirm('Delete this ' + record.singular + '?')) action.run(async () => { await api.delete(url + '/' + row.id);source.reload() },'Record deleted.') }}>Delete</Button>}</div>],
    ]} />}</Load>
  </div>
}
export function RecordEditor({ kind,role = 'admin',edit = false }) {
  const { id } = useParams()
  const url = '/' + role + '/' + kind
  const source = useApi(edit ? role === 'employer' ? url : url + '/' + id : null)
  const options = useApi(kind === 'invoices' ? '/admin/options' : null)
  const record = descriptors[kind]
  const findRecord = (value) => role === 'employer' ? value.find((item) => item.id === id) : value
  const render = (data,catalog) => data || !edit ? <RecordForm kind={kind} data={data} record={record} url={url} catalog={catalog} /> : <ErrorBox error="Record unavailable." />
  return <div className="spacing"><PortalTitle title={(edit ? 'Edit ' : 'Add ') + record.singular} action={<Button variant="outline" to={url}><ArrowLeft size={16} />Back</Button>} />
    {kind === 'invoices' ? <Load source={options}>{(catalog) => edit ? <Load source={source}>{(data) => render(data,catalog)}</Load> : render(undefined,catalog)}</Load> :
      edit ? <Load source={source}>{(data) => render(findRecord(data))}</Load> : render()}
  </div>
}
function RecordForm({ kind,data,record,url,catalog }) {
  const action = useAction()
  const navigate = useNavigate()
  const fields = catalog ? [['clientId','Client','select',select(toOptions(catalog.clients))],...record.fields] : record.fields
  return <FormPanel title={record.title} action={action} submit={data ? 'Save changes' : 'Create ' + record.singular} onSubmit={(body) => action.run(async () => {
    const values = { ...parseFields(body,fields),...(kind === 'employees' ? { experience:repeatValues(body,'experience') } : {}) }
    if (data) await api.put(url + '/' + data.id,values)
    else await api.post(url,values)
    navigate(url)
  },data ? 'Record updated.' : 'Record created.')}><FormFields fields={fields} data={data} />{kind === 'employees' && <Repeat name="experience" title="Work experience" fields={experienceFields} initial={data?.experience} />}</FormPanel>
}
export function Clients() {
  const source = useApi('/admin/clients',[])
  const [selected,setSelected] = useState('')
  const current = source.value.find((item) => item.id === selected)
  return <div className="spacing"><PortalTitle title="Clients" action={<Button to="/admin/clients/new"><Plus size={16} />Create client</Button>} /><Load source={source}>{(rows) => <Table rows={rows} columns={[[ 'Contact','name' ],['Company','company'],['Email','email'],['Actions',(row) => <div className="inline"><Button variant="outline" onClick={() => setSelected(row.id)}>Edit profile</Button><Button variant="outline" to={'/admin/users?q=' + encodeURIComponent(row.email || row.name)}>Manage account</Button></div>]]} />}</Load>{current && <ProfileForm key={current.id} profile={current} role="client" path={'/admin/clients/' + selected} onSaved={() => { setSelected('');source.reload() }} />}</div>
}
export function AdminApplications() {
  const source = useApi('/admin/applications',[])
  const [selected,setSelected] = useState('')
  const [status,setStatus] = useState('')
  const [q,setQ] = useState('')
  const reviewed = source.value.find((item) => item.id === selected)
  return <div className="spacing"><PortalTitle title="Applications" action={<Button to="/admin/applications/new"><Plus size={16} />Add application</Button>} /><div className="panel filters"><Field label="Search candidates and jobs"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></Field><Field label="Conversion state"><Option values={['Pending','Approved','Rejected']} value={status} onChange={(e) => setStatus(e.target.value)} /></Field></div>
    <Load source={source}>{(rows) => <Table rows={rows.filter((row) => (!status || status === row.conversionStatus) && (row.name + ' ' + row.jobTitle).toLowerCase().includes(q.toLowerCase()))} columns={[[ 'Candidate','name' ],['Job','jobTitle'],['Status',(row) => <Status>{row.status}</Status>],['Employee conversion',(row) => row.conversionStatus ? <Status>{row.conversionStatus}</Status> : '—'],['Actions',(row) => <Button variant="outline" onClick={() => setSelected(row.id)}>Review</Button>]]} />}</Load>
    {reviewed && <ApplicantPanel key={reviewed.id+reviewed.updatedAt} application={reviewed} role="admin" reload={source.reload} onClose={() => setSelected('')} />}
  </div>
}
export function CreateApplication() {
  const [candidate,setCandidate] = useState('')
  const users = useApi('/admin/users',[])
  const jobs = useApi('/jobs?limit=60', { items:[] })
  const resumes = useApi(candidate ? '/admin/candidates/' + candidate + '/resumes' : null,[])
  const navigate = useNavigate()
  const action = useAction()
  return <div className="spacing"><PortalTitle title="Add application" action={<Button to="/admin/applications" variant="outline"><ArrowLeft size={16} />Back</Button>} /><FormPanel action={action} title="Candidate and opening" submit="Create application" onSubmit={(body) => action.run(async () => {
    await api.post('/admin/applications',{ ...body,userId:candidate });navigate('/admin/applications')
  },'Application created.')}>
    <ErrorBox error={users.error || jobs.error || resumes.error} /><Field label="Job seeker"><Option values={toOptions(users.value.filter((row) => row.role === 'jobseeker' && row.approved && row.verified && !row.blocked))} value={candidate} onChange={(e) => setCandidate(e.target.value)} required /></Field><Field label="Job opening"><Option name="jobId" values={toOptions(jobs.value.items)} required /></Field><Field label="Resume"><Option key={candidate} name="resumeId" required disabled={!candidate || resumes.busy} values={resumes.value.map((record) => ({ value:record.id,label:record.file.name }))} /></Field><Field label="Cover letter"><textarea name="coverLetter" maxLength={5000} /></Field>
  </FormPanel></div>
}
export function RequestInbox() {
  const feed = useApi('/admin/requests',[])
  const [id,setId] = useState('')
  const action = useAction()
  const record = feed.value.find((row) => row.id === id)
  return <div className="spacing"><PortalTitle title="Service requests" /><Load source={feed}>{(rows) => <Table rows={rows} columns={[[ 'Title','title' ],['Type','type'],['Description',(row) => <p>{row.description}</p>],['Status',(row) => <Status>{row.status}</Status>],['Actions',(row) => <Button variant="outline" onClick={() => setId(row.id)}>Respond</Button>]]} />}</Load>
    {record && <FormPanel key={id} action={action} title={record.title} onSubmit={(body) => action.run(async () => { await api.patch('/admin/requests/' + id,body);feed.reload();setId('') },'Request updated.')}><FormFields data={record} fields={[[ 'status','Status','select',select(['Open','In Progress','Resolved']) ],['response','Response','textarea',{ required:false,max:3000 }]]} /></FormPanel>}
  </div>
}
const readOnly = {
  contact:{ title:'Contact inbox', columns:[['Name','name'],['Email','email'],['Organization','organization'],['Topic','topic'],['Message',(row) => <p>{row.message}</p>],['Received',(row) => dateLabel(row.createdAt)]] },
  newsletter:{ title:'Newsletter subscribers', columns:[['Email','email'],['Subscribed',(row) => dateLabel(row.createdAt)]] },
  activity:{ title:'Activity log', columns:[['Actor','actorName'],['Action','action'],['Record','model'],['Reference','targetId'],['Details',(row) => <p>{row.detail}</p>],['Time',(row) => new Date(row.createdAt).toLocaleString()]] },
}
export function AdminInbox({ kind }) {
  const feed = useApi('/admin/' + kind,[])
  const item = readOnly[kind]
  return <div className="spacing"><PortalTitle title={item.title} /><Load source={feed}>{(rows) => <Table rows={rows} columns={item.columns} />}</Load></div>
}
export function SiteSettings() {
  const source = useApi('/admin/settings')
  const action = useAction()
  return <div className="spacing"><PortalTitle title="Site settings" /><Load source={source}>{(settings) => <FormPanel key={settings.updatedAt} title="Company information" action={action} onSubmit={(body) => action.run(async () => { await api.put('/admin/settings',body);source.reload() },'Site settings updated.')}><FormFields data={settings} fields={[[ 'companyName','Company name' ],['contactEmail','Contact email','email'],['linkedin','LinkedIn URL','url',optional],['github','GitHub URL','url',optional]]} /></FormPanel>}</Load></div>
}
