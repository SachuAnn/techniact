import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Notifications, Protected, Settings } from './Layout.jsx'
import './portal.css'

const load = (loader,name) => lazy(() => loader().then((module) => ({ default:module[name] })))
const dashboard = () => import('./Dashboard.jsx')
const seeker = () => import('./Seeker.jsx')
const projects = () => import('./Projects.jsx')
const hiring = () => import('./Hiring.jsx')
const admins = () => import('./Admin.jsx')
const clients = () => import('./Client.jsx')
const Dashboard = load(dashboard,'Dashboard')
const Reports = load(dashboard,'Reports')
const Profile = load(seeker,'Profile')
const SearchPortal = load(seeker,'SearchPortal')
const Applications = load(seeker,'Applications')
const Saved = load(seeker,'Saved')
const Apply = load(seeker,'Apply')
const Projects = load(projects,'Projects')
const ProjectDetail = load(projects,'ProjectDetail')
const ProjectEditor = load(projects,'ProjectEditor')
const HiringRequest = load(projects,'HiringRequest')
const Jobs = load(hiring,'Jobs')
const JobWorkspace = load(hiring,'JobWorkspace')
const JobEditor = load(hiring,'JobEditor')
const Records = load(admins,'Records')
const RecordEditor = load(admins,'RecordEditor')
const Users = load(admins,'Users')
const CreateUser = load(admins,'CreateUser')
const Clients = load(admins,'Clients')
const AdminApplications = load(admins,'AdminApplications')
const CreateApplication = load(admins,'CreateApplication')
const RequestInbox = load(admins,'RequestInbox')
const AdminInbox = load(admins,'AdminInbox')
const SiteSettings = load(admins,'SiteSettings')
const Invoices = load(clients,'Invoices')
const Requests = load(clients,'Requests')
const NotFound = load(() => import('../public/Marketing.jsx'),'NotFound')

export default function PortalRoutes({ role }) {
  return <Routes><Route element={<Protected role={role} />}>
    <Route index element={<Dashboard role={role} />} />
    <Route path="settings" element={<Settings />} /><Route path="notifications" element={<Notifications />} />
    {role !== 'admin' && <Route path="profile" element={<Profile role={role} />} />}
    {role !== 'jobseeker' && <><Route path="projects" element={<Projects role={role} />} /><Route path="projects/:id" element={<ProjectDetail role={role} />} /></>}
    {['admin','director'].includes(role) && <><Route path="projects/new" element={<ProjectEditor role={role} />} /><Route path="projects/:id/edit" element={<ProjectEditor role={role} edit />} /></>}
    {['admin','employer'].includes(role) && <><Route path="jobs" element={<Jobs role={role} />} /><Route path="jobs/new" element={<JobEditor role={role} />} /><Route path="jobs/:id" element={<JobWorkspace role={role} />} /><Route path="jobs/:id/edit" element={<JobEditor role={role} edit />} /></>}
    {(role === 'admin' ? ['employees','services','posts','testimonials','invoices'] : role === 'employer' ? ['employees'] : []).map((kind) => <Route key={kind} path={kind}>
      <Route index element={<Records kind={kind} role={role} />} /><Route path="new" element={<RecordEditor kind={kind} role={role} />} /><Route path=":id/edit" element={<RecordEditor kind={kind} role={role} edit />} /></Route>)}
    {role === 'director' && <><Route path="reports" element={<Reports />} /><Route path="hiring-request" element={<HiringRequest />} /></>}
    {role === 'client' && <><Route path="invoices" element={<Invoices />} /><Route path="requests" element={<Requests />} /></>}
    {role === 'jobseeker' && <><Route path="search" element={<SearchPortal />} /><Route path="applications" element={<Applications />} /><Route path="saved" element={<Saved />} /><Route path="apply/:id" element={<Apply />} /></>}
    {role === 'admin' && <><Route path="users" element={<Users />} /><Route path="users/new" element={<CreateUser />} /><Route path="clients" element={<Clients />} /><Route path="clients/new" element={<CreateUser clientOnly />} />
      <Route path="applications" element={<AdminApplications />} /><Route path="applications/new" element={<CreateApplication />} /><Route path="requests" element={<RequestInbox />} /><Route path="site-settings" element={<SiteSettings />} />
      {['activity','contact','newsletter'].map((kind) => <Route key={kind} path={kind} element={<AdminInbox kind={kind} />} />)}</>}
    <Route path="*" element={<NotFound />} />
  </Route></Routes>
}
