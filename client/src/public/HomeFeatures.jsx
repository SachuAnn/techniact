import { useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Layers3, Quote } from 'lucide-react'
import { useInView } from 'framer-motion'
import { industries, services } from '../../../shared/content.js'
import { Button, SectionTitle, Tile, icons } from '../ui.jsx'

export function ServiceTiles() {
  const { value } = useOutletContext()
  return <div className="tiles">{(value?.services ?? services).map((item) => <Tile key={item.slug} item={item} to={'/services/' + item.slug} />)}</div>
}

export function InsightCard({ post, index = 0 }) {
  const Icon = icons[post.icon] || Layers3
  return <Link className="insight-card" to={'/insights/' + post.slug}><div className={'insight-image insight-' + (index % 3)}><Icon size={42} strokeWidth={1.3} /></div><div className="insight-body"><span className="eyebrow">{post.category}</span><h3>{post.title}</h3><p>{post.description}</p><span className="text-link">Read insight <ArrowUpRight size={16} /></span></div></Link>
}

function Testimonials({ quotes }) {
  const [index,setIndex] = useState(0)
  const active = quotes[index % quotes.length]
  const quote = useRef(null)
  const visible = useInView(quote,{ once:true })
  return <section className="section wrap"><div className="quote-card" ref={quote}>
    <Quote size={38} strokeWidth={1.4} />
    <blockquote className={visible ? 'quote-visible' : ''} key={index} aria-live="polite">“{active.quote}”<footer><strong>{active.name}</strong><span>{active.role}</span></footer></blockquote>
    {quotes.length > 1 && <div className="slider-controls"><button className="icon-button" aria-label="Previous testimonial" onClick={() => setIndex((i) => (i + quotes.length - 1) % quotes.length)}><ChevronLeft size={20} /></button><button className="icon-button" aria-label="Next testimonial" onClick={() => setIndex((i) => (i + 1) % quotes.length)}><ChevronRight size={20} /></button></div>}
  </div></section>
}

export default function HomeFeatures() {
  const { value } = useOutletContext()
  const posts = value?.posts ?? []
  const testimonials = value?.testimonials ?? []
  return <>
    <section className="section industry-section home-industries"><div className="wrap"><SectionTitle eyebrow="INDUSTRIES" title="Experience where it matters." description="Teams that understand the work, constraints, and customers in your industry." action={<Button to="/industries" variant="outline">Explore Industries <ArrowRight size={17} /></Button>} /><div className="tiles">{industries.map((item) => <Tile key={item.slug} item={item} to={'/industries/' + item.slug} />)}</div></div></section>
    {posts.length > 0 && <section className="section wrap home-insights"><SectionTitle eyebrow="INSIGHTS" title="A closer look at what’s changing." action={<Button to="/insights" variant="outline">All Insights <ArrowRight size={17} /></Button>} /><div className="tiles">{posts.slice(0,3).map((post,index) => <InsightCard key={post.slug} post={post} index={index} />)}</div></section>}
    {testimonials.length > 0 && <Testimonials quotes={testimonials} />}
    <section className="careers-band"><div className="wrap"><div><div className="eyebrow"><i /> CAREERS</div><h2>Do work worth doing.</h2><p>Find a team where your ideas and skills can go further.</p></div><Button variant="white" to="/careers">Explore Careers <ArrowRight size={17} /></Button></div></section>
  </>
}
