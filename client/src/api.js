import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'

export const api = axios.create({ baseURL: (import.meta.env.VITE_API_ORIGIN || '').replace(/\/$/, '') + '/api', withCredentials: true })
let current
let pending
const listeners = new Set()
export function onSessionChange(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function session(value) { current = value; for (const fn of listeners) fn(value) }
export function updateSessionUser(user) { if (current) session({ ...current,user }) }
export function refresh() {
  const request = () => api.post('/auth/refresh', {}, { skipRefresh: true })
  pending ||= (navigator.locks ? navigator.locks.request('techniact-refresh', request) : request())
    .then(({ data }) => { const authenticated = data?.user ? data : null;session(authenticated);return authenticated })
    .catch(() => { session(null); return null })
    .finally(() => { pending = undefined })
  return pending
}
api.interceptors.request.use((request) => {
  if (current?.accessToken) request.headers.Authorization = 'Bearer ' + current.accessToken
  return request
})
api.interceptors.response.use((response) => response, async (error) => {
  const request = error.config
  if (error.response?.status === 401 && current && request && !request.retried && !request.skipRefresh && !request.url.startsWith('/auth/login')) {
    request.retried = true
    if (await refresh()) return api.request(request)
  }
  throw error
})
export const errorMessage = (error) => error.response?.data?.message || error.message || 'Could not connect. Try again.'
export function useApi(path, initial = null) {
  const [value, setValue] = useState(initial)
  const [resolvedPath, setResolvedPath] = useState(null)
  const [busy, setBusy] = useState(Boolean(path))
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((n) => n + 1),[])
  useEffect(() => {
    if (!path) { setBusy(false); setError(''); return }
    const controller = new AbortController()
    setBusy(true); setError('')
    api.get(path, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setValue(data)
    }).catch((failure) => {
      if (!controller.signal.aborted) { setError(errorMessage(failure)); setValue(initial) }
    }).finally(() => {
      if (!controller.signal.aborted) { setResolvedPath(path); setBusy(false) }
    })
    return () => controller.abort()
  }, [path, revision])
  const currentPath = path && resolvedPath === path
  return { value:currentPath ? value : initial, busy:Boolean(path) && (busy || !currentPath), error:currentPath ? error : '', reload }
}
export async function download(file) {
  const { data } = await api.get('/files/' + file.id, { responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
