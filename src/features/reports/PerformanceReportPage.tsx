import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import type { AuthUser } from '../../types/auth.types'
import { ReportsSubnav } from './ReportsSubnav'
import { getFinancialReport } from '../production/productionService'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import { getActiveBranchId } from '../../services/storage/branchStorage'
import './performanceReport.css'

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly' | 'custom'
const money = (value: number | string | null | undefined) => value === null || value === undefined
  ? 'Not closed'
  : new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The performance report could not be loaded.'

const periodOptions: Array<{ value: Exclude<ReportPeriod, 'custom'>; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half-yearly', label: 'Half-yearly' },
  { value: 'yearly', label: 'Yearly' },
]

function csvCell(value: number | string) {
  const text = String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

export function PerformanceReportPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const { formatDateOnly, getTodayDateKey } = useDateTimeFormat()
  const today = getTodayDateKey()
  const activeBranchId = getActiveBranchId() ?? ''
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [period, setPeriod] = useState<ReportPeriod>('daily')
  const reportQuery = useQuery({
    queryKey: ['performance-ledger-report', activeBranchId, from, to],
    queryFn: async () => {
      const [allPayments, completedPayments] = await Promise.all([
        getFinancialReport(from, to, { paymentStatus: 'all' }),
        getFinancialReport(from, to, { paymentStatus: 'completed' }),
      ])
      if (!allPayments.data || !completedPayments.data) throw new Error('The server returned an incomplete performance report.')
      return { allPayments: allPayments.data, completedPayments: completedPayments.data }
    },
  })
  const report = reportQuery.data?.allPayments
  const financialReport = reportQuery.data?.completedPayments
  const reportError = reportQuery.error ? errorText(reportQuery.error) : ''

  function choosePeriod(selectedPeriod: Exclude<ReportPeriod, 'custom'>) {
    const [year, month, day] = today.split('-').map(Number)
    const end = new Date(Date.UTC(year, month - 1, day))
    const start = new Date(end)
    if (selectedPeriod === 'weekly') start.setUTCDate(end.getUTCDate() - 6)
    if (selectedPeriod === 'monthly') start.setUTCDate(1)
    if (selectedPeriod === 'quarterly') start.setUTCMonth(Math.floor((month - 1) / 3) * 3, 1)
    if (selectedPeriod === 'half-yearly') start.setUTCMonth(month <= 6 ? 0 : 6, 1)
    if (selectedPeriod === 'yearly') start.setUTCMonth(0, 1)
    setFrom(start.toISOString().slice(0, 10))
    setTo(today)
    setPeriod(selectedPeriod)
  }

  function downloadLedgerCsv() {
    if (!report || !financialReport) return
    const rows = [
      ['Date', 'Sales', 'Production cost', 'Approved expenses', 'Gross profit', 'Net profit', 'Net loss'],
      ...financialReport.daily.map((day) => [
        day.date,
        day.salesRevenue,
        day.productionCost,
        day.operatingExpenses,
        day.grossProfit,
        Math.max(0, day.netProfit),
        Math.max(0, -day.netProfit),
      ]),
      [
        'TOTAL',
        financialReport.summary.totalSalesRevenue,
        financialReport.summary.totalProductionCost,
        financialReport.summary.operatingExpenses,
        financialReport.summary.grossProfit,
        financialReport.summary.netProfit,
        financialReport.summary.netLoss,
      ],
    ]
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
    const link = document.createElement('a')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.href = url
    link.download = `branch-ledger-${from}-${to}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const metrics = report && financialReport ? [
    { label: 'Sales', value: money(financialReport.summary.totalSalesRevenue) },
    { label: 'Production cost', value: money(financialReport.summary.totalProductionCost) },
    { label: 'Gross profit', value: money(financialReport.summary.grossProfit) },
    { label: 'Approved expenses', value: money(financialReport.summary.operatingExpenses) },
    { label: 'Net profit', value: money(financialReport.summary.netProfit) },
    { label: 'Net loss', value: money(financialReport.summary.netLoss) },
    { label: 'Stock purchases', value: money(report.summary.totalPurchases), note: 'Cash flow only; not deducted again from profit' },
    { label: 'Expenses paid', value: money(report.summary.expensePaidAmount) },
    { label: 'Expense balance due', value: money(report.summary.expenseOutstandingAmount) },
    { label: 'Expense cash outflow', value: money(report.summary.expenseCashOutflow) },
    { label: 'Payments received', value: money(report.summary.paymentsReceived) },
    { label: 'Payments pending', value: money(report.summary.paymentsPending), note: 'Includes unsettled bill corrections' },
    { label: 'Refunds pending', value: money(report.summary.refundsPending), note: 'Unsettled bill corrections' },
    { label: 'Tax summary', value: money(financialReport.summary.taxCollected) },
    { label: 'Cash transactions', value: money(financialReport.summary.cashTransactions) },
    { label: 'UPI transactions', value: money(financialReport.summary.upiTransactions) },
    { label: 'Discounts', value: money(financialReport.summary.totalDiscounts) },
    { label: 'Wastage costs', value: money(report.summary.totalWastageCost) },
    { label: 'Closing balance', value: money(report.summary.closingBalance) },
  ] : []

  return (
    <AdminLayout user={user} roleLabel="Administrator" sectionTitle="Performance Report" onLogout={onLogout}>
      <main className="operations-page">
        <header className="operations-heading">
          <div>
            <p className="eyebrow">BRANCH-WISE LEDGER</p>
            <h1>Performance &amp; Ledger Report</h1>
            <p>Review sales, production costs, approved expenses and net profit or loss for the branch selected in the top navigation.</p>
          </div>
        </header>

        <div className="reports-page-layout">
          <ReportsSubnav active="performance" />
          <div className="reports-page-content">
          {reportError && <AutoDismissMessage message={reportError}><div className="operations-alert operations-alert-error" role="alert">{reportError}</div></AutoDismissMessage>}
          <section className="operations-panel performance-report-filter">
          <div className="performance-report-periods" aria-label="Ledger report periods">
            {periodOptions.map((option) => (
              <button
                className={`sfh-button${period === option.value ? '' : ' sfh-button-secondary'}`}
                type="button"
                key={option.value}
                aria-pressed={period === option.value}
                onClick={() => choosePeriod(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <AppDatePicker label="From" value={from} onChange={(value) => { setFrom(value); setPeriod('custom') }} />
          <AppDatePicker label="To" value={to} onChange={(value) => { setTo(value); setPeriod('custom') }} />
          <button className="sfh-button sfh-button-secondary" type="button" disabled={!report} onClick={downloadLedgerCsv}>Export ledger CSV</button>
          <button className="sfh-button sfh-button-secondary" type="button" disabled={!report} onClick={() => window.print()}>Print / Save PDF</button>
          {reportQuery.isFetching && <ApiLoadingIndicator label="Loading report…" compact />}
          </section>

        {report && financialReport && (
          <>
            <section className="operations-metrics operations-metrics-wide performance-report-metrics" aria-label="Ledger summary metrics">
              {metrics.map((metric) => (
                <article className="operations-metric" key={metric.label}>
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                  {metric.note && <small>{metric.note}</small>}
                </article>
              ))}
            </section>
            <section className="operations-panel performance-ledger">
              <div className="operations-panel-heading">
                <div>
                  <h2>Profit &amp; loss ledger</h2>
                  <p>{formatDateOnly(from)} to {formatDateOnly(to)}. Net profit/loss uses completed sales less production costs and approved expenses.</p>
                </div>
              </div>
              <p className="performance-ledger-note">
                Stock purchases are shown separately as cash flow. They are not subtracted again because production cost already accounts for stock consumed.
              </p>
              <div className="operations-table-wrap">
                <table className="sfh-table">
                  <thead>
                    <tr><th>Date</th><th>Sales</th><th>Production cost</th><th>Approved expenses</th><th>Gross profit</th><th>Net profit</th><th>Net loss</th></tr>
                  </thead>
                  <tbody>
                    {financialReport.daily.map((day, index) => (
                      <tr key={`${day.date}:${index}`}>
                        <td>{formatDateOnly(day.date)}</td>
                        <td>{money(day.salesRevenue)}</td>
                        <td>{money(day.productionCost)}</td>
                        <td>{money(day.operatingExpenses)}</td>
                        <td>{money(day.grossProfit)}</td>
                        <td className="performance-ledger-profit">{money(Math.max(0, day.netProfit))}</td>
                        <td className="performance-ledger-loss">{money(Math.max(0, -day.netProfit))}</td>
                      </tr>
                    ))}
                    {financialReport.daily.length === 0 && (
                      <tr><td className="operations-empty" colSpan={7}>No sales, production or approved expenses in this period.</td></tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Total</th>
                      <th>{money(financialReport.summary.totalSalesRevenue)}</th>
                      <th>{money(financialReport.summary.totalProductionCost)}</th>
                      <th>{money(financialReport.summary.operatingExpenses)}</th>
                      <th>{money(financialReport.summary.grossProfit)}</th>
                      <th className="performance-ledger-profit">{money(financialReport.summary.netProfit)}</th>
                      <th className="performance-ledger-loss">{money(financialReport.summary.netLoss)}</th>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
          )}
          </div>
        </div>

      </main>
    </AdminLayout>
  )
}
