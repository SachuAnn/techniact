import { industries, services } from '../shared/content.js'

export function seo(siteUrl) {
  const base = new URL(siteUrl)
  const source = ['/', '/services', '/industries', '/insights', '/about', '/careers', '/employees', '/contact',
    ...services.map((item) => '/services/' + item.slug), ...industries.map((item) => '/industries/' + item.slug)]
  const site = base.origin
  return {
    name:'techniact-seo',
    transformIndexHtml(html) {
      return html.replace('content="/media/hero.webp"', 'content="' + site + '/media/hero.webp"')
    },
    generateBundle() {
      const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        source.map((path) => '  <url><loc>' + site + path + '</loc></url>').join('\n') + '\n</urlset>\n'
      this.emitFile({ type:'asset',fileName:'sitemap.xml',source:sitemap })
      this.emitFile({ type:'asset',fileName:'robots.txt',source:'User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /client/\nDisallow: /auth/\nDisallow: /director/\nDisallow: /employer/\nDisallow: /jobseeker/\nSitemap: ' + site + '/sitemap.xml\n' })
    },
  }
}
