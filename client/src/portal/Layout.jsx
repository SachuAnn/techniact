import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { Bell, BriefcaseBusiness, Building2, CircleUser, ClipboardList, FileText, FolderKanban, Gauge, LogOut, Menu, Search, Settings2, Shield, UsersRound, X } from 'lucide-react'
import { api, useApi } from '../api.js'
import { roleNames, useAuth } from '../context.jsx'
import { Avatar, Button, dateLabel, Empty, ErrorBox, Field, Logo, Skeleton, useAction } from '../ui.jsx'

const links = {
  admin:[['users','Users',UsersRound],['jobs','Jobs',BriefcaseBusiness],['applications','Applications',ClipboardList],['employees','Employees',UsersRound],['clients','Clients',Building2],['projects','Projects',FolderKanban],['services','Services',Building2],['posts','Blog posts',FileText],['testimonials','Testimonials',FileText],['invoices','Invoices',FileText],['requests','Requests',ClipboardList],['contact','Contact inbox',ClipboardList],['newsletter','Newsletter',FileText],['activity','Activity log',Shield],['site-settings','Site settings',Settings2]],
  director:[['projects','Projects',FolderKanban],['reports','Reports',ClipboardList],['profile','Profile',CircleUser]],
  employer:[['jobs','Recruitment',BriefcaseBusiness],['projects','Assigned Projects',FolderKanban],['employees','Employees',UsersRound],['profile','Company Profile',Building2]],
  client:[['projects','Projects',FolderKanban],['requests','Requests',ClipboardList],['invoices','Invoices',FileText],['profile','Company Profile',Building2]],
  jobseeker:[['search','Search Jobs',Search],['applications','My Applications',ClipboardList],['saved','Saved Jobs & Searches',BriefcaseBusiness],['profile','Profile & Resumes',CircleUser]],
}
export function Protected({ role }) {
  const { user,checking } = useAuth()
  const location = useLocation()
  if (checking) return <div className="section wrap"><Skeleton /></div>
  if (!user) return <Navigate replace to={'/login?role=' + role + '&next=' + encodeURIComponent(location.pathname)} />
  if (user.role !== role) return <Navigate replace to={'/' + user.role} />
  return <PortalLayout role={role} />
}
export function PortalLayout({ role }) {
  const { user,logout } = useAuth()
  const [open,setOpen] = useState(false)
  const menuToggle = useRef(null)
  const closeToggle = useRef(null)
  const action = useAction()
  const notifications = useApi('/notifications',[])
  const reloadNotifications = notifications.reload
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reloadNotifications() },45_000)
    return () => clearInterval(timer)
  },[reloadNotifications])
  useEffect(() => {
    if (!open) return
    closeToggle.current?.focus()
    function onEscape(event) {
      if (event.key === 'Escape') { setOpen(false);menuToggle.current?.focus() }
    }
    document.addEventListener('keydown',onEscape)
    return () => document.removeEventListener('keydown',onEscape)
  },[open])
  const count = notifications.value.filter((note) => !note.read).length
  const menu = [['','Dashboard',Gauge],...links[role],['notifications','Notifications',Bell],['settings','Account Settings',Settings2]]
  return <div className="portal"><a className="skip" href="#portal-main">Skip to content</a>
    {open && <button type="button" className="portal-overlay" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={'portal-nav' + (open ? ' open' : '')}><div className="portal-brand"><Logo light /><button ref={closeToggle} className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => { setOpen(false);menuToggle.current?.focus() }}><X size={19} /></button></div>
      <div className="portal-label">{roleNames[role]} portal</div><nav aria-label="Portal navigation">{menu.map(([path,label,Icon]) => <NavLink end={!path} to={'/' + role + (path ? '/' + path : '')} key={path} onClick={() => setOpen(false)}><Icon size={17} />{label}</NavLink>)}</nav>
      <Link to="/" className="portal-site-link">View public website</Link>
    </aside>
    <div className="portal-body"><header className="portal-top"><div className="inline"><button ref={menuToggle} className="icon-button portal-menu" aria-label="Open portal navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={22} /></button><strong>{roleNames[role]} portal</strong></div>
      <div className="inline"><Link className="icon-button notification-icon" to={'/' + role + '/notifications'} aria-label={'Notifications, ' + count + ' unread'}><Bell size={19} />{count > 0 && <i />}</Link><div className="portal-account"><Avatar name={user.name} /><span>{user.name}</span></div><button className="icon-button" aria-label="Sign out" disabled={action.busy} onClick={() => action.run(async () => { await logout();window.location.replace('/') })}><LogOut size={19} /></button></div>
    </header><main id="portal-main" className="portal-main" tabIndex={-1}><Outlet context={{ notifications }} /></main></div>
  </div>
}
export function PortalTitle({ eyebrow, title, children, action }) {
  return <div className="portal-title"><div>{eyebrow && <div className="eyebrow"><i />{eyebrow}</div>}<h1>{title}</h1>{children && <p>{children}</p>}</div>{action}</div>
}
export function Load({ source, children, emptyTitle }) {
  if (source.busy) return <Skeleton />
  if (source.error) return <div className="spacing"><ErrorBox error={source.error} /><Button variant="outline" className="justify-self-start" onClick={source.reload}>Try again</Button></div>
  if (source.value == null || (Array.isArray(source.value) && !source.value.length)) return <Empty title={emptyTitle} />
  return children(source.value)
}
export function Table({ columns, rows, empty = 'No records yet' }) {
  if (!rows.length) return <Empty title={empty} />
  return <div className="table-frame" tabIndex={0} role="region" aria-label="Records table"><table><thead><tr>{columns.map(([label]) => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id || row.name}>{columns.map(([label,render]) => <td key={label}>{typeof render === 'function' ? render(row) : row[render] ?? '—'}</td>)}</tr>)}</tbody></table></div>
}
export function Notifications() {
  const { user } = useAuth()
  const { notifications:feed } = useOutletContext()
  const work = useAction()
  return <div className="spacing"><PortalTitle title="Notifications" action={<Button variant="outline" onClick={() => work.run(async () => { await api.patch('/notifications/read-all');feed.reload() },'Notifications marked as read.')} disabled={work.busy || !feed.value.some((item) => !item.read)}>Mark all as read</Button>} />
    <Load source={feed} emptyTitle="You’re all caught up">{(rows) => rows.map((note) => <article className="panel spacing" key={note.id}><div className="inline spread"><h3>{note.title}</h3><span className="text-xs text-slate-600">{dateLabel(note.createdAt)}{note.read ? '' : ' · Unread'}</span></div><p>{note.message}</p><div className="inline">{note.link && (!/^\/(admin|director|employer|jobseeker|client)\b/.test(note.link) || note.link.startsWith('/' + user.role + '/')) && <Button to={note.link} variant="outline" onClick={() => { if (!note.read) work.run(async () => { await api.patch('/notifications/' + note.id);feed.reload() }) }}>Open item</Button>}{!note.read && <Button variant="outline" onClick={() => work.run(async () => { await api.patch('/notifications/' + note.id);feed.reload() })}>Mark read</Button>}</div></article>)}</Load>
  </div>
}
export function Settings() {
  const { user,logout,savePreferences } = useAuth()
  const action = useAction()
  return <div className="spacing"><PortalTitle title="Account Settings" /><div className="content-grid"><form className="panel spacing" onSubmit={(e) => { e.preventDefault();const form = e.currentTarget;const body = Object.fromEntries(new FormData(form));action.run(async () => { await api.patch('/auth/password',body);form.reset() },'Password updated.') }}>
    <h2>Change password</h2><Field label="Current password"><input type="password" name="currentPassword" required autoComplete="current-password" /></Field><Field label="New password"><input name="password" type="password" minLength={10} maxLength={72} required autoComplete="new-password" /></Field><Button type="submit" disabled={action.busy}>Change password</Button></form>
    <form className="panel spacing" onSubmit={(e) => { e.preventDefault();const enabled = new FormData(e.currentTarget).has('emailNotifications');action.run(() => savePreferences(enabled),'Preferences saved.') }}><h2>Notifications</h2><label className="inline"><input type="checkbox" name="emailNotifications" defaultChecked={user.emailNotifications !== false} />Email me about my activity</label><Button type="submit" disabled={action.busy}>Save preferences</Button></form></div>
    {user.role === 'jobseeker' && <form className="panel spacing" onSubmit={(e) => { e.preventDefault();const body = Object.fromEntries(new FormData(e.currentTarget));action.run(async () => { await api.delete('/auth/account',{ data:body });window.location.replace('/') }) }}><h2>Delete account</h2><p>Your candidate profile, saved searches, resumes, and applications will be removed.</p><div className="form-grid"><Field label="Current password"><input type="password" required name="password" autoComplete="current-password" /></Field><Field label="Type DELETE to confirm"><input name="confirmation" required pattern="DELETE" /></Field></div><Button type="submit" variant="danger" disabled={action.busy} className="justify-self-start">Delete my account</Button></form>}<ErrorBox error={action.error} />
  </div>
}
