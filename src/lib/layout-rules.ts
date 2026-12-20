/** Rules for the header (menu, announcement) and the footer of the store file. */
import { validateTarget, type TargetIds } from './links.ts'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function checkLabel(raw: Record<string, unknown>, who: string, bad: (m: string) => void, required: boolean) {
  const label = raw.label
  if (typeof label !== 'string' || label.length > 40) return bad(`${who}: the name must be text up to 40 characters.`)
  const t = raw.target
  if ((required || (isObject(t) && t.type === 'url')) && !label.trim()) bad(`${who}: enter a name (a web address has no natural name).`)
}

function checkMenuItem(raw: unknown, who: string, ids: TargetIds, seen: Set<string>, bad: (m: string) => void, allowChildren: boolean) {
  if (!isObject(raw)) return bad(`${who}: must be an object.`)
  if (typeof raw.id !== 'string' || !raw.id) bad(`${who}: id is missing.`)
  else if (seen.has(raw.id)) bad(`${who}: id is used twice.`)
  else seen.add(raw.id)
  checkLabel(raw, who, bad, false)
  if (typeof raw.new_tab !== 'boolean') bad(`${who}: new_tab must be true or false.`)
  const problem = validateTarget(raw.target, ids)
  if (problem) bad(`${who}: ${problem}`)
  if (raw.children !== undefined) {
    if (!allowChildren) return bad(`${who}: a sub-item cannot have its own sub-items.`)
    if (!Array.isArray(raw.children)) return bad(`${who}: sub-items must be a list.`)
    if (raw.children.length > 20) bad(`${who}: at most 20 sub-items.`)
    raw.children.forEach((c: unknown, i: number) => checkMenuItem(c, `${who}, sub-item ${i + 1}`, ids, seen, bad, false))
  }
}

export function validateHeader(input: unknown, ids: TargetIds): string[] {
  if (input === undefined) return []
  const problems: string[] = []
  const bad = (m: string) => problems.push(m)
  if (!isObject(input)) return ['"header" must be an object.']
  for (const key of ['show_logo', 'show_name', 'show_search', 'show_theme_toggle', 'bottom_bar']) {
    if (typeof input[key] !== 'boolean') bad(`Header: ${key} must be true or false.`)
  }
  const a = input.announcement
  if (!isObject(a)) bad('Header: the announcement is missing.')
  else {
    if (typeof a.is_active !== 'boolean') bad('Header: announcement is_active must be true or false.')
    if (typeof a.text !== 'string' || a.text.length > 200) bad('Header: the announcement text must be up to 200 characters.')
    else if (a.is_active === true && !a.text.trim()) bad('Header: the announcement is on but has no text.')
    if (a.target !== null && a.target !== undefined) {
      const p = validateTarget(a.target, ids)
      if (p) bad(`Header: announcement link: ${p}`)
    }
  }
  if (!Array.isArray(input.menu)) bad('Header: the menu must be a list.')
  else {
    if (input.menu.length > 30) bad('Header: at most 30 menu items.')
    const seen = new Set<string>()
    input.menu.forEach((m: unknown, i: number) => checkMenuItem(m, `Menu item ${i + 1}`, ids, seen, bad, true))
  }
  return problems
}

export function validateShop(input: unknown): string[] {
  if (input === undefined) return []
  if (!isObject(input)) return ['"shop" must be an object.']
  const problems: string[] = []
  for (const key of ['show_category', 'show_related', 'show_share', 'show_payments', 'sticky_bar']) {
    if (typeof input[key] !== 'boolean') problems.push(`Product page: ${key} must be true or false.`)
  }
  const n = input.page_size
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 6 || n > 48) problems.push('Product page: the number of products shown first must be a whole number from 6 to 48.')
  return problems
}

export function validateFooter(input: unknown, ids: TargetIds): string[] {
  if (input === undefined) return []
  const problems: string[] = []
  const bad = (m: string) => problems.push(m)
  if (!isObject(input)) return ['"footer" must be an object.']
  if (typeof input.text !== 'string' || input.text.length > 300) bad('Footer: the text must be up to 300 characters.')
  if (typeof input.copyright !== 'string' || input.copyright.length > 120) bad('Footer: the bottom line must be up to 120 characters.')
  if (typeof input.show_contacts !== 'boolean') bad('Footer: show_contacts must be true or false.')
  if (typeof input.show_payments !== 'boolean') bad('Footer: show_payments must be true or false.')
  if (!Array.isArray(input.columns)) bad('Footer: columns must be a list.')
  else {
    if (input.columns.length > 6) bad('Footer: at most 6 columns.')
    const colIds = new Set<string>()
    const linkIds = new Set<string>()
    input.columns.forEach((c: unknown, i: number) => {
      const who = `Footer column ${i + 1}`
      if (!isObject(c)) return bad(`${who}: must be an object.`)
      if (typeof c.id !== 'string' || !c.id) bad(`${who}: id is missing.`)
      else if (colIds.has(c.id)) bad(`${who}: id is used twice.`)
      else colIds.add(c.id)
      if (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 40) bad(`${who}: title must be 1 to 40 characters.`)
      if (!Array.isArray(c.links)) return bad(`${who}: links must be a list.`)
      if (c.links.length > 15) bad(`${who}: at most 15 links.`)
      c.links.forEach((l: unknown, j: number) => {
        const lwho = `${who}, link ${j + 1}`
        if (!isObject(l)) return bad(`${lwho}: must be an object.`)
        if (typeof l.id !== 'string' || !l.id) bad(`${lwho}: id is missing.`)
        else if (linkIds.has(l.id)) bad(`${lwho}: id is used twice.`)
        else linkIds.add(l.id)
        checkLabel(l, lwho, bad, true)
        if (typeof l.new_tab !== 'boolean') bad(`${lwho}: new_tab must be true or false.`)
        const p = validateTarget(l.target, ids)
        if (p) bad(`${lwho}: ${p}`)
      })
    })
  }
  return problems
}
