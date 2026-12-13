import type { ReactElement, ReactNode } from 'react'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AuthContext, type AuthContextValue } from '@/auth/AuthProvider'
import { ContactDialogProvider } from '@/components/ContactDialog'
import { queryKeys } from '@/hooks/queries'
import { defaultHomePage } from '@/lib/blocks'
import { defaultFooter, defaultHeader, defaultShop } from '@/lib/links'
import type { Category, ContactLink, FooterConfig, HeaderConfig, Page, PaymentMethod, Product, ShopConfig, SiteSettings } from '@/lib/types'

export const settingsFixture: SiteSettings = {
  id: 1,
  site_name: 'Test Store',
  tagline: 'Nice things',
  logo_url: null,
  banner_url: null,
  banner_title: 'Welcome',
  banner_subtitle: 'Browse our things',
  currency_code: 'INR',
  footer_text: '',
  updated_at: '2026-01-01T00:00:00Z',
}

export function makeCategory(over: Partial<Category> = {}): Category {
  return {
    id: 'cat-1',
    name: 'Accessories',
    slug: 'accessories',
    description: '',
    image_url: null,
    sort_order: 1,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...over,
  }
}

export function makeProduct(over: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    category_id: 'cat-1',
    name: 'Leather Watch',
    slug: 'leather-watch',
    description: 'A classic watch',
    images: ['https://example.com/watch.webp'],
    price_type: 'static',
    price: 2499,
    is_active: true,
    is_featured: false,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...over,
  }
}

export function makeLink(over: Partial<ContactLink> = {}): ContactLink {
  return {
    id: 'l-1',
    platform: 'instagram',
    label: 'Message on Instagram',
    value: 'my.store',
    sort_order: 1,
    is_active: true,
    is_primary: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...over,
  }
}

export const ownerFixture = { login: 'owner', name: 'The Owner', avatarUrl: 'https://avatars.example/owner.png' }

/** A signed-in owner by default. Pass `session: null` for a signed-out visitor. */
export function makeAuth(over: Partial<AuthContextValue> = {}): AuthContextValue {
  const session = over.session === undefined ? ownerFixture : over.session
  return {
    session,
    role: session ? 'owner' : null,
    repo: session ? { owner: 'owner', name: 'my-store', branch: 'main' } : null,
    loading: false,
    mode: session ? 'github' : null,
    signIn: async () => {},
    signInLocal: async () => {},
    signOut: () => {},
    ...over,
  }
}

export interface RenderOptions {
  route?: string
  auth?: AuthContextValue
  /** Pre-filled query cache so components render without any network calls. */
  data?: {
    settings?: SiteSettings | null | 'pending'
    categories?: Category[]
    products?: Product[]
    contacts?: ContactLink[]
    allCategories?: Category[]
    allProducts?: Product[]
    allContacts?: ContactLink[]
    adminSettings?: SiteSettings
    labels?: Record<string, string>
    payments?: PaymentMethod[]
    allPayments?: PaymentMethod[]
    pages?: Page[]
    allPages?: Page[]
    layout?: { header: HeaderConfig; footer: FooterConfig; shop?: ShopConfig }
  }
}

export function createTestQueryClient(data: RenderOptions['data'] = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  })
  // Every query gets data up front, so no test ever calls the network.
  // (Tests that pass `settings: 'pending'` leave settings unloaded and must mock the API.)
  if (data.settings !== 'pending') {
    qc.setQueryData(queryKeys.settings, data.settings === undefined ? settingsFixture : data.settings)
  }
  qc.setQueryData(queryKeys.adminSettings, data.adminSettings ?? (data.settings && data.settings !== 'pending' ? data.settings : settingsFixture))
  qc.setQueryData(queryKeys.publicCategories, data.categories ?? [])
  qc.setQueryData(queryKeys.publicProducts, data.products ?? [])
  qc.setQueryData(queryKeys.publicContacts, data.contacts ?? [])
  qc.setQueryData(queryKeys.allCategories, data.allCategories ?? data.categories ?? [])
  qc.setQueryData(queryKeys.allProducts, data.allProducts ?? data.products ?? [])
  qc.setQueryData(queryKeys.allContacts, data.allContacts ?? data.contacts ?? [])
  qc.setQueryData(queryKeys.publicLabels, data.labels ?? {})
  qc.setQueryData(queryKeys.adminLabels, data.labels ?? {})
  qc.setQueryData(queryKeys.publicPayments, data.payments ?? [])
  qc.setQueryData(queryKeys.allPayments, data.allPayments ?? data.payments ?? [])
  const pages = data.pages ?? [defaultHomePage({ settings: data.settings && data.settings !== 'pending' ? data.settings : settingsFixture })]
  qc.setQueryData(queryKeys.publicPages, pages)
  qc.setQueryData(queryKeys.allPages, data.allPages ?? pages)
  const layout = { header: defaultHeader(data.categories ?? []), footer: defaultFooter(), shop: defaultShop(), ...data.layout }
  qc.setQueryData(queryKeys.publicLayout, layout)
  qc.setQueryData(queryKeys.adminLayout, layout)
  qc.setQueryData(queryKeys.publicLinks, { categories: data.categories ?? [], products: data.products ?? [], pages })
  return qc
}

export function renderWithProviders(ui: ReactElement, { route = '/', auth, data }: RenderOptions = {}) {
  const queryClient = createTestQueryClient(data)
  function Wrapper({ children }: { children: ReactNode }) {
    const inner = (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <ContactDialogProvider>{children}</ContactDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>
    )
    return auth ? <AuthContext.Provider value={auth}>{inner}</AuthContext.Provider> : inner
  }
  return { queryClient, ...render(ui, { wrapper: Wrapper }) }
}
