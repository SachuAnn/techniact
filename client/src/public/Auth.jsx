import { useState } from 'react'
import { Link, NavLink, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { api, errorMessage } from '../api.js'
import { roleNames, useAuth } from '../context.jsx'
import { Button, ErrorBox, Field, Option, useAction } from '../ui.jsx'

const localReturn = (next, role) => {
  const safe = /^\/[a-z]+(?:\/[a-z0-9-]+)*$/i.test(next || '')
  return safe && (next.startsWith('/' + role + '/') || (role === 'jobseeker' && next.startsWith('/careers/'))) ? next : '/' + role
}
const choices = Object.entries(roleNames).map(([value,label]) => ({ value,label }))
export function AuthPage({ register = false }) {
  const [params] = useSearchParams()
  const [role,setRole] = useState(Object.hasOwn(roleNames,params.get('role')) ? params.get('role') : 'jobseeker')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [result,setResult] = useState()
  const [problem,setProblem] = useState('')
  const { user,login } = useAuth()
  const navigate = useNavigate()
  const action = useAction()
  const search = params.toString() ? '?' + params.toString() : ''
  if (user) return <Navigate replace to={localReturn(params.get('next'),user.role)} />
  return <div className="auth-shell"><section className="panel auth-card spacing"><div className="inline"><span className="tile-icon"><LockKeyhole size={21} /></span><div><div className="eyebrow">TECHNIACT PORTAL</div><h1>{register ? 'Create your account' : 'Welcome back'}</h1></div></div>
    <nav className="auth-tabs" aria-label="Account access"><NavLink to={'/login' + search}>Sign in</NavLink><NavLink to={'/register' + search}>Register</NavLink></nav>
    <ErrorBox error={problem || action.error} />{result && <div className="panel"><p>{result.message}</p>{result.developmentToken && <Link className="word-link" to={'/auth/verify-email?token=' + result.developmentToken}>Open local verification link</Link>}</div>}
    <form onSubmit={(event) => {
      event.preventDefault(); setProblem('')
      const body = Object.fromEntries(new FormData(event.currentTarget))
      action.run(async () => {
        if (register) { const { data } = await api.post('/auth/register',body); setResult(data); return }
        const account = await login(body)
        navigate(localReturn(params.get('next'),account.role),{ replace:true })
      })
    }}>
      <Field label="Portal"><Option name="role" empty={false} values={register ? choices.filter((choice) => choice.value !== 'admin') : choices} value={register && role === 'admin' ? 'jobseeker' : role} onChange={(e) => setRole(e.target.value)} /></Field>
      {register && <><Field label="Full name"><input name="name" autoComplete="name" maxLength={100} required /></Field><Field label="Phone"><input name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={35} required /></Field></>}
      <Field label="Email"><input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Password" hint={register ? 'Use at least 10 characters.' : undefined}><input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 10 : 1} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Button type="submit" disabled={action.busy}>{action.busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></Button>
    </form>
    {register && ['employer','director'].includes(role) && <p>Director and Employer accounts require administrator approval.</p>}
    <div className="inline spread text-sm"><Link className="word-link" to="/auth/forgot-password">Forgot password?</Link><Link className="word-link" to="/auth/resend-verification">Resend verification</Link></div>
  </section></div>
}
const operationNames = { 'verify-email':'Verify email','forgot-password':'Reset your password','reset-password':'Choose a new password','resend-verification':'Resend verification email' }
export function RecoverAccount() {
  const { operation } = useParams()
  const [params] = useSearchParams()
  const [result,setResult] = useState(null)
  const action = useAction()
  const token = params.get('token')
  const verification = operation === 'verify-email'
  const reset = operation === 'reset-password'
  if (!operationNames[operation]) return <Navigate to="/login" replace />
  return <div className="auth-shell"><section className="auth-card panel spacing"><h1>{operationNames[operation]}</h1><ErrorBox error={action.error} />
    {result ? <><p role="status">{result.message}</p>{result.developmentToken && <Link className="word-link" to={'/auth/' + (operation === 'forgot-password' ? 'reset-password' : 'verify-email') + '?token=' + result.developmentToken} onClick={() => setResult(null)}>Open local account link</Link>}</> :
    <form onSubmit={(event) => { event.preventDefault(); const body = Object.fromEntries(new FormData(event.currentTarget)); action.run(async () => { const { data } = await api.post('/auth/' + operation,{ ...body,...(token ? { token } : {}) });setResult(data) }) }}>
      {!token && (verification || reset) && <Field label="Token from email"><input name="token" required /></Field>}
      {!verification && !reset && <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>}
      {reset && <Field label="New password"><input name="password" type="password" minLength={10} maxLength={72} required autoComplete="new-password" /></Field>}
      <Button type="submit" disabled={action.busy}>{verification ? 'Verify email' : reset ? 'Update password' : 'Send email'}</Button>
    </form>}
    <Link className="word-link" to="/login">Return to sign in</Link></section></div>
}
