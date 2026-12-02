import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAllEntries, getEntryBySlug } from '@/lib/content'
import { ctfTopicOf, isCtfEntry } from '@/lib/entry-group'
import { SITE_URL } from '@/lib/site-url'

export const dynamicParams = false

type PageProps = {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return getAllEntries().map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const entry = getEntryBySlug(slug)
  if (!entry) notFound()

  const title = `${entry.title} — ${entry.subtitle} | Knowledge Archive`
  const canonical = `/stage/${encodeURIComponent(entry.slug)}`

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

export default async function StageArticlePage({ params }: PageProps) {
  const { slug } = await params
  const entry = getEntryBySlug(slug)
  if (!entry) notFound()

  const entries = getAllEntries()
  const series = entries.filter((candidate) =>
    isCtfEntry(candidate) === isCtfEntry(entry) &&
    (!isCtfEntry(entry) || ctfTopicOf(candidate) === ctfTopicOf(entry))
  )
  const index = series.findIndex((candidate) => candidate.slug === entry.slug)
  const previous = index > 0 ? series[index - 1] : null
  const next = index >= 0 && index < series.length - 1 ? series[index + 1] : null

  return (
    <main className="archive-container">
      <a className="back-link" href="/#/archive">← Back to Archive</a>
      <article>
        <header className="article-head">
          <div className="article-stage">{entry.stage} · {entry.dateLabel}</div>
          <h1 className="article-title">{entry.title}</h1>
          <p className="article-subtitle">{entry.subtitle} — {entry.moduleName}</p>
          <div className="article-meta-grid">
            <MetaCell label="Level" value={entry.level} />
            <MetaCell label="Estimated Time" value={entry.estimatedTime} />
            <MetaCell label="Category" value={entry.category} />
            <MetaCell label="Platform" value={entry.platform} />
            <MetaCell label="Binary" value={entry.binary} />
            <MetaCell label="VT Score" value={entry.vtScore} />
            {entry.prerequisites && <MetaCell label="Prerequisites" value={entry.prerequisites} />}
            {entry.mitre && <MetaCell label="MITRE ATT&CK" value={entry.mitre} />}
          </div>
        </header>

        <div className="article-prose" dangerouslySetInnerHTML={{ __html: entry.rawHtml }} />

        <footer className="article-pagination">
          {previous ? (
            <Link className="back-link" href={`/stage/${encodeURIComponent(previous.slug)}`}>
              ← {previous.stage}: {previous.title}
            </Link>
          ) : <span />}
          {next ? (
            <Link className="back-link" href={`/stage/${encodeURIComponent(next.slug)}`}>
              {next.stage}: {next.title} →
            </Link>
          ) : <span />}
        </footer>
      </article>
    </main>
  )
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="article-meta-cell">
      <div className="article-meta-cell-label">{label}</div>
      <div className="article-meta-cell-value">{value || '—'}</div>
    </div>
  )
}
