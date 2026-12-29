import type { UserRole } from '../../types/auth.types'

export const routes = {
  login: '/',
  adminDashboard: '/admin/dashboard',
  stockManagement: '/admin/stock',
  menuManagement: '/admin/production',
  recipeManagement: '/admin/recipes',
  dailyProduction: '/admin/daily-production',
  billingPos: '/admin/pos',
  customerOrders: '/admin/customer-orders',
  homeBanners: '/admin/home-banners',
  promotions: '/admin/promotions',
  billHistory: '/admin/production/bills',
  salesReports: '/admin/sales-reports',
  reports: '/admin/reports',
  branchInvestmentReport: '/admin/reports/branch-investment',
  cashDrawerReport: '/admin/reports/cash-drawer',
  cashDrawer: '/admin/cash-drawer',
  staffManagement: '/admin/staff',
  branchManagement: '/admin/branches',
  expenses: '/admin/expenses',
  staffList: '/admin/staff/list',
  staffDrafts: '/admin/staff/drafts',
  staffCreate: '/admin/staff/create',
  staffRoles: '/admin/staff/roles',
  staffReports: '/admin/staff/reports',
  staffAttendance: '/admin/staff/attendance',
  staffProfile: '/admin/staff/:staffId',
  staffEdit: '/admin/staff/:staffId/edit',
  settings: '/admin/settings',
  staffDashboard: '/staff/dashboard',
  customerDashboard: '/customer/dashboard',
} as const

export const staffRoles: UserRole[] = ['manager', 'cashier', 'employee']

export function dashboardPath(role: UserRole) {
  if (role === 'admin') return routes.adminDashboard
  if (role === 'customer') return routes.customerDashboard
  return routes.staffDashboard
}
