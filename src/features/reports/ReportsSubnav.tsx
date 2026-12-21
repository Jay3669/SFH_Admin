import { NavLink } from 'react-router-dom'
import { Banknote, BarChart3, CircleDollarSign } from 'lucide-react'
import { routes } from '../../app/router/routes'
import './reportsSubnav.css'

const reportLinks = [
  { id: 'performance', label: 'Performance reports', path: routes.reports, icon: BarChart3, end: true },
  { id: 'branch-investment', label: 'Branch investment', path: routes.branchInvestmentReport, icon: CircleDollarSign, end: false },
  { id: 'cash-drawer', label: 'Cash drawer report', path: routes.cashDrawerReport, icon: Banknote, end: false },
]

export function ReportsSubnav({ active }: { active: 'performance' | 'branch-investment' | 'cash-drawer' }) {
  return (
    <nav className="reports-subnav" aria-label="Reports sections">
      <p className="reports-subnav-label">REPORTS</p>
      {reportLinks.map(({ id, label, path, icon: ReportIcon, end }) => (
        <NavLink
          key={id}
          to={path}
          end={end}
          className={`reports-subnav-link${active === id ? ' active' : ''}`}
          aria-current={active === id ? 'page' : undefined}
        >
          <span className="reports-subnav-icon" aria-hidden="true"><ReportIcon size={17} /></span>
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
