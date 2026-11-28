import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, ChevronDown, Github, Globe2, Layers3, Linkedin, Menu, Search, UsersRound, X } from 'lucide-react'
import { services, industries } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { useAuth } from '../context.jsx'
import { Button, Logo, icons, useAction } from '../ui.jsx'

function Header({ serviceItems }) {
  const { user } = useAuth()
  const [menu, setMenu] = useState(false)
  const [mega, setMega] = useState('')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const dialog = useRef(null)
  const header = useRef(null)
  const nav = [['Services','/services',serviceItems],['Industries','/industries',industries],['Insights','/insights'],['Careers','/careers'],['About Us','/about'],['Contact','/contact']]
  useEffect(() => { setMenu(false); setMega('') }, [pathname])
  useEffect(() => {
    function close(event) {
      if (event.key === 'Escape' || (event.type === 'pointerdown' && !header.current?.contains(event.target))) setMega('')
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close) }
  }, [])
  return <header className="site-header" ref={header}><div className="wrap header-inner">
    <Logo />
    <button className="icon-button mobile-menu" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
    <nav aria-label="Main navigation" className={'main-nav' + (menu ? ' mobile-open' : '')}>
      {nav.map(([label, path, children]) => children ? <div className="nav-group" key={path}>
        <button className={pathname.startsWith(path) ? 'active' : ''} aria-expanded={mega === label} aria-controls={'mega-' + label} onClick={() => setMega(mega === label ? '' : label)}>{label}<ChevronDown size={13} /></button>
        {mega === label && <div className="mega" id={'mega-' + label}><Link className="mega-overview" to={path} onClick={() => setMega('')}>Explore {label.toLowerCase()}<ArrowRight size={16} /></Link><div>{children.map((item) => { const Icon = icons[item.icon] || Layers3; return <Link key={item.slug} to={path + '/' + item.slug} onClick={() => setMega('')}><Icon size={18} />{item.name}</Link> })}</div></div>}
      </div> : <NavLink key={path} to={path}>{label}</NavLink>)}
      <div className="mobile-actions"><Button to="/employees" variant="outline"><UsersRound size={16} />Employee Profiles</Button><Button to={user ? '/' + user.role : '/login'}>{user ? 'Dashboard' : 'Login / Register'}</Button></div>
    </nav>
    <div className="header-actions"><button className="icon-button search-trigger" aria-label="Search the site" onClick={() => dialog.current.showModal()}><Search size={19} /></button><Button to="/employees" variant="outline"><UsersRound size={16} />Employee Profiles</Button><Link className="login-link" to={user ? '/' + user.role : '/login'}>{user ? 'Dashboard' : 'Login / Register'}</Link><Button to="/contact">Contact Us <ArrowRight size={15} /></Button></div>
    <dialog ref={dialog} className="search-dialog"><form onSubmit={(event) => { event.preventDefault(); const q = new FormData(event.currentTarget).get('q'); dialog.current.close(); navigate('/search?q=' + encodeURIComponent(q)) }}><div className="dialog-title"><h2>Search Techniact</h2><button type="button" className="icon-button" aria-label="Close search" onClick={() => dialog.current.close()}><X size={20} /></button></div><div className="input-with"><Search size={19} /><input name="q" aria-label="Search terms" required placeholder="Services, people or careers" /></div><Button type="submit">Search <ArrowRight size={16} /></Button></form></dialog>
  </div></header>
}
function Footer({ settings }) {
  const action = useAction()
  const brand = settings?.companyName || 'Techniact'
  const { linkedin,github } = settings || {}
  return <footer className="site-footer"><div className="wrap">
    <div className="footer-grid">
      <div><Logo light /><p>Technology consulting and engineering.</p>{(linkedin || github) && <div className="socials">{linkedin && <a href={linkedin} aria-label="LinkedIn"><Linkedin size={17} /></a>}{github && <a href={github} aria-label="GitHub"><Github size={17} /></a>}</div>}</div>
      <div><h2>Explore</h2><Link to="/services">Services</Link><Link to="/industries">Industries</Link><Link to="/insights">Insights</Link></div>
      <div><h2>Company</h2><Link to="/about">About Us</Link><Link to="/careers">Careers</Link><Link to="/employees">Employee Profiles</Link><Link to="/contact">Contact</Link></div>
      <div><h2>Get new insights by email</h2><p>Perspectives from our consulting and engineering teams.</p><form className="newsletter" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const email = new FormData(form).get('email'); action.run(async () => { await api.post('/newsletter', { email }); form.reset() }, 'You’re subscribed.') }}><input name="email" type="email" required placeholder="Work email address" aria-label="Newsletter email" /><button disabled={action.busy} aria-label="Subscribe"><ArrowRight size={18} /></button></form></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} {brand}. All rights reserved.</span><span><Globe2 size={16} /> Global <button className="top-button" onClick={() => window.scrollTo({ top:0, behavior:'smooth' })}>Back to top <ArrowUp size={15} /></button></span></div>
  </div></footer>
}
export function PublicLayout() {
  const content = useApi('/content')
  return <><a className="skip" href="#main">Skip to content</a><Header serviceItems={content.value?.services ?? services} /><main id="main" tabIndex={-1}><Outlet context={content} /></main><Footer settings={content.value?.settings} /></>
}
