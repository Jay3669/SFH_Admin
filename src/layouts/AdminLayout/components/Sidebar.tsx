import { Logo } from '../../../components/common/Logo/Logo'
import { NavLink } from 'react-router-dom'
import type { UserRole } from '../../../types/auth.types'
import { dashboardPath, routes } from '../../../app/router/routes'
import {
    Banknote,
    BarChart3,
    BadgePercent,
    Boxes,
    Building2,
    ChefHat,
    ClipboardList,
    CookingPot,
    LayoutDashboard,
    Image,
    ReceiptText,
    Settings,
    ShoppingCart,
    Utensils,
    Users,
    X,
} from 'lucide-react'
import { IconButton } from '@mui/material'

export function Sidebar({
    userRole,
    permissions,
    isOpen,
    isCollapsed,
    onNavigate,
    onClose,
}: {
    userRole: UserRole
    permissions: string[]
    isOpen: boolean
    isCollapsed: boolean
    onNavigate: () => void
    onClose: () => void
}) {
    const can = (permission: string) =>
        userRole === 'admin' || permissions.includes(permission)
    const hasAny = (items: string[]) => userRole === 'admin' || items.some(can)

    return (
        <aside className={`dashboard-sidebar${isOpen ? ' dashboard-sidebar-open' : ''}${isCollapsed ? ' dashboard-sidebar-collapsed' : ''}`}>
            <div className="sidebar-top-row">
                <Logo />
                <IconButton className="sidebar-close" aria-label="Close navigation" onClick={onClose}>
                    <X size={19} />
                </IconButton>
            </div>
            <nav id="workspace-navigation" className="sidebar-navigation" aria-label="Main navigation" onClick={onNavigate}>
                <div className="sidebar-label">WORKSPACE</div>
                <NavLink
                    className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                    to={dashboardPath(userRole)}
                    title="Overview"
                >
                    <LayoutDashboard size={18} className="side-icon" aria-hidden="true" /> Overview
                </NavLink>
                {can('stock:read') && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.stockManagement}
                        title="Stock management"
                    >
                        <Boxes size={18} className="side-icon" aria-hidden="true" /> Stock management
                    </NavLink>
                )}
                {hasAny(['menu:read', 'menu:create', 'menu:update']) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.menuManagement}
                        title="Menu Management"
                    >
                        <Utensils size={18} className="side-icon" aria-hidden="true" /> Menu Management
                    </NavLink>
                )}
                {hasAny(['recipes:read', 'recipes:create', 'recipes:update']) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.recipeManagement}
                        title="Recipes"
                    >
                        <ChefHat size={18} className="side-icon" aria-hidden="true" /> Recipes
                    </NavLink>
                )}
                {hasAny(['production:read', 'production:create', 'production:preview']) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.dailyProduction}
                        title="Daily Production"
                    >
                        <CookingPot size={18} className="side-icon" aria-hidden="true" /> Daily Production
                    </NavLink>
                )}
                {hasAny(['production:pos:read', 'production:pos:checkout']) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.billingPos}
                        title="Billing & POS"
                    >
                        <ShoppingCart size={18} className="side-icon" aria-hidden="true" /> Billing & POS
                    </NavLink>
                )}
                {(userRole === 'admin' || (userRole === 'manager' && can('production:pos:read'))) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.customerOrders}
                        title="Customer orders"
                    >
                        <ClipboardList size={18} className="side-icon" aria-hidden="true" /> Customer orders
                    </NavLink>
                )}
                {(userRole === 'admin' || (userRole === 'manager' && can('production:pos:read'))) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.billHistory}
                        title="Bill history"
                    >
                        <ReceiptText size={17} className="side-icon" /> Bill history
                    </NavLink>
                )}
                {can('expenses:read') && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.expenses}
                        title="Daily expenses"
                    >
                        <ReceiptText size={17} className="side-icon" /> Daily expenses
                    </NavLink>
                )}
                {hasAny(['production:pos:read', 'production:pos:checkout']) && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.cashDrawer}
                        title="Cash Drawer Management"
                    >
                        <Banknote size={17} className="side-icon" /> Cash Drawer Management
                    </NavLink>
                )}
                {userRole === 'admin' ? (
                    <div className="sidebar-report-group">
                        <NavLink
                            className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                            to={routes.reports}
                            title="Reports"
                        >
                            <BarChart3 size={18} className="side-icon" aria-hidden="true" /> Reports
                        </NavLink>
                    </div>
                ) : can('production:reports:read') && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.salesReports}
                        title="Reports"
                    >
                        <BarChart3 size={18} className="side-icon" aria-hidden="true" /> Reports
                    </NavLink>
                )}
                {userRole === 'admin' && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.branchManagement}
                        title="Branch management"
                    >
                        <Building2 size={17} className="side-icon" /> Branch management
                    </NavLink>
                )}
                {userRole === 'admin' && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.homeBanners}
                        title="Home banners"
                    >
                        <Image size={18} className="side-icon" aria-hidden="true" /> Home banners
                    </NavLink>
                )}
                {userRole === 'admin' && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.promotions}
                        title="Promotional campaigns"
                    >
                        <BadgePercent size={18} className="side-icon" aria-hidden="true" /> Promotions
                    </NavLink>
                )}
                {userRole !== 'admin' && can('team:read') && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.staffAttendance}
                        title="Staff attendance"
                    >
                        <Users size={17} className="side-icon" /> Staff attendance
                    </NavLink>
                )}
                {userRole === 'admin' && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.staffManagement}
                        title="Staff management"
                    >
                        <Users size={17} className="side-icon" /> Staff management
                    </NavLink>
                )}
                {userRole === 'admin' && (
                    <NavLink
                        className={({ isActive }) => `side-link${isActive ? ' side-link-active' : ''}`}
                        to={routes.settings}
                        title="Settings"
                    >
                        <Settings size={18} className="side-icon" aria-hidden="true" /> Settings
                    </NavLink>
                )}
            </nav>
            <div className="sidebar-foot"><span className="status-dot" /><span>Signed in securely</span></div>
        </aside>
    )
}
