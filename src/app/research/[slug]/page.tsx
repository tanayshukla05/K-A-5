import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAllResearchEntries } from '@/lib/content'
import { SITE_URL } from '@/lib/site-url'

export const dynamicParams = false

type PageProps = {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return getAllResearchEntries().map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const entry = getAllResearchEntries().find((candidate) => candidate.slug === slug)
  if (!entry) notFound()

  const title = `${entry.title} | Knowledge Archive Research Notes`
  const canonical = `/research/${encodeURIComponent(entry.slug)}`

  return {
    title,
    description: entry.excerpt,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      title,
      description: entry.excerpt,
      url: new URL(canonical, SITE_URL).toString(),
      siteName: 'Knowledge Archive',
    },
    twitter: {
      card: 'summary',
      title,
      description: entry.excerpt,
    },
  }
}

export default async function ResearchArticlePage({ params }: PageProps) {
  const { slug } = await params
  const entry = getAllResearchEntries().find((candidate) => candidate.slug === slug)
  if (!entry) notFound()

  const seriesName = entry.series === 'mal-dev' ? 'Mal-Dev' : 'Exploit-Dev'

  return (
    <main className="archive-container">
      <a className="back-link" href="/#/research">← Back to Research Notes</a>
      <article className={`research-entry research-entry--${entry.series}`}>
        <header className="article-head research-head">
          <div className={`research-series-chip research-series-chip--${entry.series}`}>
            {seriesName.toUpperCase()} — {entry.dateLabel}
          </div>
          <h1 className="article-title research-title">{entry.title}</h1>
          {entry.sourceLabel && <div className="research-meta">Free course - {entry.sourceLabel}</div>}
          {entry.sourceUrl && (
            <a className="research-source-chip" href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">
              SOURCE <span aria-hidden="true">?</span>
            </a>
          )}
        </header>
        <div className="article-prose research-prose" dangerouslySetInnerHTML={{ __html: entry.rawHtml }} />
        <footer className="article-pagination">
          <Link className="back-link" href="/#/research">← All Research Notes</Link>
        </footer>
      </article>
    </main>
  )
}
