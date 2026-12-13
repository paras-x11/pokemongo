/**
 * When a category, product or page is deleted, everything that pointed at it is cleaned up in
 * the same save: menu items and footer links are removed, buttons and the announcement lose
 * their link, and a product list that showed only that category shows all products again.
 */
import { TARGET_TYPES, targetPointsAt } from './links'
import type { FooterConfig, HeaderConfig, LinkTarget, MenuItem, StoreData } from './types'

export type ReferenceKind = 'category' | 'product' | 'page'

export interface ReferenceCount {
  menu: number
  footer: number
  blocks: number
}

const isTarget = (v: unknown): v is LinkTarget =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && (TARGET_TYPES as readonly string[]).includes((v as { type?: string }).type ?? '')

function cleanMenu(items: MenuItem[], kind: ReferenceKind, id: string, count: ReferenceCount): MenuItem[] {
  const kept: MenuItem[] = []
  for (const item of items) {
    if (targetPointsAt(item.target, kind, id)) {
      count.menu++
      continue
    }
    if (item.children) item.children = cleanMenu(item.children, kind, id, count)
    kept.push(item)
  }
  return kept
}

function cleanBlockValue(value: unknown, kind: ReferenceKind, id: string, count: ReferenceCount): void {
  if (Array.isArray(value)) {
    value.forEach((v) => cleanBlockValue(v, kind, id, count))
  } else if (typeof value === 'object' && value !== null) {
    const o = value as Record<string, unknown>
    for (const key of Object.keys(o)) {
      if (isTarget(o[key]) && targetPointsAt(o[key] as LinkTarget, kind, id)) {
        o[key] = null
        count.blocks++
      } else if (kind === 'category' && key === 'category_id' && o[key] === id) {
        o[key] = ''
        count.blocks++
      } else {
        cleanBlockValue(o[key], kind, id, count)
      }
    }
  }
}

/** Remove every reference to the thing, in place. Returns how many were found. */
export function removeReferences(store: StoreData, kind: ReferenceKind, id: string): ReferenceCount {
  const count: ReferenceCount = { menu: 0, footer: 0, blocks: 0 }

  const header: HeaderConfig | undefined = store.header
  if (header) {
    header.menu = cleanMenu(header.menu, kind, id, count)
    if (header.announcement.target && targetPointsAt(header.announcement.target, kind, id)) {
      header.announcement.target = null
      count.menu++
    }
  }

  const footer: FooterConfig | undefined = store.footer
  if (footer) {
    for (const col of footer.columns) {
      const before = col.links.length
      col.links = col.links.filter((l) => !targetPointsAt(l.target, kind, id))
      count.footer += before - col.links.length
    }
  }

  for (const page of store.pages ?? []) for (const block of page.blocks) cleanBlockValue(block.props, kind, id, count)
  return count
}

/** How many places point at the thing (to warn the owner before deleting). Changes nothing. */
export function countReferences(store: StoreData, kind: ReferenceKind, id: string): ReferenceCount {
  return removeReferences(structuredClone(store), kind, id)
}

export function describeReferences(c: ReferenceCount): string {
  const parts: string[] = []
  if (c.menu) parts.push(`${c.menu} menu ${c.menu === 1 ? 'link' : 'links'}`)
  if (c.footer) parts.push(`${c.footer} footer ${c.footer === 1 ? 'link' : 'links'}`)
  if (c.blocks) parts.push(`${c.blocks} ${c.blocks === 1 ? 'button or link' : 'buttons or links'} on pages`)
  return parts.join(', ')
}
