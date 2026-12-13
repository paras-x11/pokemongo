/**
 * Writes the store name and tagline into index.html, so link previews (WhatsApp, Instagram,
 * Facebook...) show the real store name. Those apps read the HTML file directly and never run
 * the site's JavaScript.
 */

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Replace the title and preview tags in an HTML string. Pure function (easy to test). */
export function injectMeta(html: string, { name, tagline = '', imageUrl = '' }: { name: string; tagline?: string; imageUrl?: string }): string {
  const title = escapeHtml(name)
  const description = escapeHtml(tagline || 'Browse our products and message us to order.')

  // Each pattern also removes the tag's own indentation and line break, so repeated runs
  // don't pile up whitespace.
  const tail = '[ \\t]*\\r?\\n?'
  const out = html
    .replace(new RegExp(`[ \\t]*<title>[\\s\\S]*?</title>${tail}`, 'i'), '')
    .replace(new RegExp(`[ \\t]*<meta\\s+name="description"[^>]*>${tail}`, 'gi'), '')
    .replace(new RegExp(`[ \\t]*<meta\\s+property="og:(?:type|title|description|image)"[^>]*>${tail}`, 'gi'), '')
    .replace(new RegExp(`[ \\t]*<meta\\s+name="twitter:(?:card|title|description|image)"[^>]*>${tail}`, 'gi'), '')

  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    imageUrl ? `<meta property="og:image" content="${escapeHtml(imageUrl)}" />` : '',
    `<meta name="twitter:card" content="${imageUrl ? 'summary_large_image' : 'summary'}" />`,
  ]
    .filter(Boolean)
    .map((t) => `    ${t}`)
    .join('\n')

  if (!/<\/head>/i.test(out)) throw new Error('No </head> found in the HTML file.')
  // Keep whatever indentation </head> already has.
  return out.replace(/([ \t]*)<\/head>/i, (_m, indent: string) => `${tags}\n${indent}</head>`)
}
