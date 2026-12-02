const DEFAULT_SITE_URL = 'https://k-a-5.vercel.app'

const configuredSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL).trim()
let parsedSiteUrl: URL

try {
  parsedSiteUrl = new URL(configuredSiteUrl)
} catch {
  throw new Error('NEXT_PUBLIC_SITE_URL must be an absolute URL, such as https://k-a-5.vercel.app')
}

if (parsedSiteUrl.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
  throw new Error('NEXT_PUBLIC_SITE_URL must use HTTPS in production')
}

if (parsedSiteUrl.pathname !== '/' || parsedSiteUrl.username || parsedSiteUrl.password || parsedSiteUrl.search || parsedSiteUrl.hash) {
  throw new Error('NEXT_PUBLIC_SITE_URL must be an origin without a path, credentials, query, or fragment')
}

export const SITE_URL = parsedSiteUrl.origin
