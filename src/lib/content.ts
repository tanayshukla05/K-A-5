/**
 * Content loader for the archive.
 *
 * Per the Ultimate Portfolio Prompt:
 *   - Populate the website ONLY with the files, Markdown documents, images,
 *     and assets that I provide.
 *   - Do NOT generate placeholder content, lorem ipsum, dummy text, fake
 *     blog posts, fake walkthroughs, fake projects, fake files, fake
 *     statistics, fake comments, fake dates, fake download counts, or
 *     sample data.
 *   - Every tag, category, archive page, search result, RSS entry, sitemap
 *     entry, and navigation link must be generated only from real content.
 *   - If no content exists for a page, display a clean "No content available
 *     yet" state rather than creating placeholder entries.
 *
 * This module reads the real markdown files in /content/learning-paths/ at
 * build time — the 8-stage shellcode-loader learning path (Stage 01–08) and
 * the pwn.college CTF walkthroughs (binary exploitation Stage 01–17 plus the
 * race-condition series) — and exposes them as
 * structured records. Adding a new .md file automatically extends the
 * archive — no manual edits required.
 */

import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { isCtfEntry } from '@/lib/entry-group'

// Re-export the shared types so legacy imports (`import { ArchiveEntry } from
// '@/lib/content'`) keep working, while ensuring this module's *runtime*
// code (the fs reads) only ever runs on the server.
export type { ArchiveEntry, TagCount, CategoryCount } from '@/lib/types'
import type { ArchiveEntry, CtfRecreationStep } from '@/lib/types'

const CONTENT_DIR = path.join(process.cwd(), 'content', 'learning-paths')

// Escapes everything that could break out of an HTML text node or an
// attribute value: & < > " '. Quotes matter because the renderer emits
// double-quoted attributes (href, data-lang) — an unescaped " in markdown
// would let a payload inject attributes (see the security-review PoC:
// onmouseover executed from a link URL).
const escapeHtml = (s: string) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

// ---------------------------------------------------------------------------
// Rich code fences (learning-path / CTF articles only)
//
// The walkthroughs are read by people who do not write C for a living, so the
// source gets a real reading surface instead of a black box: a titled cabinet,
// line numbers, conservative C token colours, and optional key-line marks.
//
// Fence metadata is opt-in and lives in the info string:
//   ```c title="binary-exploitation-first-overflow.c" keys="63,64,72,80-82"
//
// Research notes intentionally keep their existing phosphor cabinets, so the
// renderer only takes this path when richCode is requested.
// ---------------------------------------------------------------------------

const C_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default',
  'break', 'continue', 'return', 'goto', 'sizeof', 'typedef', 'asm',
])

const C_TYPES = new Set([
  'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed',
  'unsigned', 'bool', 'size_t', 'ssize_t', 'ptrdiff_t', 'intptr_t',
  'uintptr_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t',
  'uint16_t', 'uint32_t', 'uint64_t', 'FILE', 'struct', 'union', 'enum',
  'const', 'static', 'extern', 'register', 'inline', 'volatile', 'restrict',
])

const C_CONSTANTS = new Set([
  'NULL', 'true', 'false', 'EOF', 'stdin', 'stdout', 'stderr',
])

