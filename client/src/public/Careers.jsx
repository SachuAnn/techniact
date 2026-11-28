import { useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, BriefcaseBusiness, Clock3, Heart, Link2, MapPin, Search, Sparkles, UsersRound } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { arrangements, departments, jobTypes, levels } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { useAuth } from '../context.jsx'
import { Button, dateLabel, Empty, ErrorBox, Field, money, Option, PageHero, Pager, SectionTitle, Skeleton, useAction } from '../ui.jsx'
import { useFilters } from './Directory.jsx'

const filterOptions = [['department','Department',departments],['type','Job type',jobTypes],['level','Experience',levels],['arrangement','Work arrangement',arrangements]]
const faq = [
  ['Can I apply to more than one role?','Yes. Submit a separate application for each position that fits your experience and goals.'],
  ['How do I track my application?','Sign in to the Job Seeker portal and open My Applications to see status updates and interview details.'],
  ['Do you offer remote or hybrid work?','Work arrangements vary by role and location. Filter openings by remote, hybrid or onsite to see what’s available.'],
  ['Can I update my resume?','Yes. Upload a new version in Profile. Applications you’ve already submitted keep the resume version you chose at submission.'],
]
export function useBookmarks() {
  const { user } = useAuth()
  const list = useApi(user?.role === 'jobseeker' ? '/jobseeker/saved-jobs' : null,[])
  const navigate = useNavigate()
  const action = useAction()
  function toggle(jobId) {
    if (!user) { navigate('/login?next=' + encodeURIComponent('/careers/' + jobId)); return }
    if (user.role !== 'jobseeker') return
    const saved = list.value.some((row) => row.jobId === jobId)
    action.run(async () => { await api[saved ? 'delete' : 'post']('/jobseeker/saved-jobs/' + jobId); list.reload() }, saved ? 'Bookmark removed.' : 'Job saved.')
  }
  return { list, toggle, busy:action.busy, visible:!user || user.role === 'jobseeker' }
}
export function JobCard({ job, bookmarks }) {
  const saved = bookmarks?.list.value.some((row) => row.jobId === job.id)
  return <article className="job-card"><div className="job-entry"><div><span className="eyebrow">{job.department}</span><h3 className="mt-2"><Link to={'/careers/' + job.id}>{job.title}</Link></h3></div>{bookmarks?.visible && <button className="icon-button" type="button" aria-label={saved ? 'Remove bookmark' : 'Save job'} aria-pressed={saved} disabled={bookmarks.busy} onClick={() => bookmarks.toggle(job.id)}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} /></button>}</div>
    <div className="job-meta"><span><MapPin size={14} />{job.location}</span><span><BriefcaseBusiness size={14} />{job.type}</span><span>{job.arrangement}</span></div>
    <strong className="text-sm">{money(job.salaryMin)} – {money(job.salaryMax)}</strong><div className="inline spread"><p>Posted {dateLabel(job.createdAt)}</p><Button to={'/careers/' + job.id} variant="outline">Apply Now <ArrowRight size={15} /></Button></div>
  </article>
}
export function JobSearch({ portal = false }) {
  const { params,update,clear } = useFilters()
  const { value,busy,error } = useApi('/jobs?' + params.toString())
  const bookmarks = useBookmarks()
  const action = useAction()
  const [showSave,setShowSave] = useState(false)
  return <section id="openings" className={portal ? 'spacing' : 'section wrap'}>
    {!portal && <SectionTitle eyebrow="OPEN POSITIONS" title="Find your next role." />}
    <div className="filters"><Field label="Keyword"><input value={params.get('q') || ''} onChange={(event) => update('q',event.target.value)} placeholder="Role, skill or keyword" /></Field><Field label="Location"><input value={params.get('location') || ''} onChange={(event) => update('location',event.target.value)} placeholder="City or region" /></Field>{filterOptions.map(([key,label,values]) => <Field key={key} label={label}><Option values={values} value={params.get(key) || ''} onChange={(event) => update(key,event.target.value)} /></Field>)}
      <Field label="Minimum salary"><input value={params.get('min') || ''} type="number" min="0" onChange={(e) => update('min',e.target.value)} placeholder="USD" /></Field>
      <Field label="Maximum salary"><input value={params.get('max') || ''} type="number" min="0" onChange={(e) => update('max',e.target.value)} placeholder="USD" /></Field>
      <Field label="Sort by"><Option empty={false} values={[{ value:'newest',label:'Newest first' },{ value:'deadline',label:'Application deadline' }]} value={params.get('sort') || 'newest'} onChange={(e) => update('sort',e.target.value)} /></Field>
      <Button variant="outline" onClick={clear}>Clear filters</Button>{portal && <Button variant="outline" onClick={() => setShowSave(!showSave)}>Save this search</Button>}
    </div>
    {showSave && <form className="panel inline" onSubmit={(event) => { event.preventDefault(); const values = new FormData(event.currentTarget);action.run(async () => { await api.post('/jobseeker/saved-searches',{ name:values.get('name'),alerts:values.has('alerts'),filters:Object.fromEntries(params) });setShowSave(false) },'Search saved.') }}><Field label="Search name"><input name="name" required maxLength={90} /></Field><label className="inline"><input name="alerts" type="checkbox" defaultChecked />Email me matching jobs</label><Button type="submit" disabled={action.busy}>Save search</Button></form>}
    <ErrorBox error={error} />{busy ? <Skeleton count={6} /> : value && <div><p className="results-line" aria-live="polite">{value.total} open role{value.total === 1 ? '' : 's'}</p>{value.items.length ? <div className="tiles">{value.items.map((job) => <JobCard key={job.id} job={job} bookmarks={bookmarks} />)}</div> : <Empty title="No matching openings"><p>Try a broader search or change your filters.</p></Empty>}<Pager info={value} onPage={(page) => update('page',page)} /></div>}
  </section>
}
export function Careers() {
  const navigate = useNavigate()
  return <><PageHero eyebrow="Careers at Techniact" title="Build what comes next."><p>Do meaningful work with people who take care of each other and take pride in what they build.</p>
    <form className="career-search inline mt-5" onSubmit={(e) => { e.preventDefault();const filters = new URLSearchParams([...new FormData(e.currentTarget)].filter(([,value]) => value));navigate('/careers?' + filters + '#openings');document.getElementById('openings').scrollIntoView() }}><input name="q" placeholder="Role or keyword" aria-label="Role or keyword" /><input name="location" placeholder="City or region" aria-label="Location" /><Button type="submit"><Search size={16} />Search jobs</Button><Button to="/careers#openings" variant="glass" onClick={() => document.getElementById('openings').scrollIntoView()}>Browse All Jobs</Button></form>
    <div className="quick-links"><Link to="/login?role=jobseeker">Job Seeker Login</Link><Link to="/login?role=employer">Employer Login</Link><Link to="/employees">Employee Profiles</Link></div>
  </PageHero><JobSearch /><section className="section industry-section"><div className="wrap"><SectionTitle eyebrow="LIFE AT TECHNIACT" title="Make room for good work." description="We build teams around curiosity, accountability and respect for the people doing the work." /><div className="tiles">{[[Sparkles,'Keep learning','Build new skills through hands-on work, shared knowledge and feedback.'],[UsersRound,'Work openly','Share context, invite different perspectives, and own outcomes as a team.'],[Heart,'Stay well','Discuss working arrangements and benefits with the hiring team for your role.']].map(([Icon,title,body]) => <article className="panel spacing" key={title}><span className="tile-icon"><Icon size={22} /></span><h3>{title}</h3><p>{body}</p></article>)}</div></div></section>
    <section className="section wrap content-grid"><article className="panel spacing"><h2>How we hire</h2><div className="timeline">{[['Apply','Share your background and a current resume.'],['Screening','We’ll review your experience against the needs of the role.'],['Interview','Meet the team and discuss the work together.'],['Offer','If we’re a match, we’ll walk through the offer and next steps.']].map(([title,body]) => <div key={title}><strong>{title}</strong><p>{body}</p></div>)}</div></article><div className="panel faq"><h2>Frequently asked questions</h2>{faq.map(([q,a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
  </>
}
export function JobDetail() {
  const { id } = useParams()
  const { value,busy,error } = useApi('/jobs/' + encodeURIComponent(id))
  const { user } = useAuth()
  const bookmarks = useBookmarks()
  const action = useAction()
  if (busy || !value) return <div className="section wrap"><ErrorBox error={error} />{busy && <Skeleton />}{error && <Button to="/careers" variant="outline">Browse open roles</Button>}</div>
  const { job,similar } = value
  const apply = user?.role === 'jobseeker' ? '/jobseeker/apply/' + job.id : '/login?next=' + encodeURIComponent('/careers/' + job.id)
  const saved = bookmarks.list.value.some((row) => row.jobId === job.id)
  return <><PageHero eyebrow={job.department} title={job.title}><p>{job.location} · {job.type} · {job.arrangement}</p><div className="inline">{(!user || user.role === 'jobseeker') && <Button to={apply}>Apply Now <ArrowRight size={17} /></Button>}{bookmarks.visible && <Button variant="glass" onClick={() => bookmarks.toggle(job.id)}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save Job'}</Button>}</div></PageHero>
    <section className="wrap section spacing"><Button to="/careers" variant="outline" className="justify-self-start"><ArrowLeft size={16} />Back to careers</Button><div className="detail-layout"><article className="panel spacing"><h2>Role overview</h2><p>{job.description}</p>{[['Responsibilities',job.responsibilities],['Requirements',job.requirements],['Benefits',job.benefits]].filter(([,items]) => items?.length).map(([title,items]) => <div key={title}><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div>)}<div className="badges">{job.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div></article><aside className="panel spacing"><h2>Job details</h2><p>{money(job.salaryMin)} – {money(job.salaryMax)} USD</p><p>{job.level} level</p><p className="inline"><Clock3 size={16} />Apply by {dateLabel(job.deadline)}</p><Button variant="outline" onClick={() => action.run(() => navigator.clipboard.writeText(location.href),'Job link copied.')}><Link2 size={16} />Copy job link</Button><a className="text-link" href={'mailto:?subject=' + encodeURIComponent(job.title) + '&body=' + encodeURIComponent(location.href)}>Share by email</a></aside></div>
    {similar.length > 0 && <><h2 className="mt-5">Similar openings</h2><div className="tiles">{similar.map((item) => <JobCard key={item.id} job={item} bookmarks={bookmarks} />)}</div></>}</section></>
}
