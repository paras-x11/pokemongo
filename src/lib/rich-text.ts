/**
 * A tiny, safe way to format the text of pages. The owner types plain text with a few marks:
 *
 *   # Big heading      ## Smaller heading      ### Small heading
 *   - a list item (one per line)
 *   **bold**   *italic*   [link text](https://example.com)
 *
 * Nothing is ever turned into HTML: the result is a list of plain pieces that the website draws
 * as normal React elements. So pasted <script> or other HTML is shown as plain text and cannot run.
 */
import { isSafeLink } from './links'

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; children: Inline[] }
  | { kind: 'italic'; children: Inline[] }
  | { kind: 'link'; href: string; external: boolean; children: Inline[] }

export type RichBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'list'; items: Inline[][] }

/** Links inside the store start with "/" (for example /refund-policy). Others must be https, mailto or tel. */
export function isAllowedRichLink(href: string): boolean {
  if (href.startsWith('/') && !href.startsWith('//') && !/[\s\\]/.test(href)) return true
  return isSafeLink(href)
}

const TOKEN = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let rest = text
  while (rest.length > 0) {
    const m = TOKEN.exec(rest)
    if (!m) {
      out.push({ kind: 'text', text: rest })
      break
    }
    if (m.index > 0) out.push({ kind: 'text', text: rest.slice(0, m.index) })
    if (m[1] !== undefined) out.push({ kind: 'bold', children: parseInline(m[1]) })
    else if (m[2] !== undefined) out.push({ kind: 'italic', children: parseInline(m[2]) })
    else if (isAllowedRichLink(m[4])) {
      out.push({ kind: 'link', href: m[4], external: !m[4].startsWith('/'), children: parseInline(m[3]) })
    } else {
      out.push({ kind: 'text', text: m[3] }) // an unsafe link is shown as its plain text
    }
    rest = rest.slice(m.index + m[0].length)
  }
  return out
}

export function parseRichText(source: string): RichBlock[] {
  const blocks: RichBlock[] = []
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  let paragraph: string[] = []
  let list: Inline[][] = []

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', children: parseInline(paragraph.join(' ')) })
    paragraph = []
  }
  const flushList = () => {
    if (list.length > 0) blocks.push({ kind: 'list', items: list })
    list = []
  }

  for (const raw of lines) {
    const line = raw.trim()
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    const item = /^[-*]\s+(.+)$/.exec(line)
    if (!line) {
      flushParagraph()
      flushList()
    } else if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, children: parseInline(heading[2]) })
    } else if (item) {
      flushParagraph()
      list.push(parseInline(item[1]))
    } else {
      flushList()
      paragraph.push(line)
    }
  }
  flushParagraph()
  flushList()
  return blocks
}