function parseFenceInfo(raw: string): { lang: string; title: string; keys: Set<number> } {
  const trimmed = raw.trim()
  const lang = (trimmed.split(/\s+/)[0] || '').toLowerCase()
  const attr = (name: string): string => {
    const m = trimmed.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`, 'i'))
    return m ? m[1] : ''
  }

  const keys = new Set<number>()
  for (const part of attr('keys').split(',')) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!m) continue
    const start = parseInt(m[1], 10)
    const end = m[2] ? parseInt(m[2], 10) : start
    for (let n = Math.min(start, end); n <= Math.max(start, end); n++) keys.add(n)
  }

  return { lang, title: attr('title'), keys }
}

function tokenizeCLine(line: string, state: { inComment: boolean }): string {
  const n = line.length
  let out = ''
  let i = 0

  // A block comment opened on an earlier line swallows everything until */.
  if (state.inComment) {
    const end = line.indexOf('*/')
    if (end === -1) {
      return `<span class="tok-comment">${escapeHtml(line)}</span>`
    }
    out += `<span class="tok-comment">${escapeHtml(line.slice(0, end + 2))}</span>`
    i = end + 2
    state.inComment = false
  }

  while (i < n) {
    const ch = line.charAt(i)

    if (/\s/.test(ch)) {
      let j = i + 1
      while (j < n && /\s/.test(line.charAt(j))) j++
      out += escapeHtml(line.slice(i, j))
      i = j
      continue
    }

    if (line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2)
      if (end === -1) {
        out += `<span class="tok-comment">${escapeHtml(line.slice(i))}</span>`
        state.inComment = true
        i = n
      } else {
        out += `<span class="tok-comment">${escapeHtml(line.slice(i, end + 2))}</span>`
        i = end + 2
      }
      continue
    }

    if (line.startsWith('//', i)) {
      out += `<span class="tok-comment">${escapeHtml(line.slice(i))}</span>`
      i = n
      continue
    }

    if (ch === '"' || ch === "'") {
      let j = i + 1
      while (j < n) {
        const c = line.charAt(j)
        if (c === '\\') { j += 2; continue }
        if (c === ch) { j++; break }
        j++
      }
      const cls = ch === '"' ? 'tok-string' : 'tok-char'
      out += `<span class="${cls}">${escapeHtml(line.slice(i, j))}</span>`
      i = j
      continue
    }

    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1
      while (j < n && /[A-Za-z0-9_]/.test(line.charAt(j))) j++
      const word = line.slice(i, j)

      let k = j
      while (k < n && /[ \t]/.test(line.charAt(k))) k++
      const isCall = line.charAt(k) === '('

      let cls = ''
      if (C_KEYWORDS.has(word)) cls = 'tok-keyword'
      else if (C_TYPES.has(word)) cls = 'tok-type'
      else if (C_CONSTANTS.has(word)) cls = 'tok-const'
      else if (isCall && /^[A-Z_][A-Z0-9_]*$/.test(word)) cls = 'tok-macro'
      else if (isCall) cls = 'tok-fn'
      else if (/^[A-Z_][A-Z0-9_]{1,}$/.test(word)) cls = 'tok-macro'

      out += cls ? `<span class="${cls}">${escapeHtml(word)}</span>` : escapeHtml(word)
      i = j
      continue
    }

    if (/[0-9]/.test(ch)) {
      const m = line.slice(i).match(/^0[xX][0-9a-fA-F']+[uUlL]*|^\d[\d']*(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*/)
      if (m) {
        out += `<span class="tok-num">${escapeHtml(m[0])}</span>`
        i += m[0].length
        continue
      }
    }

    out += escapeHtml(ch)
    i++
  }

  return out
}

function highlightCLine(line: string, state: { inComment: boolean }): string {
  if (state.inComment) return tokenizeCLine(line, state)

  // Keep preprocessor directives distinct from executable code. Headers in
  // #include <...> get string colour so the eye can find dependencies fast.
  const directive = line.match(/^(\s*)(#[ \t]*[A-Za-z_]+)(.*)$/)
  if (directive) {
    let out = escapeHtml(directive[1]) + `<span class="tok-pre">${escapeHtml(directive[2])}</span>`
    let rest = directive[3]
    if (/^#[ \t]*include/.test(directive[2])) {
      const header = rest.match(/^(\s*)(<[^>]+>)(.*)$/)
      if (header) {
        out += escapeHtml(header[1]) + `<span class="tok-include">${escapeHtml(header[2])}</span>`
        rest = header[3]
      }
    }
    return out + tokenizeCLine(rest, state)
  }

  return tokenizeCLine(line, state)
}

function highlightC(codeLines: string[]): string[] {
  const state = { inComment: false }
  return codeLines.map(line => highlightCLine(line, state))
}

const SOURCE_KEYWORDS: Record<string, Set<string>> = {
  bash: new Set(['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'in', 'export', 'local', 'return']),
  sh: new Set(['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'in', 'export', 'local', 'return']),
  shell: new Set(['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'in', 'export', 'local', 'return']),
  zsh: new Set(['if', 'then', 'else', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'in', 'export', 'local', 'return']),
  python: new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield']),
  py: new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield']),
  asm: new Set(['mov', 'lea', 'push', 'pop', 'call', 'ret', 'jmp', 'je', 'jne', 'jz', 'jnz', 'cmp', 'test', 'add', 'sub', 'xor', 'and', 'or', 'syscall', 'int', 'section', 'global', 'bits']),
  nasm: new Set(['mov', 'lea', 'push', 'pop', 'call', 'ret', 'jmp', 'je', 'jne', 'jz', 'jnz', 'cmp', 'test', 'add', 'sub', 'xor', 'and', 'or', 'syscall', 'int', 'section', 'global', 'bits']),
}

function highlightSourceLine(line: string, lang: string): string {
  const keywords = SOURCE_KEYWORDS[lang]
  if (!keywords) return escapeHtml(line)
  const tokenPattern = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#.*$|\/\/.*$|\b0[xX][\da-fA-F]+\b|\b\d+\b|\b[A-Za-z_][A-Za-z_\d]*\b/g
  let result = ''
  let cursor = 0
  for (const match of line.matchAll(tokenPattern)) {
    const token = match[0]
    const index = match.index ?? 0
    result += escapeHtml(line.slice(cursor, index))
    let cls = ''
    if (/^(?:"|'|`)/.test(token)) cls = 'tok-string'
    else if (/^(?:#|\/\/)/.test(token)) cls = 'tok-comment'
    else if (/^(?:0[xX][\da-fA-F]+|\d)/.test(token)) cls = 'tok-num'
    else if (keywords.has(token)) cls = 'tok-keyword'
    else if (/^(?:r(?:ax|bx|cx|dx|si|di|sp|bp|[0-9]+[dwb]?)|e(?:ax|bx|cx|dx|si|di|sp|bp)|[abcd][lhx])$/i.test(token)) cls = 'tok-type'
    else if (line.slice(index + token.length).match(/^\s*\(/)) cls = 'tok-fn'
    result += cls ? `<span class="${cls}">${escapeHtml(token)}</span>` : escapeHtml(token)
    cursor = index + token.length
  }
  return result + escapeHtml(line.slice(cursor))
}

const LANG_LABELS: Record<string, string> = {
  c: 'C',
  h: 'C header',
  cpp: 'C++',
  bash: 'Shell',
  sh: 'Shell',
  shell: 'Shell',
  zsh: 'Shell',
  python: 'Python',
  py: 'Python',
  javascript: 'JavaScript',
  js: 'JavaScript',
  typescript: 'TypeScript',
  ts: 'TypeScript',
  json: 'JSON',
  rust: 'Rust',
  asm: 'ASM',
  nasm: 'ASM',
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  text: 'Text',
  txt: 'Text',
}

function renderRichCodeFence(codeLines: string[], info: string, copyable = false): string {
  const { lang, title, keys } = parseFenceInfo(info)
  const total = Math.max(1, codeLines.length)
  const gutter = String(total).length
  const label = LANG_LABELS[lang] ?? (lang ? lang.toUpperCase() : 'Code')
  const isC = lang === 'c' || lang === 'h' || lang === 'cpp'

  const highlighted = isC
    ? highlightC(codeLines)
    : codeLines.map(line => highlightSourceLine(line, lang))

  const body = highlighted.map((html, index) => {
    const no = index + 1
    const key = keys.has(no)
    return `<span class="code-line${key ? ' code-line--key' : ''}"><span class="code-line-no" aria-hidden="true">${no}</span><span class="code-line-text">${html}</span></span>`
  }).join('')

  const titleHtml = title ? `<span class="code-cabinet-title">${escapeHtml(title)}</span>` : ''
  const keyHtml = keys.size ? '<span class="code-cabinet-keys">Key lines</span>' : ''
  const countLabel = `${total} ${total === 1 ? 'line' : 'lines'}`
  const isOutput = ['text', 'txt', 'output', 'console'].includes(lang)
  const actionHtml = copyable
    ? isOutput
      ? '<span class="lab-code-output-label">OUTPUT / REFERENCE</span>'
      : `<button class="lab-code-copy" type="button" data-copy-code aria-label="Copy ${escapeHtml(label)} code">COPY</button>`
    : ''

  return `<figure class="code-cabinet${copyable ? ' code-cabinet--lab' : ''}" data-lang="${escapeHtml(lang)}" style="--code-gutter:${gutter}ch"><figcaption class="code-cabinet-head"><span class="code-cabinet-lang">${escapeHtml(label)}</span>${titleHtml}<span class="code-cabinet-meta">${keyHtml}<span class="code-cabinet-count">${countLabel}</span></span>${actionHtml}</figcaption><pre data-lang="${escapeHtml(lang)}"><code>${body}</code></pre></figure>`
}

// Lightweight GFM -> HTML renderer. We intentionally avoid pulling in a
// heavy dependency for the build-time parse. This covers the constructs
// used in the LEARNING_PATH files: headings, paragraphs, lists, tables,
// fenced code blocks, blockquotes, horizontal rules, inline code, bold,
// italic, links.
function renderMarkdown(
  md: string,
  options: { richCode?: boolean; copyable?: boolean } = {},
): { html: string; sections: Array<{ heading: string; level: number }>; excerpt: string } {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  const sections: Array<{ heading: string; level: number }> = []
  let excerpt = ''
  let i = 0
  let inCode = false
  let codeLang = ''
  let codeBuf: string[] = []

  const esc = escapeHtml

  const inline = (s: string) => {
    let t = esc(s)
    // inline code first
    t = t.replace(/`([^`]+)`/g, '<code>$1</code>')
    // bold
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    t = t.replace(/__([^_]+)__/g, '<strong>$1</strong>')
    // italic
    t = t.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    t = t.replace(/(^|[^_])_([^_]+)_/g, '$1<em>$2</em>')
    // links — scheme allowlist. Only http(s), mailto and same-site
    // relative targets may become <a href>; anything else (javascript:,
    // data:, vbscript:, …) stays plain text and can never execute.
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, text: string, url: string) => {
      const u = url.trim()
      if (/^(https?:\/\/|mailto:|\/|#|\.\/|\.\.\/)/i.test(u)) {
        return `<a href="${u}" rel="noopener noreferrer">${text}</a>`
      }
      return `${text} (${u})`
    })
    return t
  }

  while (i < lines.length) {
    const line = lines[i]

    // Fenced code block
    if (line.startsWith('```')) {
      if (!inCode) {
        inCode = true
        codeLang = line.slice(3).trim()
        codeBuf = []
      } else {
        inCode = false
        if (options.richCode) {
          out.push(renderRichCodeFence(codeBuf, codeLang, options.copyable))
        } else {
          const code = esc(codeBuf.join('\n'))
          out.push(`<pre data-lang="${esc(codeLang)}"><code data-lang="${esc(codeLang)}">${code}</code></pre>`)
        }
      }
      i++
      continue
    }
    if (inCode) {
      codeBuf.push(line)
      i++
      continue
    }

    // ATX headings
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/)
    if (hMatch) {
      const level = hMatch[1].length
      const text = hMatch[2].trim()
      sections.push({ heading: text, level })
      out.push(`<h${level}>${inline(text)}</h${level}>`)
      i++
      continue
    }

    // Horizontal rule
    if (/^(\-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push('<hr />')
      i++
      continue
    }

    // Blockquote
    if (line.startsWith('>')) {
      const buf: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) {
        buf.push(lines[i].replace(/^>\s?/, ''))
        i++
      }
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`)
      continue
    }

    // Table — header row followed by separator
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s\-:|]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const header = line.split('|').map(s => s.trim()).filter(Boolean)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        const cells = lines[i].split('|').map(s => s.trim()).filter((_, idx, arr) => {
          // keep empty cells in the middle, drop leading/trailing empties from split
          if (idx === 0 || idx === arr.length - 1) return false
          return true
        })
        rows.push(cells)
        i++
      }
      const thead = '<thead><tr>' + header.map(h => `<th>${inline(h)}</th>`).join('') + '</tr></thead>'
      const tbody = '<tbody>' + rows.map(r => '<tr>' + r.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody>'
      out.push(`<table>${thead}${tbody}</table>`)
      continue
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''))
        i++
      }
      out.push('<ul>' + items.map(it => `<li>${inline(it)}</li>`).join('') + '</ul>')
      continue
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''))
        i++
      }
      out.push('<ol>' + items.map(it => `<li>${inline(it)}</li>`).join('') + '</ol>')
      continue
    }

    // Blank line
    if (line.trim() === '') {
      i++
      continue
    }

    // Paragraph (collect consecutive non-blank, non-special lines)
    const buf: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(/^(\-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]))
    ) {
      buf.push(lines[i])
      i++
    }
    // Ensure progress for a line no block matched (for example a bare
    // "#hashtag" line that is not an ATX heading). Without this, the
    // paragraph collector refuses to consume it and the loop never advances.
    if (buf.length === 0) {
      buf.push(line)
      i++
    }
    const para = inline(buf.join(' '))
    out.push(`<p>${para}</p>`)
    if (!excerpt && para.length > 40 && !para.startsWith('Field') && !para.startsWith('Module Name')) {
      excerpt = para
        .replace(/<[^>]+>/g, '')
        // para is HTML-escaped; excerpts are plain text (search, RSS), so
        // decode the entities back to characters.
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
    }
  }

  return { html: out.join('\n'), sections, excerpt: excerpt.slice(0, 240) }
}

// Parse the metadata table at the top of each file.
function parseMetadata(md: string) {
  const get = (key: string): string | null => {
    const re = new RegExp(`\\|\\s*\\*\\*${key}\\*\\*\\s*\\|\\s*(.*?)\\s*\\|`, 'i')
    const m = md.match(re)
    return m ? m[1].trim() : null
  }

  const moduleName = get('Module Name') ?? ''
  const level = get('Level') ?? ''
  const estimatedTime = get('Estimated Time') ?? ''
  const category = (get('Category') ?? '').split('/').map(s => s.trim()).filter(Boolean).join(' / ')
  const platform = get('Platform') ?? ''
  const binary = (get('Binary') ?? '').replace(/`/g, '')
  const prerequisites = get('Prerequisites') ?? get('Prerequisite') ?? null
  const mitre = get('MITRE ATT&CK') ?? null
  const vtScore = (get('VT Score') ?? '').replace(/\*\*/g, '')

  // Derive a "dateLabel" from any date-looking string in the first 60 lines
  // (VT journey tables always carry the month/year the binary was achieved).
  const head = md.split('\n').slice(0, 60).join('\n')
  const dateMatch = head.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+202\d/i)
  const dateLabel = dateMatch ? `${dateMatch[1]} ${dateMatch[2]}` : 'Date unavailable'

  // Tags: split category plus level plus a "stage" tag.
  const tags = new Set<string>()
  ;(get('Category') ?? '').split('/').map(s => s.trim()).filter(Boolean).forEach(t => tags.add(t))
  if (level) tags.add(level.split('→')[0].trim())
  if (mitre) mitre.split(',').map(s => s.trim()).forEach(t => tags.add(t))
  if (platform) tags.add(platform)

  // Categories: top-level "kind" — all of these are "Learning Paths" but
  // we also expose the first segment of the Category field as a sub-category.
  const categories: string[] = ['Learning Path']
  const firstCat = (get('Category') ?? '').split('/')[0].trim()
  if (firstCat) categories.push(firstCat)

  return {
    moduleName, level, estimatedTime, category, platform, binary,
    prerequisites, mitre, vtScore, dateLabel,
    tags: Array.from(tags), categories,
    vtScoreClean: /0\/76/.test(vtScore),
  }
}

