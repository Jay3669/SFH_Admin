import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AppSelect } from '../../components/common/AppSelect'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { Icon } from '../../components/common/Icon/Icon'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { AdminLayout } from '../../layouts/AdminLayout'
import type { AuthUser } from '../../types/auth.types'
import { routes } from '../../app/router/routes'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import {
  getFinancialReport,
  getMenuCategories,
  getMenuItems,
} from './productionService'
import type { MenuCategory, MenuItem } from './production.types'
import type { PaymentMethod } from '../settings/settings.types'
import './productionOperations.css'

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0)
const requestError = (error: unknown) =>
  error instanceof Error ? error.message : 'The report request could not be completed.'

export function SalesReportsPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const { formatDateOnly, getTodayDateKey } = useDateTimeFormat()
  const today = getTodayDateKey()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [categoryId, setCategoryId] = useState('')
  const [menuItemId, setMenuItemId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'all' | PaymentMethod>('all')
  const [paymentStatus, setPaymentStatus] = useState<'all' | 'completed' | 'failed' | 'cancelled'>('all')
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const filteredMenuItems = useMemo(() => menuItems.filter((item) =>
    !categoryId || item.categoryId === categoryId), [menuItems, categoryId])

  const reportQuery = useQuery({
    queryKey: ['financial-report', from, to, categoryId, menuItemId, paymentMethod, paymentStatus],
    queryFn: async () => {
      const response = await getFinancialReport(from, to, {
        categoryId: categoryId || undefined,
        menuItemId: menuItemId || undefined,
        paymentMethod,
        paymentStatus,
      })
      return response.data ?? null
    },
  })
  const report = reportQuery.data
  const loading = reportQuery.isLoading || reportQuery.isFetching
  const displayedError = error || (reportQuery.error ? requestError(reportQuery.error) : '')

  function loadReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    void reportQuery.refetch()
  }

  function resetReportFilters() {
    const defaultDate = getTodayDateKey()
    const alreadyAtDefaults =
      from === defaultDate &&
      to === defaultDate &&
      !categoryId &&
      !menuItemId &&
      paymentMethod === 'all' &&
      paymentStatus === 'all'
    setFrom(defaultDate)
    setTo(defaultDate)
    setCategoryId('')
    setMenuItemId('')
    setPaymentMethod('all')
    setPaymentStatus('all')
    setError('')
    if (alreadyAtDefaults) void reportQuery.refetch()
  }

  useEffect(() => {
    let active = true
    Promise.all([
      getMenuCategories({ page: 1, limit: 100, status: 'all', sort: 'displayOrder', order: 'asc' }),
      getMenuItems(),
    ]).then(([categoryResponse, menuResponse]) => {
      if (!active) return
      setCategories(categoryResponse.data ?? [])
      setMenuItems(menuResponse.data ?? [])
    }).catch((loadError: unknown) => {
      if (active) setError(requestError(loadError))
    })
    return () => { active = false }
  }, [])

  function choosePeriod(period: 'day' | 'week' | 'month' | 'quarter' | 'half' | 'year') {
    const endDate = getTodayDateKey()
    const [year, month, day] = endDate.split('-').map(Number)
    const end = new Date(Date.UTC(year, month - 1, day))
    const start = new Date(end)
    if (period === 'day') start.setUTCDate(end.getUTCDate())
    if (period === 'week') start.setUTCDate(end.getUTCDate() - 6)
    if (period === 'month') start.setUTCDate(1)
    if (period === 'quarter') {
      const quarterStartMonth = Math.floor((month - 1) / 3) * 3
      start.setUTCMonth(quarterStartMonth, 1)
    }
    if (period === 'half') start.setUTCMonth(month <= 6 ? 0 : 6, 1)
    if (period === 'year') start.setUTCMonth(0, 1)
    setFrom(start.toISOString().slice(0, 10))
    setTo(endDate)
  }

  function downloadCsv() {
    if (!report) return
    const rows = [
      ['Section', 'Date', 'Menu item', 'Produced plates', 'Sold plates', 'Remaining', 'Wastage plates', 'Production cost', 'Sales revenue', 'Wastage cost'],
      ...report.menuItems.map((row) => [
        'Menu item', row.date, row.name, row.producedPlates, row.soldPlates, row.remainingPlates,
        row.wastagePlates, row.productionCost, row.salesRevenue, row.wastageCost,
      ]),
      ...report.expenses.map((expense) => [
        'Expense', expense.expenseDate, `${expense.category}: ${expense.description}`, '', '', '', '', expense.amount, '', '',
      ]),
    ]
    const csv = rows.map((row) => row.map((field) => {
      const value = String(field ?? '')
      const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
      return `"${safe.replace(/"/g, '""')}"`
    }).join(',')).join('\r\n')
    const link = document.createElement('a')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.href = url
    link.download = `sales-profit-loss-${from}-${to}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const summary = report?.summary
  const trendMaximum = Math.max(1, ...(report?.daily.map((day) => day.salesRevenue) ?? []))
  const topItems = [...(report?.menuItems.reduce((totals, item) => {
    const current = totals.get(item.menuItemId) || {
      menuItemId: item.menuItemId,
      name: item.name,
      soldPlates: 0,
      salesRevenue: 0,
    }
    current.soldPlates += item.soldPlates
    current.salesRevenue += item.salesRevenue
    totals.set(item.menuItemId, current)
    return totals
  }, new Map<string, { menuItemId: string; name: string; soldPlates: number; salesRevenue: number }>()).values() ?? [])]
    .sort((a, b) => b.soldPlates - a.soldPlates)
    .slice(0, 5)
  const itemMaximum = Math.max(1, ...topItems.map((item) => item.soldPlates))
  const financialMaximum = Math.max(
    1,
    ...(report?.daily.flatMap((day) => [Math.abs(day.netProfit), day.wastageCost]) ?? []),
  )

  return (
    <AdminLayout
      user={user}
      roleLabel={user.role === 'admin' ? 'Administrator' : user.role[0].toUpperCase() + user.role.slice(1)}
      sectionTitle="Sales & Reports"
      onLogout={onLogout}
    >
      <main className="operations-page">
        <header className="operations-heading">
          <div><p className="eyebrow">BUSINESS PERFORMANCE</p><h1>Sales & Reports</h1>
            <p>Review production costs, completed sales, wastage, operating expenses and profit/loss.</p></div>
        </header>
        {displayedError && <AutoDismissMessage message={displayedError}><div className="operations-alert operations-alert-error" role="alert">{displayedError}</div></AutoDismissMessage>}
        {notice && <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}

        <section className="operations-panel">
          <div className="operations-period-shortcuts" aria-label="Report period shortcuts">
            {([
              ['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['quarter', 'Quarterly'],
              ['half', 'Half-year'], ['year', 'Yearly'],
            ] as const).map(([period, label]) => <button key={period} type="button" className="sfh-button sfh-button-secondary" onClick={() => choosePeriod(period)}>{label}</button>)}
          </div>
          <form className="operations-filters" onSubmit={(event) => void loadReport(event)}>
            <AppDatePicker label="From" value={from} onChange={setFrom} required />
            <AppDatePicker label="To" value={to} onChange={setTo} required />
            <label>Menu category
              <AppSelect
                value={categoryId}
                displayEmpty
                onChange={(event) => {
                  setCategoryId(event.target.value)
                  setMenuItemId('')
                }}
                options={[
                  { value: '', label: 'All categories' },
                  ...categories.map((category) => ({ value: category.id, label: category.name })),
                ]}
              />
            </label>
            <label>Menu item
              <AppSelect
                value={menuItemId}
                displayEmpty
                onChange={(event) => setMenuItemId(event.target.value)}
                options={[
                  { value: '', label: 'All items' },
                  ...filteredMenuItems.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            </label>
            <label>Payment method
              <AppSelect
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)}
                options={[
                  { value: 'all', label: 'All methods' },
                  { value: 'cash', label: 'Cash' },
                  { value: 'upi', label: 'UPI' },
                  { value: 'card', label: 'Card' },
                  { value: 'split', label: 'Split' },
                ]}
              />
            </label>
            <label>Payment status
              <AppSelect
                value={paymentStatus}
                onChange={(event) => setPaymentStatus(event.target.value as typeof paymentStatus)}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'failed', label: 'Failed' },
                  { value: 'cancelled', label: 'Cancelled' },
                ]}
              />
            </label>
            <button className="sfh-button" disabled={loading}>{loading ? 'Loading…' : 'Apply filters'}</button>
            <button type="button" className="sfh-button sfh-button-secondary" onClick={resetReportFilters}>
              <Icon name="reset" size={14} /> Reset filters
            </button>
            <button type="button" className="sfh-button sfh-button-secondary" onClick={downloadCsv} disabled={!report}>Export for Excel (CSV)</button>
            <button type="button" className="sfh-button sfh-button-secondary" onClick={() => window.print()} disabled={!report}>Print / Save PDF</button>
          </form>
        </section>

        {loading && <ApiLoadingIndicator label="Loading financial report…" compact />}
        {report && summary && <>
          <section className="operations-metrics operations-metrics-wide">
            <Metric label="Production cost" value={money(summary.totalProductionCost)} />
            <Metric label="Expected revenue" value={money(summary.totalExpectedRevenue)} />
            <Metric label="Actual sales" value={money(summary.totalSalesRevenue)} />
            <Metric label="Produced plates" value={String(summary.totalProducedPlates)} />
            <Metric label="Sold plates" value={String(summary.totalSoldPlates)} />
            <Metric label="Available plates" value={String(summary.availablePlates)} />
            <Metric label="Wastage plates" value={String(summary.totalWastagePlates)} />
            <Metric label="Wastage cost" value={money(summary.totalWastageCost)} />
            <Metric label="Gross profit" value={money(summary.grossProfit)} />
            <Metric label="Operating expenses" value={money(summary.operatingExpenses)} />
            <Metric label="Net profit" value={money(summary.netProfit)} />
            <Metric label="Net loss" value={money(summary.netLoss)} />
          </section>

          <div className="operations-columns">
            <section className="operations-panel">
              <div className="operations-panel-heading"><div><h2>Revenue and production cost</h2><p>Daily trend within the selected period.</p></div></div>
              <div className="operations-bar-chart">
                {report.daily.map((day, index) => <div className="operations-bar-column" key={`${day.date}:${index}`} title={`${formatDateOnly(day.date)}: sales ${money(day.salesRevenue)}, cost ${money(day.productionCost)}`}>
                  <div className="operations-bar-pair">
                    <span className="operations-bar operations-bar-revenue" style={{ height: `${Math.max(3, day.salesRevenue / trendMaximum * 150)}px` }} />
                    <span className="operations-bar operations-bar-cost" style={{ height: `${Math.max(3, day.productionCost / trendMaximum * 150)}px` }} />
                  </div><small>{formatDateOnly(day.date)}</small>
                </div>)}
                {report.daily.length === 0 && <p className="operations-empty">No activity in this period.</p>}
              </div>
              <div className="operations-chart-legend"><span>Sales revenue</span><span>Production cost</span></div>
            </section>
            <section className="operations-panel">
              <div className="operations-panel-heading"><div><h2>Profit/loss and wastage trend</h2><p>Net profit includes operating expenses; wastage remains part of production cost.</p></div></div>
              <div className="operations-bar-chart">
                {report.daily.map((day, index) => <div className="operations-bar-column" key={`profit-${day.date}:${index}`} title={`${formatDateOnly(day.date)}: net ${money(day.netProfit)}, wastage ${money(day.wastageCost)}`}>
                  <div className="operations-bar-pair">
                    <span className={`operations-bar ${day.netProfit < 0 ? 'operations-bar-loss' : 'operations-bar-profit'}`} style={{ height: `${Math.max(3, Math.abs(day.netProfit) / financialMaximum * 150)}px` }} />
                    <span className="operations-bar operations-bar-wastage" style={{ height: `${Math.max(3, day.wastageCost / financialMaximum * 150)}px` }} />
                  </div><small>{formatDateOnly(day.date)}</small>
                </div>)}
                {report.daily.length === 0 && <p className="operations-empty">No activity in this period.</p>}
              </div>
              <div className="operations-chart-legend"><span className="legend-profit">Net profit / loss</span><span className="legend-wastage">Wastage cost</span></div>
            </section>
            <section className="operations-panel">
              <div className="operations-panel-heading"><div><h2>Best-selling menu items</h2><p>Completed plates sold in the selected period.</p></div></div>
              <div className="operations-rank-list">{topItems.map((item) => <div className="operations-rank" key={item.menuItemId}>
                <div><strong>{item.name}</strong><span>{item.soldPlates} sold · {money(item.salesRevenue)}</span></div>
                <i style={{ width: `${item.soldPlates / itemMaximum * 100}%` }} />
              </div>)}
                {topItems.length === 0 && <p className="operations-empty">No completed sales in this period.</p>}
              </div>
            </section>
          </div>

          <section className="operations-panel">
            <div className="operations-panel-heading"><div><h2>Item-wise production and sales</h2><p>Wastage is already included in production cost and is not subtracted twice from profit.</p></div></div>
            <div className="operations-table-wrap"><table className="sfh-table">
              <thead><tr><th>Date</th><th>Menu item</th><th>Produced</th><th>Sold</th><th>Remaining</th><th>Wastage</th><th>Production cost</th><th>Sales</th><th>Wastage cost</th></tr></thead>
              <tbody>{report.menuItems.map((item, index) => <tr key={`${item.date}-${item.menuItemId}:${index}`}>
                <td>{formatDateOnly(item.date)}</td><td>{item.name}</td><td>{item.producedPlates}</td><td>{item.soldPlates}</td>
                <td>{item.remainingPlates}</td><td>{item.wastagePlates}</td><td>{money(item.productionCost)}</td>
                <td>{money(item.salesRevenue)}</td><td>{money(item.wastageCost)}</td>
              </tr>)}</tbody>
            </table></div>
            <div className="operations-table-wrap operations-status-table"><table className="sfh-table">
              <thead><tr><th>Payment status</th><th>Bills</th><th>Sales amount</th></tr></thead>
              <tbody>{Object.entries(report.paymentStatuses).map(([status, total]) => <tr key={status}>
                <td>{status}</td><td>{total.bills}</td><td>{money(total.amount)}</td>
              </tr>)}</tbody>
            </table></div>
          </section>

          <div className="operations-columns">
            <section className="operations-panel">
              <div className="operations-panel-heading"><div><h2>Payment summary</h2><p>Only completed cashier-confirmed bills count as sales.</p></div></div>
              <div className="operations-table-wrap"><table className="sfh-table">
                <thead><tr><th>Payment method</th><th>Bills</th><th>Collected total</th></tr></thead>
                <tbody>{Object.entries(report.paymentMethods).map(([method, total]) => <tr key={method}>
                  <td>{method.toUpperCase()}</td><td>{total.bills}</td><td>{money(total.amount)}</td>
                </tr>)}</tbody>
              </table></div>
              <div className="operations-table-wrap operations-status-table"><table className="sfh-table">
                <thead><tr><th>Tender</th><th>Bills using tender</th><th>Amount by tender</th></tr></thead>
                <tbody>{Object.entries(report.paymentTenders).map(([method, total]) => <tr key={method}>
                  <td>{method.toUpperCase()}</td><td>{total.bills}</td><td>{money(total.amount)}</td>
                </tr>)}</tbody>
              </table></div>
            </section>
            <section className="operations-panel">
              <div className="operations-panel-heading">
                <div><h2>Operating expenses</h2><p>Rent, electricity, wages, gas, maintenance and other costs.</p></div>
                <Link className="sfh-button" to={routes.expenses}>Manage expenses</Link>
              </div>
              <div className="operations-expense-list">{report.expenses.map((expense) => <div key={expense.id}>
                <span><strong>{expense.category}</strong><small>{formatDateOnly(expense.expenseDate)} · {expense.description}</small></span><b>{money(Number(expense.amount))}</b>
              </div>)}
                {report.expenses.length === 0 && <p className="operations-empty">No operating expenses recorded for this period.</p>}
              </div>
            </section>
          </div>
        </>}
      </main>
    </AdminLayout>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <article className="operations-metric"><span>{label}</span><strong>{value}</strong></article>
}
