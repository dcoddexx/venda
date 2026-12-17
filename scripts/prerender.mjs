import fs from 'node:fs'
import path from 'node:path'

const DIST_DIR = path.resolve(process.cwd(), 'dist')
const BASE_URL = (process.env.VITE_SITE_URL || 'https://venda.vercel.app').replace(/\/+$/, '')

const ROUTES = [
  {
    route: '/',
    title: 'Venda - Instant Order & Invoice Links for Nigerian Social Vendors',
    description:
      'Turn every WhatsApp, Instagram, or Facebook DM into a paid order. Generate itemized Naira invoice links, receive direct bank transfers, and verify receipts with 0% commission.',
    h1: 'Turn every DM into a paid order.',
    summary:
      'Venda is a mobile-first order and invoice link generator for Nigerian social vendors selling on WhatsApp, Instagram, and Facebook.',
  },
  {
    route: '/pricing',
    title: 'Pricing - Venda',
    description:
      'Start free with up to 5 order invoices. Upgrade to Venda Pro for NGN 2,400/month or NGN 24,000/year with 0% commission on your customer sales.',
    h1: 'Transparent Pricing - Venda',
    summary:
      'Free plan (NGN 0, up to 5 invoices), Pro Monthly (NGN 2,400/month), Pro Annual (NGN 24,000/year), and 30-Day Transfer Pass.',
  },
  {
    route: '/about',
    title: 'About - Venda',
    description:
      'Learn how Venda helps Nigerian social commerce vendors replace messy DM calculations with permanent Naira invoice links and direct bank transfer verification.',
    h1: 'About Venda',
    summary:
      'Built for Nigerian social vendors on WhatsApp, Instagram, and Facebook.',
  },
  {
    route: '/contact',
    title: 'Contact - Venda',
    description:
      'Get in touch with Venda Support via the in-app vendor support inbox or email.',
    h1: 'Contact Venda Support',
    summary:
      'Reach Venda Support for store help, billing, or order dispute questions.',
  },
  {
    route: '/privacy',
    title: 'Privacy Policy (NDPA 2023) - Venda',
    description:
      'Venda Privacy Notice structured around the Nigeria Data Protection Act (NDPA) 2023.',
    h1: 'Venda Privacy Notice (NDPA 2023)',
    summary:
      'Data controller disclosures, lawful bases, cross-border processors, breach notification, and Part VI data-subject rights under NDPA 2023.',
  },
  {
    route: '/terms',
    title: 'Terms of Service - Venda',
    description:
      'Venda Terms of Service: direct bank-to-bank transfers, acceptable use, and Pro subscription terms.',
    h1: 'Venda Terms of Service',
    summary:
      'Venda does not hold or escrow buyer funds. All customer transfers go directly to the vendor bank account.',
  },
]

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function main() {
  const indexPath = path.join(DIST_DIR, 'index.html')
  if (!fs.existsSync(indexPath)) {
    console.warn('dist/index.html not found; skipping prerender.')
    return
  }

  const baseHtml = fs.readFileSync(indexPath, 'utf8')

  for (const item of ROUTES) {
    const canonical = `${BASE_URL}${item.route === '/' ? '/' : item.route}`
    let html = baseHtml

    html = html.replace(
      /<title>.*?<\/title>/i,
      `<title>${escapeHtml(item.title)}</title>`
    )

    const seoTags = [
      `<meta name="description" content="${escapeHtml(item.description)}" />`,
      `<meta name="robots" content="index, follow" />`,
      `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    ].join('\n    ')

    html = html.replace('</head>', `    ${seoTags}\n  </head>`)

    // Inject lightweight semantic fallback inside #root before React hydrates
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"><noscript><main><h1>${escapeHtml(item.h1)}</h1><p>${escapeHtml(item.summary)}</p></main></noscript></div>`
    )

    if (item.route === '/') {
      fs.writeFileSync(indexPath, html, 'utf8')
    } else {
      const subDir = path.join(DIST_DIR, item.route.replace(/^\//, ''))
      fs.mkdirSync(subDir, { recursive: true })
      fs.writeFileSync(path.join(subDir, 'index.html'), html, 'utf8')
    }
  }

  // Also rewrite sitemap.xml in dist/ if VITE_SITE_URL is set
  const sitemapDistPath = path.join(DIST_DIR, 'sitemap.xml')
  if (fs.existsSync(sitemapDistPath)) {
    const rawSitemap = fs.readFileSync(sitemapDistPath, 'utf8')
    fs.writeFileSync(
      sitemapDistPath,
      rawSitemap.replace(/https:\/\/venda\.vercel\.app/g, BASE_URL),
      'utf8'
    )
  }

  console.log(`Prerendered ${ROUTES.length} public SEO routes into dist/.`)
}

main()
