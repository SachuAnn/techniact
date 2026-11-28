import { lazy, Suspense } from 'react'
import { ArrowRight, ArrowUpRight, UsersRound } from 'lucide-react'
import { Button, SectionTitle } from '../ui.jsx'

const loadFeatures = () => import('./HomeFeatures.jsx')
const Features = lazy(loadFeatures)
const ServiceTiles = lazy(() => loadFeatures().then((module) => ({ default:module.ServiceTiles })))

export default function Home() {
  return <>
    <section className="home-hero">
      <picture><source media="(max-width: 670px)" srcSet="/media/hero-mobile.webp" /><img className="hero-art" src="/media/hero.webp" width="1500" height="1000" alt="" fetchPriority="high" /></picture>
      <div className="wrap hero-inner"><div className="hero-copy">
        <div className="eyebrow"><i /> TECHNOLOGY & CONSULTING</div>
        <h1>Engineering<br /><em>what’s next.</em></h1>
        <p>We build digital products, resilient cloud platforms, and responsible AI that help ambitious organizations move forward.</p>
        <div className="hero-actions"><Button to="/services">Our Services <ArrowRight size={17} /></Button><Button to="/employees" variant="glass"><UsersRound size={17} /> Employee Profiles</Button><Button to="/careers" variant="ghost">Explore Careers <ArrowUpRight size={17} /></Button></div>
      </div></div>
    </section>
    <section className="section wrap home-services">
      <SectionTitle eyebrow="OUR EXPERTISE" title="Capabilities that move you forward." description="From the first strategic decision to the systems your teams run every day." action={<Button to="/services" variant="outline">All Services <ArrowRight size={17} /></Button>} />
      <Suspense fallback={<div className="services-placeholder" aria-hidden="true" />}><ServiceTiles /></Suspense>
    </section>
    <Suspense fallback={null}><Features /></Suspense>
  </>
}
