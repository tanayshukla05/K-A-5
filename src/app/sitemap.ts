import type { MetadataRoute } from 'next'
import { getAllEntries, getAllResearchEntries } from '@/lib/content'
import { SITE_URL } from '@/lib/site-url'

export const dynamic = 'force-static'

export default function sitemap(): MetadataRoute.Sitemap {
  const articles = [
    ...getAllEntries().map((entry) => ({
      url: `${SITE_URL}/stage/${encodeURIComponent(entry.slug)}`,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    ...getAllResearchEntries().map((entry) => ({
      url: `${SITE_URL}/research/${encodeURIComponent(entry.slug)}`,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ]

  return [
    { url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 },
    ...articles,
  ]
}
