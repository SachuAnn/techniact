import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Providers } from './context.jsx'
import { Skeleton } from './ui.jsx'
import { PublicLayout } from './public/Layout.jsx'
import Home from './public/Home.jsx'

const load = (loader,name) => lazy(() => loader().then((module) => ({ default:module[name] })))
const directory = () => import('./public/Directory.jsx')
const careers = () => import('./public/Careers.jsx')
const marketing = () => import('./public/Marketing.jsx')
const auth = () => import('./public/Auth.jsx')
const Directory = load(directory,'Directory')
const EmployeeDetail = load(directory,'EmployeeDetail')
const Careers = load(careers,'Careers')
const JobDetail = load(careers,'JobDetail')
const Marketing = load(marketing,'Marketing')
const About = load(marketing,'About')
const Contact = load(marketing,'Contact')
const SearchResults = load(marketing,'SearchResults')
const NotFound = load(marketing,'NotFound')
const AuthPage = load(auth,'AuthPage')
const RecoverAccount = load(auth,'RecoverAccount')
const PortalRoutes = lazy(() => import('./portal/routes.jsx'))
const roles = ['admin','director','employer','client','jobseeker']

function NavigationEffects() {
  const { pathname,hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const anchor = document.getElementById(hash.slice(1))
      if (anchor) anchor.scrollIntoView()
    } else window.scrollTo({ top:0,behavior:'instant' })
    const first = pathname.split('/')[1]
    const labels = { about:'About Us',employees:'Employee Profiles',jobseeker:'Job Seeker Portal',login:'Sign in',register:'Register' }
    document.title = first ? (labels[first] || first[0].toUpperCase() + first.slice(1)) + ' | Techniact' : 'Techniact | Engineering what’s next'
    let meta = document.querySelector('meta[name=robots]')
    if (!meta) { meta = document.createElement('meta');meta.name = 'robots';document.head.append(meta) }
    meta.content = roles.includes(first) || ['auth','login','register','search'].includes(first) ? 'noindex, nofollow' : 'index, follow'
  },[pathname,hash])
  return null
}
export function AppRoutes() {
  return <Providers><NavigationEffects /><Suspense fallback={<div className="section wrap"><Skeleton /></div>}><Routes>
    <Route element={<PublicLayout />}>
      <Route index element={<Home />} />
      {['services','industries','insights'].map((kind) => <Route key={kind} path={kind}><Route index element={<Marketing kind={kind} />} /><Route path=":slug" element={<Marketing kind={kind} />} /></Route>)}
      <Route path="about" element={<About />} /><Route path="contact" element={<Contact />} /><Route path="search" element={<SearchResults />} />
      <Route path="employees" element={<Directory />} /><Route path="employees/:id" element={<EmployeeDetail />} />
      <Route path="careers" element={<Careers />} /><Route path="careers/:id" element={<JobDetail />} />
      <Route path="login" element={<AuthPage key="login" />} /><Route path="register" element={<AuthPage key="register" register />} /><Route path="auth/:operation" element={<RecoverAccount />} />
      <Route path="*" element={<NotFound />} />
    </Route>
    {roles.map((role) => <Route key={role} path={role + '/*'} element={<PortalRoutes role={role} />} />)}
  </Routes></Suspense></Providers>
}
