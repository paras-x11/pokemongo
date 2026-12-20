import { lazy, Suspense, type ComponentType } from 'react'
import { Outlet, Route, Routes, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ScrollManager } from '@/components/ScrollManager'
import { AuthProvider } from '@/auth/AuthProvider'
import { RequireOwner } from '@/auth/RequireOwner'
import { ContactDialogProvider } from '@/components/ContactDialog'
import { ADMIN_SEGMENT } from '@/lib/admin-path'
import { isFramed } from '@/lib/frame-guard'
import { SiteLayout } from '@/components/layout/SiteLayout'
import { Spinner } from '@/components/ui/misc'
import { CategoryPage } from '@/pages/CategoryPage'
import { CustomPage } from '@/pages/CustomPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundContent, NotFoundPage } from '@/pages/NotFoundPage'
import { ProductPage } from '@/pages/ProductPage'
import { ProductsPage } from '@/pages/ProductsPage'

// The admin panel is loaded only when someone opens /admin, keeping the public site fast.
const named = <T, K extends keyof T>(p: Promise<T>, key: K) =>
  p.then((m) => ({ default: m[key] as ComponentType }))
const LoginPage = lazy(() => named(import('@/pages/admin/LoginPage'), 'LoginPage'))
const AdminLayout = lazy(() => named(import('@/pages/admin/AdminLayout'), 'AdminLayout'))
const BackupPage = lazy(() => named(import('@/pages/admin/BackupPage'), 'BackupPage'))
const DashboardPage = lazy(() => named(import('@/pages/admin/DashboardPage'), 'DashboardPage'))
const ProductsAdminPage = lazy(() => named(import('@/pages/admin/ProductsAdminPage'), 'ProductsAdminPage'))
const ProductEditPage = lazy(() => named(import('@/pages/admin/ProductEditPage'), 'ProductEditPage'))
const CategoriesPage = lazy(() => named(import('@/pages/admin/CategoriesPage'), 'CategoriesPage'))
const ContactsPage = lazy(() => named(import('@/pages/admin/ContactsPage'), 'ContactsPage'))
const SettingsPage = lazy(() => named(import('@/pages/admin/SettingsPage'), 'SettingsPage'))
const PaymentsPage = lazy(() => named(import('@/pages/admin/PaymentsPage'), 'PaymentsPage'))
const TextsPage = lazy(() => named(import('@/pages/admin/TextsPage'), 'TextsPage'))
const PagesPage = lazy(() => named(import('@/pages/admin/PagesPage'), 'PagesPage'))
const PageEditPage = lazy(() => named(import('@/pages/admin/PageEditPage'), 'PageEditPage'))
const MenuPage = lazy(() => named(import('@/pages/admin/MenuPage'), 'MenuPage'))
const FooterPage = lazy(() => named(import('@/pages/admin/FooterPage'), 'FooterPage'))
const ShopPage = lazy(() => named(import('@/pages/admin/ShopPage'), 'ShopPage'))

function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <Spinner className="size-8 text-primary" />
    </div>
  )
}

function AdminRoot() {
  // The admin panel must never run inside a frame on another site (clickjacking).
  if (isFramed()) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <p className="max-w-sm text-sm text-muted-foreground">
          For your safety the admin panel cannot be shown inside another page. Open it directly in the browser.
        </p>
      </div>
    )
  }
  return (
    <AuthProvider>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </AuthProvider>
  )
}

function PublicRoot() {
  return (
    <ContactDialogProvider>
      <SiteLayout />
    </ContactDialogProvider>
  )
}

export function AppRoutes() {
  const { key } = useLocation()
  return (
    <ErrorBoundary resetKey={key}>
      <ScrollManager />
      <RouteTable />
    </ErrorBoundary>
  )
}

function RouteTable() {
  return (
    <Routes>
      <Route element={<PublicRoot />}>
        <Route index element={<HomePage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="c/:slug" element={<CategoryPage />} />
        <Route path="p/:slug" element={<ProductPage />} />
        <Route path=":slug" element={<CustomPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* With a custom admin address, the old default address is not matched here and shows "Page not found". */}
      <Route path={ADMIN_SEGMENT} element={<AdminRoot />}>
        <Route path="login" element={<LoginPage />} />
        <Route element={<RequireOwner />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="backup" element={<BackupPage />} />
            <Route path="products" element={<ProductsAdminPage />} />
            <Route path="products/new" element={<ProductEditPage />} />
            <Route path="products/:id" element={<ProductEditPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="contacts" element={<ContactsPage />} />
            <Route path="pages" element={<PagesPage />} />
            <Route path="pages/:id" element={<PageEditPage />} />
            <Route path="menu" element={<MenuPage />} />
            <Route path="footer" element={<FooterPage />} />
            <Route path="shop" element={<ShopPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="texts" element={<TextsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundContent title="Admin page not found" />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}
