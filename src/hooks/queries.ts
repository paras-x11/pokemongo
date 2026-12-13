import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/lib/api'
import { defaultShop, resolveTarget } from '@/lib/links'
import { countReferences, describeReferences, type ReferenceKind } from '@/lib/references'
import type { LinkTarget, ShopConfig } from '@/lib/types'
import { labelText, loadCachedLabels, saveCachedLabels, type LabelKey } from '@/lib/labels'
import { loadCachedSettings, saveCachedSettings } from '@/lib/site'

export const queryKeys = {
  // What visitors see (read from the deployed site)
  settings: ['site-settings'] as const,
  publicCategories: ['categories', 'public'] as const,
  publicProducts: ['products', 'public'] as const,
  publicContacts: ['contact-links', 'public'] as const,
  publicLabels: ['labels', 'public'] as const,
  publicPayments: ['payments', 'public'] as const,
  publicPages: ['pages', 'public'] as const,
  publicLayout: ['layout', 'public'] as const,
  publicLinks: ['link-context', 'public'] as const,
  // What the owner sees in the admin panel (read from the GitHub repository, so it is always current)
  adminSettings: ['site-settings', 'admin'] as const,
  allCategories: ['categories', 'all'] as const,
  allProducts: ['products', 'all'] as const,
  allContacts: ['contact-links', 'all'] as const,
  adminLabels: ['labels', 'admin'] as const,
  allPayments: ['payments', 'all'] as const,
  allPages: ['pages', 'all'] as const,
  adminLayout: ['layout', 'admin'] as const,
}

export function useSiteSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: async () => {
      const settings = await api.fetchSiteSettings()
      saveCachedSettings(settings)
      return settings
    },
    // Show the last known name instantly; initialDataUpdatedAt: 0 makes it count as stale, so it still refreshes.
    initialData: loadCachedSettings,
    initialDataUpdatedAt: 0,
  })
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.publicCategories, queryFn: api.fetchPublicCategories })
}

export function usePublicProducts() {
  return useQuery({ queryKey: queryKeys.publicProducts, queryFn: api.fetchPublicProducts })
}

export function useContactLinks() {
  return useQuery({ queryKey: queryKeys.publicContacts, queryFn: api.fetchPublicContactLinks })
}

/** The website texts. Returns 	(key, vars): the owner's text, or the default while it loads. */
export function useLabels() {
  const { data } = useQuery({
    queryKey: queryKeys.publicLabels,
    queryFn: async () => {
      const labels = await api.fetchPublicLabels()
      saveCachedLabels(labels)
      return labels
    },
    initialData: loadCachedLabels,
    initialDataUpdatedAt: 0,
  })
  return useCallback((key: LabelKey, vars?: Record<string, string | number>) => labelText(data, key, vars), [data])
}

export function usePaymentMethods() {
  return useQuery({ queryKey: queryKeys.publicPayments, queryFn: api.fetchPublicPayments })
}

export function usePublicPages() {
  return useQuery({ queryKey: queryKeys.publicPages, queryFn: api.fetchPublicPages })
}

/** The header (menu, announcement) and footer settings. */
export function usePublicLayout() {
  return useQuery({ queryKey: queryKeys.publicLayout, queryFn: api.fetchPublicLayout })
}

/**
 * Turns a stored link target into an address, using what exists now.
 * Returns null while loading or when the target is gone or hidden.
 */
/** How product pages and lists behave (from Admin > Product page). */
export function useShopConfig(): ShopConfig {
  const { data } = usePublicLayout()
  return data?.shop ?? defaultShop()
}

export function useResolveLink() {
  const { data } = useQuery({ queryKey: queryKeys.publicLinks, queryFn: api.fetchPublicLinkContext })
  return useCallback((target: LinkTarget | null | undefined) => (data ? resolveTarget(target, data) : null), [data])
}

export function useAllPages() {
  return useQuery({ queryKey: queryKeys.allPages, queryFn: api.fetchAllPages })
}

export function useAdminLayout() {
  return useQuery({ queryKey: queryKeys.adminLayout, queryFn: api.fetchAdminLayout })
}

/** For the delete window: what else is removed (menu items, footer links, buttons). Empty text = nothing. */
export function useReferenceNote(kind: ReferenceKind, id: string | undefined) {
  const { data } = useQuery({
    queryKey: ['references', kind, id],
    enabled: !!id,
    staleTime: 0,
    queryFn: async () => describeReferences(countReferences(await api.fetchAdminStore(), kind, id!)),
  })
  return id ? (data ?? '') : ''
}

export function useAdminLabels() {
  return useQuery({ queryKey: queryKeys.adminLabels, queryFn: api.fetchAdminLabels })
}

export function useAllPayments() {
  return useQuery({ queryKey: queryKeys.allPayments, queryFn: api.fetchAllPayments })
}

export function useAdminSettings() {
  return useQuery({ queryKey: queryKeys.adminSettings, queryFn: api.fetchAdminSettings })
}

export function useAllCategories() {
  return useQuery({ queryKey: queryKeys.allCategories, queryFn: api.fetchAllCategories })
}

export function useAllProducts() {
  return useQuery({ queryKey: queryKeys.allProducts, queryFn: api.fetchAllProducts })
}

export function useAllContactLinks() {
  return useQuery({ queryKey: queryKeys.allContacts, queryFn: api.fetchAllContactLinks })
}

/** Refresh every cached list that could show the changed data (admin and public). */
export function useInvalidate() {
  const qc = useQueryClient()
  return {
    categories: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['categories'] }),
        qc.invalidateQueries({ queryKey: ['products'] }),
        qc.invalidateQueries({ queryKey: ['pages'] }),
        qc.invalidateQueries({ queryKey: ['layout'] }),
        qc.invalidateQueries({ queryKey: ['link-context'] }),
      ]),
    products: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['products'] }),
        qc.invalidateQueries({ queryKey: ['pages'] }),
        qc.invalidateQueries({ queryKey: ['layout'] }),
        qc.invalidateQueries({ queryKey: ['link-context'] }),
      ]),
    contacts: () => qc.invalidateQueries({ queryKey: ['contact-links'] }),
    settings: () => qc.invalidateQueries({ queryKey: queryKeys.settings }),
    labels: () => qc.invalidateQueries({ queryKey: ['labels'] }),
    pages: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['pages'] }),
        qc.invalidateQueries({ queryKey: ['layout'] }),
        qc.invalidateQueries({ queryKey: ['link-context'] }),
      ]),
    layout: () => Promise.all([qc.invalidateQueries({ queryKey: ['layout'] }), qc.invalidateQueries({ queryKey: ['link-context'] })]),
    payments: () => qc.invalidateQueries({ queryKey: ['payments'] }),
  }
}
