import { useId, useRef, useState } from 'react'
import { Download, Eye, Plus, X } from 'lucide-react'
import { api, download } from '../api.js'
import { Button, ErrorBox, Field, Option, split, useAction } from '../ui.jsx'

export const values = (event) => Object.fromEntries(new FormData(event.currentTarget))
export const lines = (str) => str.split('\n').map((line) => line.trim()).filter(Boolean)
export const formNumber = (str) => str === '' ? undefined : Number(str)
export const toOptions = (items) => (items || []).map(({ id,name,title }) => ({ value:id,label:name || title }))
export const employerLabel = ({ name,company }) => [...new Set([name,company].filter(Boolean))].join(' · ')
export const employerOptions = (items) => items.map((employer) => ({ value:employer.id,label:[employerLabel(employer),employer.email].filter(Boolean).join(' · ') }))
export function FormFields({ fields, data = {} }) {
  return <div className="form-grid">{fields.map(([key,label,type,options]) => {
    const required = options?.required !== false
    const value = data[key]
    const inputProps = { name:key, required, defaultValue:Array.isArray(value) ? value.join(type === 'lines' ? '\n' : ', ') : value ?? '' }
    return <div key={key} className={['textarea','lines'].includes(type) ? 'form-lines' : ''}><Field label={label} hint={options?.hint}>{type === 'select' ? <Option {...inputProps} values={options.values} empty={options.empty || 'Select…'} /> :
      ['textarea','lines'].includes(type) ? <textarea {...inputProps} maxLength={options?.max || 7500} /> :
      type === 'checkbox' ? <input name={key} type="checkbox" defaultChecked={value ?? true} /> :
      <input {...inputProps} type={type === 'tags' ? 'text' : type || 'text'} min={options?.min ?? (type === 'number' ? 0 : undefined)} max={options?.max} maxLength={options?.maxLength} />}</Field></div>
  })}</div>
}
export function parseFields(entries, fields) {
  return Object.fromEntries(fields.map(([key,,type]) => [key, type === 'tags' ? split(entries[key] || '') : type === 'lines' ? lines(entries[key] || '') : type === 'checkbox' ? entries[key] === 'on' : type === 'number' ? formNumber(entries[key] || '') : entries[key] || '']))
}
export function Repeat({ name, title, fields, initial = [] }) {
  const prefix = useId()
  const counter = useRef(initial.length)
  const [rows,setRows] = useState(initial.map((value,index) => ({ value,key:index })))
  return <fieldset className="spacing"><legend>{title}</legend>
    {rows.map(({ value,key }) => <div key={key} className="panel spacing"><div className="form-grid">{fields.map(([field,label,type]) => <Field key={field} label={label}>
      {type === 'checkbox' ? <input type="checkbox" name={name + ':' + key + ':' + field} defaultChecked={value[field]} /> : <input type={type || 'text'} required={field !== 'description'} name={name + ':' + key + ':' + field} defaultValue={value[field]} />}</Field>)}</div><Button variant="outline" className="justify-self-start" onClick={() => setRows((old) => old.filter((item) => item.key !== key))} aria-label={'Remove ' + title.toLowerCase() + ' row ' + key}><X size={15} />Remove</Button></div>)}
    <Button variant="outline" className="justify-self-start" onClick={() => { const key = counter.current++;setRows((old) => [...old,{ value:{},key }]) }} id={prefix}><Plus size={16} />Add {title.toLowerCase()}</Button></fieldset>
}
export function repeatValues(entries, name) {
  const items = new Map()
  for (const [key,value] of Object.entries(entries)) {
    const [group,index,field] = key.split(':')
    if (group !== name) continue
    if (!items.has(index)) items.set(index,{})
    items.get(index)[field] = value === 'on' && field === 'done' ? true : value
  }
  return [...items.values()]
}
export async function upload(path, file) {
  const data = new FormData()
  data.append('file',file)
  return (await api.post(path,data)).data
}
export function FilePicker({ accept, label, limit, files, setFiles }) {
  return <Field label={label} hint={limit + ' MB per file'}><input type="file" multiple accept={accept} onChange={(e) => setFiles([...e.target.files])} />{files.length > 0 && <small>{files.map((file) => file.name).join(', ')}</small>}</Field>
}
async function preview(file, tab) {
  try {
    const { data } = await api.get('/files/' + file.id,{ responseType:'blob' })
    const href = URL.createObjectURL(data)
    tab.location.href = href
    setTimeout(() => URL.revokeObjectURL(href), 60_000)
  } catch (error) { tab.close();throw error }
}
export function Files({ files, previewPdf = false }) {
  const action = useAction()
  if (!files?.length) return <p>No files attached.</p>
  return <div className="file-list">{files.map((file) => <div className="inline" key={file.id}><Button variant="outline" onClick={() => action.run(() => download(file))}><Download size={15} />{file.name}</Button>{previewPdf && file.mime === 'application/pdf' && <Button variant="outline" onClick={() => { const tab = window.open('about:blank','_blank');if (tab) { tab.opener = null;action.run(() => preview(file,tab)) } }}><Eye size={15} />Preview</Button>}</div>)}</div>
}
export function FormPanel({ title, onSubmit, children, action, submit = 'Save changes', extra }) {
  return <form className="panel spacing" onSubmit={(event) => { event.preventDefault();onSubmit(values(event),event.currentTarget) }}><h2>{title}</h2>{children}<ErrorBox error={action.error} /><div className="inline form-actions"><Button type="submit" disabled={action.busy}>{action.busy ? 'Saving…' : submit}</Button>{extra}</div></form>
}
