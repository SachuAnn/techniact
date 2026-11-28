import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, ChartNoAxesCombined } from 'lucide-react'
import { useApi } from '../api.js'
import { useAuth } from '../context.jsx'
import { Button, dateLabel, Skeleton, Status } from '../ui.jsx'
import { JobCard } from '../public/Careers.jsx'
import { Load, PortalTitle, Table } from './Layout.jsx'
import { employerLabel } from './Forms.jsx'
const Charts = lazy(() => import('./charts.jsx'))
const listCounts = (data) => Object.entries(data).map(([label,value]) => ({ label,value }))

export function Dashboard({ role }) {
  const { user } = useAuth()
  const source = useApi('/' + role + '/dashboard')
  const title = role === 'admin' ? 'Platform overview' : 'Welcome, ' + user.name.split(' ')[0]
  const heading = { admin:'Monitor platform activity, approvals and delivery.',director:'Track the work you’ve assigned and review employer responses.',employer:'Manage recruitment and project delivery in one place.',client:'Follow project progress, invoices and service requests.',jobseeker:'Track applications and find roles that fit your experience.' }
  const actions = {
    admin:<div className="inline"><Button to="/admin/projects/new">Create project</Button><Button to="/admin/jobs/new" variant="outline">Post a job</Button></div>,
    director:<Button to="/director/projects/new">Create project <ArrowRight size={16} /></Button>,
    employer:<Button to="/employer/jobs/new">Post a job <ArrowRight size={16} /></Button>,
    jobseeker:<Button to="/jobseeker/search">Search jobs <ArrowRight size={16} /></Button>,
  }
  return <div className="spacing"><PortalTitle eyebrow="DASHBOARD" title={title} action={actions[role]}>{heading[role]}</PortalTitle>
    <Load source={source}>{(data) => <><div className="kpi-grid">{Object.entries(data.counts).map(([label,value]) => <div className="panel kpi" key={label}><span>{label}</span><strong>{value}</strong><ChartNoAxesCombined size={19} /></div>)}</div>
    {role === 'jobseeker' && <><div className="content-grid"><article className="panel spacing"><h2>Profile completion</h2><progress className="progress" value={data.completion} max={100} aria-label="Profile completion" /><p>{data.completion}% complete · {data.saved} saved jobs</p><Button to="/jobseeker/profile" variant="outline" className="justify-self-start">Update your profile <ArrowRight size={16} /></Button></article><article className="panel spacing"><h2>Recent notifications</h2>{data.notifications.length ? data.notifications.map((note) => <Link key={note.id} className="text-link" to="/jobseeker/notifications">{note.title}<ArrowUpRight size={15} /></Link>) : <p>No new updates.</p>}</article></div><h2>Recommended jobs</h2><div className="tiles">{data.recommended.map((job) => <JobCard job={job} key={job.id} />)}</div></>}
    {role === 'admin' && <>
      <section className="spacing"><div className="inline spread"><h2>Recent projects</h2><Button to="/admin/projects" variant="outline">View projects <ArrowRight size={16} /></Button></div><ProjectTable role={role} rows={data.flow.projects.slice(0,6)} /></section>
      <Suspense fallback={<Skeleton />}><Charts datasets={[['Users by role',data.roleCounts],['Applications by month',data.monthly],['Director to employer flow',listCounts(data.flow.counts)],['Hiring pipeline',data.pipeline]]} /></Suspense>
    </>}
    {role === 'director' && <><Suspense fallback={<Skeleton />}><Charts datasets={[['Delivery overview',listCounts(data.counts)]]} /></Suspense><h2>Recent projects</h2><ProjectTable role={role} rows={data.projects.slice(0,6)} /></>}
    {role === 'employer' && <><h2>Recent jobs</h2><Table rows={data.jobs} columns={[[ 'Job', (job) => <Link className="word-link" to={'/employer/jobs/' + job.id}>{job.title}</Link> ],['Department','department'],['Approval',(job) => <Status>{job.approval}</Status>],['Deadline',(job) => dateLabel(job.deadline)]]} /><h2>Assigned projects</h2><ProjectTable role={role} rows={data.projects} /></>}
    {role === 'client' && <><h2>Project progress</h2><ProjectTable role={role} rows={data.projects} /></>}
    </>}</Load>
  </div>
}
export function ProjectTable({ role, rows }) {
  const showEmployers = role === 'admin' || role === 'director'
  return <Table rows={rows} empty="No projects yet" columns={[
    ['Project',(item) => <Link className="word-link" to={'/' + role + '/projects/' + item.id}>{item.title || item.project?.title || item.id}</Link>],
    ...(showEmployers ? [['Assigned employers',(row) => row.employers?.length ? <ul className="grid gap-2">{row.employers.map((employer) => <li key={employer.id}><div className="inline"><span>{employerLabel(employer)}</span><Status>{employer.status}</Status></div>{employer.employees?.length > 0 && <p className="text-sm">{employer.employees.map(({ name }) => name).join(', ')}</p>}</li>)}</ul> : 'Unassigned']] : []),
    ['Status',(row) => <Status>{row.status}</Status>],['Priority','priority'],['Deadline',(row) => dateLabel(row.deadline)],
    ...(role === 'client' ? [['Progress',(row) => <div className="inline"><progress className="progress small" value={row.progress} max={100} aria-label={row.title + ' progress'} />{row.progress}%</div>]] : []),
  ]} />
}
export function Reports() {
  const source = useApi('/director/dashboard')
  return <div className="spacing"><PortalTitle title="Delivery & hiring reports" /><Load source={source}>{(data) => <><h2>Employer performance</h2><Table rows={data.performance} columns={[[ 'Employer','name' ],['Assignments','assignments'],['Acceptance rate',(row) => row.acceptance + '%'],['On-time delivery',(row) => row.onTime == null ? '—' : row.onTime + '%']]} /><h2>Hiring statistics</h2><div className="kpi-grid">{Object.entries(data.hiring).map(([label,value]) => <div className="panel kpi" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><Button to="/director/hiring-request" className="justify-self-start">Request a job opening</Button></>}</Load></div>
}
