import { Link } from 'react-router'
import { parseRichText, type Inline } from '@/lib/rich-text'
import { cn } from '@/lib/utils'

function renderInline(nodes: Inline[]) {
  return nodes.map((n, i) => {
    switch (n.kind) {
      case 'text':
        return n.text
      case 'bold':
        return <strong key={i}>{renderInline(n.children)}</strong>
      case 'italic':
        return <em key={i}>{renderInline(n.children)}</em>
      case 'link':
        return n.external ? (
          <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
            {renderInline(n.children)}
          </a>
        ) : (
          <Link key={i} to={n.href} className="font-medium text-primary underline underline-offset-2">
            {renderInline(n.children)}
          </Link>
        )
    }
  })
}

/** Draws the owner's text. Everything is built from plain parts, so no HTML or script can sneak in. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = parseRichText(text)
  return (
    <div className={cn('space-y-4 leading-relaxed text-muted-foreground', className)}>
      {blocks.map((b, i) => {
        if (b.kind === 'heading') {
          const cls = 'font-extrabold tracking-tight text-foreground'
          if (b.level === 1) return <h3 key={i} className={cn(cls, 'text-2xl')}>{renderInline(b.children)}</h3>
          if (b.level === 2) return <h4 key={i} className={cn(cls, 'text-xl')}>{renderInline(b.children)}</h4>
          return <h5 key={i} className={cn(cls, 'text-lg')}>{renderInline(b.children)}</h5>
        }
        if (b.kind === 'list') {
          return (
            <ul key={i} className="list-disc space-y-1 pl-6">
              {b.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          )
        }
        return <p key={i}>{renderInline(b.children)}</p>
      })}
    </div>
  )
}
