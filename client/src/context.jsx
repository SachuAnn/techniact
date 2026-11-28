import { createContext, useContext, useEffect, useState } from 'react'
import { api, onSessionChange, refresh, session, updateSessionUser } from './api.js'

const Auth = createContext(null)
const Toast = createContext(null)
export const useAuth = () => useContext(Auth)
export const useToast = () => useContext(Toast)
export const roleNames = { admin:'Admin', director:'Director', employer:'Employer', client:'Client', jobseeker:'Job Seeker' }

export function Providers({ children }) {
  const [state, setState] = useState()
  const [notices, setNotices] = useState([])
  useEffect(() => { const off = onSessionChange(setState); refresh(); return off }, [])
  const auth = {
    user: state?.user,
    checking: state === undefined,
    async login(values) { const { data } = await api.post('/auth/login', values); session(data); return data.user },
    async logout() { await api.post('/auth/logout', {}, { skipRefresh: true }); session(null) },
    async savePreferences(emailNotifications) {
      const { data } = await api.patch('/auth/settings',{ emailNotifications })
      updateSessionUser(data.user)
    },
  }
  function toast(message, type = 'success') {
    const id = Date.now() + Math.random()
    setNotices((previous) => [...previous.slice(-2), { id, message, type }])
    setTimeout(() => setNotices((previous) => previous.filter((note) => note.id !== id)), 5000)
  }
  return <Auth.Provider value={auth}><Toast.Provider value={toast}>
    {children}
    <div className="toasts" aria-live="polite">{notices.map((note) => <div className={'toast ' + note.type} key={note.id}>{note.message}<button aria-label="Dismiss notification" onClick={() => setNotices((previous) => previous.filter((item) => item.id !== note.id))}>×</button></div>)}</div>
  </Toast.Provider></Auth.Provider>
}