type MarkdownSection = { heading: string; markdown: string; body: string }

function splitLevelTwoSections(md: string): { preamble: string; sections: MarkdownSection[] } {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const preamble: string[] = []
  const sections: MarkdownSection[] = []
  let currentHeading = ''
  let currentLines: string[] = []
  let inFence = false

  const saveCurrent = () => {
    if (!currentHeading) return
    const body = currentLines.join('\n').trim()
    sections.push({ heading: currentHeading, body, markdown: `## ${currentHeading}\n\n${body}`.trim() })
  }

  for (const line of lines) {
    if (!inFence) {
      const heading = line.match(/^##\s+(.+)$/)
      if (heading) {
        saveCurrent()
        currentHeading = heading[1].trim()
        currentLines = []
        continue
      }
    }

    if (currentHeading) currentLines.push(line)
    else preamble.push(line)
    if (line.startsWith('```')) inFence = !inFence
  }
  saveCurrent()
  return { preamble: preamble.join('\n').trim(), sections }
}

function splitLevelThreeSections(md: string): { preamble: string; sections: MarkdownSection[] } {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const preamble: string[] = []
  const sections: MarkdownSection[] = []
  let currentHeading = ''
  let currentLines: string[] = []
  let inFence = false

  const saveCurrent = () => {
    if (!currentHeading) return
    const body = currentLines.join('\n').trim()
    sections.push({ heading: currentHeading, body, markdown: `### ${currentHeading}\n\n${body}`.trim() })
  }

  for (const line of lines) {
    if (!inFence) {
      const heading = line.match(/^###\s+(.+)$/)
      if (heading) {
        saveCurrent()
        currentHeading = heading[1].trim()
        currentLines = []
        continue
      }
    }

    if (currentHeading) currentLines.push(line)
    else preamble.push(line)
    if (line.startsWith('```')) inFence = !inFence
  }
  saveCurrent()
  return { preamble: preamble.join('\n').trim(), sections }
}

function recreationPhase(heading: string): CtfRecreationStep['phase'] | null {
  const title = heading.replace(/^\d+(?:\.\d+)*\.?\s*/, '').toLowerCase()
  if (/successful|observed|final result|final results|verification|goodbye|success output/.test(title)) return 'verify'
  if (/reconnaissance|environment.*inspection|initial inspection|static analysis|reverse engineering|binary analysis|stack layout analysis|identifying.*address|calculating.*offset|target reconnaissance/.test(title)) return 'inspect'
  if (/solution|proof of concept|exploit implementation|exploit development|building the exploit|automating the attempts|running the exploit|^execution$|^exploitation$|reproduction guide|practice lab|^execute$|^run it$|final exploit parameters/.test(title)) return 'execute'
  return null
}

function recreationStepTitle(heading: string, phase: CtfRecreationStep['phase'], slug: string): string {
  const title = heading.replace(/^\d+(?:\.\d+)*\.?\s*/, '').toLowerCase()
  if (slug === 'stage-15-basic-shellcode' && title === 'solution') return 'Submit the documented flag-reading payload'
  if (phase === 'verify') return 'Verify the result'
  if (phase === 'inspect') {
    if (/stack layout|offset/.test(title)) return 'Measure the stack layout'
    if (/static analysis|reverse engineering|binary analysis/.test(title)) return 'Inspect the challenge binary'
    if (/identifying/.test(title)) return 'Locate the target function'
    return 'Inspect the challenge environment'
  }
  if (/solution/.test(title)) return 'Run the documented solution'
  if (/proof of concept|poc/.test(title)) return 'Run the complete proof of concept'
  if (/exploit implementation|exploit development|building the exploit/.test(title)) return 'Build the documented exploit'
  if (/automating/.test(title)) return 'Run the documented attempts'
  if (/reproduction guide/.test(title)) return 'Recreate the challenge procedure'
  if (/practice lab/.test(title)) return 'Run the practice lab'
  return 'Execute the documented procedure'
}

function buildCtfViews(rawMarkdown: string, originalHtml: string, entry: Pick<ArchiveEntry, 'slug' | 'moduleName' | 'platform' | 'binary'>): { theoryHtml: string; recreationSteps: CtfRecreationStep[] } {
  const { preamble, sections } = splitLevelTwoSections(rawMarkdown)
  const setupStep: CtfRecreationStep = {
    phase: 'setup',
    title: 'Prepare the challenge environment',
    html: `<p>Use the documented ${escapeHtml(entry.moduleName)} environment (${escapeHtml(entry.platform)}) and target <code>${escapeHtml(entry.binary || 'not specified')}</code>.</p>`,
  }
  const sectionSteps = sections.flatMap(section => {
    const phase = recreationPhase(section.heading)
    if (!phase || !section.body) return []
    const html = renderMarkdown(section.body, { richCode: true, copyable: true }).html
    return [{
      phase,
      title: recreationStepTitle(section.heading, phase, entry.slug),
      html: entry.slug === 'stage-15-basic-shellcode' && /^solution$/i.test(section.heading)
        ? `${html}<p class="lab-evidence-note"><strong>Verification status:</strong> the source walkthrough does not include a successful flag output for this payload. It identifies the flag-reading code as unverified; the reproduction below verifies only an exit-shellcode smoke test.</p>`
        : html,
    }]
  })

  // Stage 15's verified reproduction is a level-three section nested in its
  // research article. Promote that exact procedure into the lab sequence and
  // keep the surrounding analysis in Theory.
  const nestedReproduction = entry.slug === 'stage-15-basic-shellcode'
    ? sections.flatMap(parent => {
        const nested = splitLevelThreeSections(parent.body)
        return nested.sections
          .filter(section => /complete reproduction guide/i.test(section.heading))
          .map(section => ({
            phase: 'execute' as const,
            title: 'Reproduce the verified shellcode smoke test',
            html: renderMarkdown(section.body, { richCode: true, copyable: true }).html,
          }))
      })
    : []
  const recreationSteps = entry.slug === 'stage-15-basic-shellcode'
    ? [setupStep, ...nestedReproduction, ...sectionSteps]
    : [setupStep, ...sectionSteps]

  // The full write-up remains available as Theory, while dedicated solution
  // and execution sections move into the practical lab view.
  const theoryMarkdown = [
    preamble.replace(/^#\s+[^\n]+\n*/, ''),
    ...sections.flatMap(section => {
      if (section.heading.toLowerCase() === 'module metadata' || recreationPhase(section.heading) === 'execute') return []
      if (entry.slug !== 'stage-15-basic-shellcode') return [section.markdown]
      const nested = splitLevelThreeSections(section.body)
      const removable = nested.sections.some(child => /complete reproduction guide/i.test(child.heading))
      if (!removable) return [section.markdown]
      const remainingBody = [
        nested.preamble,
        ...nested.sections.filter(child => !/complete reproduction guide/i.test(child.heading)).map(child => child.markdown),
      ].filter(Boolean).join('\n\n')
      return [`## ${section.heading}\n\n${remainingBody}`]
    }),
  ].filter(Boolean).join('\n\n')

  return {
    theoryHtml: theoryMarkdown ? renderMarkdown(theoryMarkdown, { richCode: true }).html : originalHtml,
    recreationSteps,
  }
}

let _cache: ArchiveEntry[] | null = null

export function getAllEntries(): ArchiveEntry[] {
  if (_cache) return _cache
  if (!fs.existsSync(CONTENT_DIR)) {
    _cache = []
    return _cache
  }

  const files = fs.readdirSync(CONTENT_DIR)
    .filter(f => f.endsWith('.md'))
    .sort()

  const entries: ArchiveEntry[] = files.map(file => {
    const raw = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8')
    const slug = file.replace(/\.md$/, '')
    const meta = parseMetadata(raw)

    // Title — first H1 line
    const h1 = raw.match(/^#\s+(.+)$/m)
    const fullTitle = h1 ? h1[1].trim() : slug
    // Split into "Stage NN: Title — Subtitle" pieces.
    const stageMatch = fullTitle.match(/^(Stage\s+(\d+)):\s*(.+?)(?:\s+—\s+(.+))?$/i)
    let stage = 'STAGE'
    let stageNumber = 0
    let title = fullTitle
    let subtitle = ''
    if (stageMatch) {
      stage = `STAGE ${stageMatch[2].padStart(2, '0')}`
      stageNumber = parseInt(stageMatch[2], 10)
      title = stageMatch[3].trim()
      subtitle = stageMatch[4] ? stageMatch[4].trim() : 'Learning Path'
    }

    const { html, sections, excerpt } = renderMarkdown(raw, { richCode: true })
    const ctfViews = isCtfEntry({ category: meta.category })
      ? buildCtfViews(raw, html, { ...meta, slug })
      : { theoryHtml: html, recreationSteps: [] as CtfRecreationStep[] }

    return {
      slug,
      stage,
      stageNumber,
      title,
      subtitle,
      moduleName: meta.moduleName,
      level: meta.level,
      estimatedTime: meta.estimatedTime,
      category: meta.category,
      platform: meta.platform,
      binary: meta.binary,
      prerequisites: meta.prerequisites,
      mitre: meta.mitre,
      vtScore: meta.vtScore,
      vtScoreClean: meta.vtScoreClean,
      tags: meta.tags,
      categories: meta.categories,
      dateLabel: meta.dateLabel,
      rawMarkdown: raw,
      rawHtml: html,
      theoryHtml: ctfViews.theoryHtml,
      recreationSteps: ctfViews.recreationSteps,
      excerpt,
      sections,
    }
  })

  // Order: learning-path stages first (Stage 01–08), then the CTF
  // walkthroughs (binary exploitation Stage 01–17 and the race-condition
  // series). Both series number independently, so sort
  // by group before stage number to keep each series ascending internally.
  _cache = entries.sort((a, b) =>
    (isCtfEntry(a) ? 1 : 0) - (isCtfEntry(b) ? 1 : 0) ||
    a.stageNumber - b.stageNumber
  )
  return _cache
}

export function getEntryBySlug(slug: string): ArchiveEntry | null {
  return getAllEntries().find(e => e.slug === slug) ?? null
}

export function getAllTags(): Array<{ tag: string; count: number }> {
  const map = new Map<string, number>()
  for (const e of getAllEntries()) {
    for (const t of e.tags) {
      map.set(t, (map.get(t) ?? 0) + 1)
    }
  }
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

export function getAllCategories(): Array<{ category: string; count: number }> {
  const map = new Map<string, number>()
  for (const e of getAllEntries()) {
    for (const c of e.categories) {
      map.set(c, (map.get(c) ?? 0) + 1)
    }
  }
  return Array.from(map.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}

export function searchEntries(query: string): ArchiveEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const results: Array<{ entry: ArchiveEntry; score: number }> = []
  for (const e of getAllEntries()) {
    let score = 0
    const haystack = [
      e.title, e.subtitle, e.moduleName, e.category, e.level, e.binary,
      e.mitre ?? '', e.vtScore, e.tags.join(' '), e.categories.join(' '),
      e.sections.map(s => s.heading).join(' '),
      // Strip code blocks before scanning the body to avoid noise.
      e.rawMarkdown.replace(/```[\s\S]*?```/g, ''),
    ].join('\n').toLowerCase()
    if (e.title.toLowerCase().includes(q)) score += 50
    if (e.moduleName.toLowerCase().includes(q)) score += 25
    if (e.binary.toLowerCase().includes(q)) score += 20
    if (e.tags.some(t => t.toLowerCase().includes(q))) score += 15
    if (haystack.includes(q)) score += 5
    if (score > 0) results.push({ entry: e, score })
  }
  return results.sort((a, b) => b.score - a.score).map(r => r.entry)
}

/* ============================================================
   RESEARCH NOTES — a second content directory with the same
   markdown pipeline. Files carry a small metadata table:

     | **Series** | Exploit-Dev |
     | **Source** | The Perkins Cybersecurity Educational Fund |
     | **Source URL** | https://… |
     | **Date** | 2026 |

   The Series row selects the sub-menu on the Research Notes page
   ('Exploit-Dev' | 'Mal-Dev'). Adding a new .md file extends the
   menu automatically — no manual edits required.
   ============================================================ */
const RESEARCH_DIR = path.join(process.cwd(), 'content', 'research-notes')

export type { ResearchEntry, ResearchSeries } from '@/lib/types'
import type { ResearchEntry, ResearchSeries } from '@/lib/types'

function normalizeSeries(raw: string): ResearchSeries {
  return /mal.?dev/i.test(raw) ? 'mal-dev' : 'exploit-dev'
}

function parseResearchMetadata(md: string) {
  const get = (key: string): string => {
    const re = new RegExp(`\\|\\s*\\*\\*${key}\\*\\*\\s*\\|\\s*(.*?)\\s*\\|`, 'i')
    const m = md.match(re)
    return m ? m[1].trim() : ''
  }
  return {
    series: normalizeSeries(get('Series')),
    sourceLabel: get('Source'),
    sourceUrl: get('Source URL'),
    dateLabel: get('Date') || 'Date unavailable',
  }
}

let _researchCache: ResearchEntry[] | null = null

export function getAllResearchEntries(): ResearchEntry[] {
  if (_researchCache) return _researchCache
  if (!fs.existsSync(RESEARCH_DIR)) {
    _researchCache = []
    return _researchCache
  }

  const files = fs.readdirSync(RESEARCH_DIR)
    .filter(f => f.endsWith('.md'))
    .sort()

  _researchCache = files.map(file => {
    const raw = fs.readFileSync(path.join(RESEARCH_DIR, file), 'utf8')
    const slug = file.replace(/\.md$/, '')
    const meta = parseResearchMetadata(raw)
    const h1 = raw.match(/^#\s+(.+)$/m)
    const title = h1 ? h1[1].trim() : slug
    // Render from the line after the H1 — the title lives in the custom
    // header plate, and the key/value metadata table is parsed, not shown.
    const lines = raw.split('\n')
    const h1Line = lines.findIndex(l => /^#\s+/.test(l))
    const body = h1Line >= 0 ? lines.slice(h1Line + 1).join('\n') : raw
    const { html, sections, excerpt } = renderMarkdown(body)
    return {
      slug,
      series: meta.series,
      title,
      sourceLabel: meta.sourceLabel,
      sourceUrl: meta.sourceUrl,
      dateLabel: meta.dateLabel,
      rawHtml: html,
      excerpt,
      sections,
    }
  })
  return _researchCache
}
