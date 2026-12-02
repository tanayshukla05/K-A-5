import { getAllEntries, getAllResearchEntries } from '@/lib/content'
import { SITE_URL } from '@/lib/site-url'

export const dynamic = 'force-static'

export async function GET() {
  const entries = getAllEntries()
  const researchEntries = getAllResearchEntries()
  const learningItems = entries.map(e => `    <item>
      <title>${escapeXml(e.title)} — ${escapeXml(e.subtitle)}</title>
      <link>${SITE_URL}/stage/${encodeURIComponent(e.slug)}</link>
      <guid>${SITE_URL}/stage/${encodeURIComponent(e.slug)}</guid>
      <description>${escapeXml(e.excerpt)}</description>
      <category>${escapeXml(e.category)}</category>
    </item>`).join('\n')
  const researchItems = researchEntries.map(e => `    <item>
      <title>${escapeXml(e.title)}</title>
      <link>${SITE_URL}/research/${encodeURIComponent(e.slug)}</link>
      <guid>${SITE_URL}/research/${encodeURIComponent(e.slug)}</guid>
      <description>${escapeXml(e.excerpt)}</description>
      <category>Research Notes — ${escapeXml(e.series === 'mal-dev' ? 'Mal-Dev' : 'Exploit-Dev')}</category>
    </item>`).join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Pandit Tanay Shukla Ji Maharaj — Knowledge Archive</title>
    <link>${SITE_URL}</link>
    <description>A personal knowledge archive publishing blogs, CTF walkthroughs, research notes, cheat sheets, and downloadable files.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${learningItems}
${researchItems}
  </channel>
</rss>`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
