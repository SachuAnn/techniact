import { ArrowLeft, ArrowUpRight, Github, Linkedin, Mail, MapPin, Phone, Search } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { departments, levels } from '../../../shared/content.js'
import { useApi } from '../api.js'
import { Avatar, Button, Empty, ErrorBox, Field, Option, PageHero, Pager, Skeleton } from '../ui.jsx'

export function useFilters() {
  const [params,setParams] = useSearchParams()
  function update(key,value) {
    setParams((old) => {
      const next = new URLSearchParams(old)
      if (key !== 'page') next.delete('page')
      if (value) next.set(key,value)
      else next.delete(key)
      return next
    },{ replace:key !== 'page', preventScrollReset:true })
  }
  return { params, update, clear:() => setParams({}) }
}
export function Directory() {
  const { params,update,clear } = useFilters()
  const { value,busy,error } = useApi('/employees?' + params.toString())
  return <><PageHero eyebrow="Our people" title="Employee Profiles"><p>Get to know the people building products, platforms and lasting client relationships at Techniact.</p></PageHero>
    <section className="section wrap"><div className="filters"><Field label="Search people"><div className="input-with"><Search size={16} /><input value={params.get('q') || ''} placeholder="Name, role or skill" onChange={(e) => update('q',e.target.value)} /></div></Field>
      <Field label="Department"><Option values={departments} value={params.get('department') || ''} onChange={(e) => update('department',e.target.value)} /></Field>
      <Field label="Location"><input placeholder="City or region" value={params.get('location') || ''} onChange={(e) => update('location',e.target.value)} /></Field>
      <Field label="Experience level"><Option values={levels} value={params.get('level') || ''} onChange={(e) => update('level',e.target.value)} /></Field>
      <Field label="Sort by"><Option values={[{value:'name',label:'Name A–Z'},{value:'experience',label:'Most experience'}]} empty={false} value={params.get('sort') || 'name'} onChange={(e) => update('sort',e.target.value)} /></Field>
      <Button variant="outline" onClick={clear}>Clear filters</Button>
    </div><ErrorBox error={error} />{busy ? <Skeleton count={6} /> : value && <><p className="results-line" aria-live="polite">{value.total} employee{value.total === 1 ? '' : 's'}</p>{value.items.length ? <div className="directory-grid">{value.items.map((person) => <Link className="employee-card" key={person.id} to={'/employees/' + person.id}><div className="inline spread"><Avatar name={person.name} photo={person.photo} /><ArrowUpRight size={19} /></div><div><h3>{person.name}</h3><p>{person.title}</p></div><div className="job-meta"><span><MapPin size={14} />{person.location}</span><span>{person.years} years</span></div><div className="badges"><span className="tag">{person.department}</span><span className="tag">{person.level}</span></div></Link>)}</div> : <Empty title="No matching profiles"><p>Try another name, skill or filter.</p></Empty>}<Pager info={value} onPage={(page) => update('page',page)} /></>}</section>
  </>
}
function List({ title, items }) { return items?.length > 0 && <div><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div> }
export function EmployeeDetail() {
  const { id } = useParams()
  const { value:person,busy,error } = useApi('/employees/' + encodeURIComponent(id))
  if (busy || !person) return <div className="wrap section"><ErrorBox error={error} />{busy && <Skeleton />}</div>
  return <><PageHero eyebrow={person.department} title={person.name}><p>{person.title} · {person.location}</p></PageHero><section className="wrap section spacing"><Button to="/employees" variant="outline" className="justify-self-start"><ArrowLeft size={16} />Back to Directory</Button><div className="detail-layout"><article className="panel spacing"><h2>About {person.name.split(' ')[0]}</h2><p>{person.bio}</p><div><h3>Skills</h3><div className="badges mt-2">{person.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div></div><List title="Education" items={person.education} /><List title="Certifications" items={person.certifications} /><List title="Projects" items={person.projects} />{person.experience?.length > 0 && <div><h3>Experience</h3><div className="timeline">{person.experience.map((item,i) => <div key={i}><strong>{item.title} · {item.company}</strong><p>{item.period}</p><p>{item.description}</p></div>)}</div></div>}</article><aside className="panel spacing"><Avatar name={person.name} photo={person.photo} large /><h2>Contact details</h2><p>Employee ID {person.employeeCode}</p><p>{person.years} years of experience</p>{person.email && <a className="text-link break-all" href={'mailto:' + person.email}><Mail size={16} />{person.email}</a>}{person.phone && <a className="text-link" href={'tel:' + person.phone}><Phone size={16} />{person.phone}</a>}{person.linkedin && <a className="text-link" href={person.linkedin}><Linkedin size={16} />LinkedIn</a>}{person.github && <a className="text-link" href={person.github}><Github size={16} />GitHub</a>}</aside></div></section></>
}
