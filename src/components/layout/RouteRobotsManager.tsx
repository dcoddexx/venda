import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const INDEXABLE_PATHS = new Set([
  '/',
  '/pricing',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
])

export function RouteRobotsManager() {
  const { pathname } = useLocation()

  useEffect(() => {
    const content = INDEXABLE_PATHS.has(pathname)
      ? 'index, follow'
      : 'noindex, nofollow'

    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'robots'
      document.head.appendChild(meta)
    }
    meta.content = content
  }, [pathname])

  return null
}
