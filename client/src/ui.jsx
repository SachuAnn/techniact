import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, BrainCircuit, Building2, ChevronLeft, ChevronRight, Cloud, Code2, Compass, Factory, HeartPulse, Landmark, Layers3, Radio, ShieldCheck, ShoppingBag, TriangleAlert } from 'lucide-react'
import { errorMessage } from './api.js'
import { useToast } from './context.jsx'

export const icons = { code:Code2, cloud:Cloud, brain:BrainCircuit, shield:ShieldCheck, layers:Layers3, compass:Compass, bank:Landmark, health:HeartPulse, retail:ShoppingBag, factory:Factory, radio:Radio, building:Building2 }
export function Logo({ light = false }) {
  return <Link to="/" className={'logo' + (light ? ' logo-light' : '')} aria-label="Techniact home"><img src="/favicon.svg?v=techniact" width="37" height="37" alt="" /><span>Techniact</span></Link>
}
export function Button({ to, variant = 'primary', children, className = '', ...props }) {
  const style = 'button button-' + variant + ' ' + className
  return to ? <Link to={to} className={style} {...props}>{children}</Link> : <button className={style} type="button" {...props}>{children}</button>
}
export function SectionTitle({ eyebrow, title, description, action }) {
  return <div className="section-heading"><div>{eyebrow && <div className="eyebrow"><i />{eyebrow}</div>}<h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>
}
export function PageHero({ eyebrow, title, children }) {
  return <section className="page-hero"><div className="wrap"><div className="eyebrow"><i />{eyebrow}</div><h1>{title}</h1>{children}</div></section>
}
export function Tile({ item, to }) {
  const Icon = icons[item.icon] || Layers3
  return <Link to={to} className="tile"><div className="tile-top"><span className="tile-icon"><Icon size={23} strokeWidth={1.8} /></span><ArrowUpRight size={18} className="tile-arrow" /></div><h3>{item.name || item.title}</h3><p>{item.description}</p></Link>
}
export function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Option({ values, empty = 'Any', ...props }) {
  return <select {...props}>{empty !== false && <option value="">{empty}</option>}{values.map((value) => <option key={value.value ?? value} value={value.value ?? value}>{value.label ?? value}</option>)}</select>
}
export function Empty({ title = 'Nothing to show yet', children }) { return <div className="empty"><h3>{title}</h3>{children}</div> }
export function ErrorBox({ error }) { return error && <p className="error-box" role="alert"><TriangleAlert size={17} />{error}</p> }
export function Skeleton({ count = 3 }) { return <div className="skeleton-grid" aria-busy="true" aria-label="Loading">{Array.from({ length:count }, (_, i) => <div className="skeleton" key={i} />)}</div> }
export function Status({ children }) { return <span className={'status status-' + String(children || '').toLowerCase().replaceAll(' ', '-')}>{children}</span> }
export function Pager({ info, onPage }) {
  if (!info || info.pages < 2) return null
  return <nav className="pagination" aria-label="Results pages"><Button variant="outline" disabled={info.page <= 1} onClick={() => onPage(info.page - 1)}><ChevronLeft size={16} /> Previous</Button><span>Page {info.page} of {info.pages}</span><Button variant="outline" disabled={info.page >= info.pages} onClick={() => onPage(info.page + 1)}>Next <ChevronRight size={16} /></Button></nav>
}
export function Avatar({ name, photo, large = false }) {
  const initials = (name || '?').split(' ').slice(0, 2).map((part) => part[0]).join('')
  const [failed, setFailed] = useState(false)
  return <span className={'avatar' + (large ? ' avatar-large' : '')} style={{ '--avatar-hue': (name || '').split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) % 100 + 175 }}>{photo && !failed ? <img src={photo} loading="lazy" onError={() => setFailed(true)} alt={name} /> : initials}</span>
}
export const dateLabel = (date) => date ? new Date(date.length === 10 ? date + 'T12:00:00' : date).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' }) : '—'
export const money = (value, currency = 'USD') => value === '' || value == null ? '—' : new Intl.NumberFormat('en', { style:'currency', currency, maximumFractionDigits:0 }).format(value)
export const split = (value) => value.split(',').map((word) => word.trim()).filter(Boolean)
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()
  async function run(task, message) {
    if (busy) return
    setBusy(true); setError('')
    try {
      const result = await task()
      if (message) toast(message)
      return result
    } catch (failure) {
      const detail = errorMessage(failure)
      setError(detail); toast(detail, 'error')
    } finally { setBusy(false) }
  }
  return { busy, error, run }
}
export function TextLink({ to, children }) { return <Link className="text-link" to={to}>{children}<ArrowRight size={16} /></Link> }
