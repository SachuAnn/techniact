import { ArrowLeft, ArrowRight, Mail } from 'lucide-react'
import { useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { industries, services } from '../../../shared/content.js'
import { api, useApi } from '../api.js'
import { Button, Empty, ErrorBox, Field, Option, PageHero, Skeleton, Tile, useAction } from '../ui.jsx'
import { InsightCard } from './HomeFeatures.jsx'

const categories = {
  services: { label:'Services', title:'Technology that works in practice.', intro:'Engineering, strategy and delivery teams working together on the systems your business depends on.' },
  industries: { label:'Industries', title:'Built for your operating reality.', intro:'Technology projects work better when teams understand the industry, the people and the day-to-day processes.' },
  insights: { label:'Insights', title:'Perspectives from delivery.', intro:'Practical guidance from the teams building and operating digital systems.' },
}
export function Marketing({ kind }) {
  const { slug } = useParams()
  const { value,busy } = useOutletContext()
  const content = categories[kind]
  const list = kind === 'services' ? value?.services ?? services : kind === 'insights' ? value?.posts ?? [] : industries
  const item = list.find((row) => row.slug === slug)
  if (slug && !item) return busy ? <div className="wrap section"><Skeleton /></div> : <NotFound />
  return <><PageHero eyebrow={item?.category || content.label} title={item?.title || item?.name || content.title}><p>{item?.description || content.intro}</p></PageHero>
    <section className="wrap section">{item ? <article className="prose"><Button variant="outline" to={'/' + kind} className="justify-self-start"><ArrowLeft size={16} />All {content.label.toLowerCase()}</Button>{item.detail && <p>{item.detail}</p>}{item.focus && <><h2>Where we can help</h2><p>{item.focus}</p></>}{item.capabilities?.length > 0 && <><h2>Capabilities</h2><ul>{item.capabilities.map((capability) => <li key={capability}>{capability}</li>)}</ul></>}{item.body?.map((body,index) => <p key={index}>{body}</p>)}<Button to="/contact" className="justify-self-start">Talk to our team <ArrowRight size={16} /></Button></article> : list.length ? <div className="tiles">{list.map((item,index) => kind === 'insights' ? <InsightCard key={item.slug} post={item} index={index} /> : <Tile key={item.slug} item={item} to={'/' + kind + '/' + item.slug} />)}</div> : busy ? <Skeleton /> : <Empty title="No insights published yet" />}</section>
  </>
}
export function About() {
  return <><PageHero eyebrow="About us" title="Built around delivery."><p>Techniact brings strategy, design and engineering together to help organizations solve hard technology problems.</p></PageHero>
    <section className="wrap section content-grid"><article className="panel spacing"><h2>Our mission</h2><p>Build dependable digital systems that improve the way people work and the services they rely on.</p></article><article className="panel spacing"><h2>Our vision</h2><p>Make practical, responsible technology delivery accessible to organizations in every industry.</p></article></section>
  </>
}
export function Contact() {
  const action = useAction()
  const { value } = useOutletContext()
  const contact = value?.settings?.contactEmail
  return <><PageHero eyebrow="Contact us" title="Let’s talk about your next project."><p>Share a little about what you’re working on and our team will follow up.</p></PageHero>
    <section className={'section wrap' + (contact ? ' detail-layout' : '')}><form className="panel spacing" onSubmit={(event) => {
      event.preventDefault();const form = event.currentTarget;const body = Object.fromEntries(new FormData(form))
      action.run(async () => { await api.post('/contact',{ ...body,consent:body.consent === 'on' });form.reset() },'Your inquiry has been received.')
    }}><h2>Send us a message</h2><ErrorBox error={action.error} /><div className="form-grid"><Field label="Full name"><input name="name" required maxLength={100} autoComplete="name" /></Field><Field label="Work email"><input name="email" type="email" required autoComplete="email" /></Field><Field label="Organization"><input name="organization" maxLength={150} autoComplete="organization" /></Field><Field label="What can we help with?"><Option name="topic" values={['Technology consulting','Project inquiry','Careers','General inquiries']} empty="Choose a topic" required /></Field></div><Field label="Message"><textarea name="message" required maxLength={4000} /></Field><label className="inline text-sm"><input name="consent" type="checkbox" required />I agree to be contacted about this inquiry.</label><Button type="submit" disabled={action.busy} className="justify-self-start">Send message <ArrowRight size={16} /></Button></form>
    {contact && <aside className="panel spacing"><h2>Contact email</h2><a className="text-link" href={'mailto:' + contact}><Mail size={16} />{contact}</a></aside>}</section></>
}
export function SearchResults() {
  const [params] = useSearchParams()
  const q = (params.get('q') || '').trim()
  const { value } = useOutletContext()
  const { value: jobs } = useApi(q ? '/jobs?limit=6&q=' + encodeURIComponent(q) : null)
  const { value: employees } = useApi(q ? '/employees?limit=6&q=' + encodeURIComponent(q) : null)
  const basic = [
    ...[...(value?.services ?? services),...industries,...(value?.posts ?? [])].map((item) => ({ ...item,title:item.name || item.title,
      path:(item.capabilities ? '/services/' : item.focus ? '/industries/' : '/insights/') + item.slug })),
    { title:'About Techniact',description:'Mission and vision',path:'/about' },
    { title:'Careers',description:'Explore jobs and our hiring process',path:'/careers' },
    { title:'Contact',description:'Send a message to our team',path:'/contact' },
  ].filter((item) => q && (item.title + ' ' + item.description).toLowerCase().includes(q.toLowerCase()))
  const results = [...basic,...(jobs?.items || []).map((job) => ({ title:job.title,description:job.location,path:'/careers/' + job.id })),...(employees?.items || []).map((person) => ({ title:person.name,description:person.title,path:'/employees/' + person.id }))]
  return <><PageHero eyebrow="Site search" title={q ? 'Results for “' + q + '”' : 'Search'} /><section className="section wrap">{results.length ? <div className="tiles">{results.map((item) => <Tile key={item.path} item={item} to={item.path} />)}</div> : <Empty title="No matching results"><p>Try a name, topic or job title.</p></Empty>}</section></>
}
export function NotFound() {
  return <><PageHero eyebrow="Page unavailable" title="We couldn’t find that page." /><section className="section wrap"><Button to="/">Return home <ArrowRight size={16} /></Button></section></>
}
