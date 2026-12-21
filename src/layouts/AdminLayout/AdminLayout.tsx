import { useEffect, useState, type ReactNode } from 'react'
import type { AuthUser } from '../../types/auth.types'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'

export function AdminLayout({
  user,
  roleLabel,
  sectionTitle,
  onLogout,
  children,
}: {
  user: AuthUser
  roleLabel: string
  sectionTitle?: string
  onLogout: () => void
  children: ReactNode
}) {
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const toggleNavigation = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setSidebarCollapsed((collapsed) => !collapsed)
      return
    }
    setNavigationOpen((open) => !open)
  }

  useEffect(() => {
    if (!navigationOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavigationOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [navigationOpen])

  return (
    <main className={`dashboard${sidebarCollapsed ? ' dashboard-sidebar-collapsed' : ''}`}>
      {navigationOpen && (
        <button
          className="dashboard-sidebar-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={() => setNavigationOpen(false)}
        />
      )}
      <Sidebar
        userRole={user.role}
        permissions={user.permissions}
        isOpen={navigationOpen}
        isCollapsed={sidebarCollapsed}
        onNavigate={() => setNavigationOpen(false)}
        onClose={() => setNavigationOpen(false)}
      />
      <section className="dashboard-content">
        <Header
          user={user}
          roleLabel={roleLabel}
          sectionTitle={sectionTitle}
          onLogout={onLogout}
          navigationOpen={navigationOpen}
          sidebarCollapsed={sidebarCollapsed}
          onToggleNavigation={toggleNavigation}
        />
        {children}
      </section>
    </main>
  )
}
