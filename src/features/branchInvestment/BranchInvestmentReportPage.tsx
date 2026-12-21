import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { TablePagination } from '../../components/tables/TablePagination/TablePagination'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import type { AuthUser } from '../../types/auth.types'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import { ReportsSubnav } from '../reports/ReportsSubnav'
import {
  confirmBranchInvestmentCollection,
  getBranchInvestmentReport,
} from './branchInvestmentService'
import type { BranchInvestmentReport } from './branchInvestment.types'
import './branchInvestment.css'

const money = (value: number | string | null | undefined) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(Number(value) || 0)

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The branch investment report could not be loaded.'

export function BranchInvestmentReportPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const queryClient = useQueryClient()
  const { formatDateOnly, getTodayDateKey } = useDateTimeFormat()
  const [productionDate, setProductionDate] = useState(getTodayDateKey())
  const [page, setPage] = useState(1)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isCollecting, setIsCollecting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const reportQuery = useQuery({
    queryKey: ['branch-investment-report', productionDate, page],
    queryFn: async () => {
      const response = await getBranchInvestmentReport(productionDate, page)
      if (!response.data || !response.pagination) {
        throw new Error('The server returned an incomplete branch investment report.')
      }
      return { report: response.data, pagination: response.pagination }
    },
  })
  const report: BranchInvestmentReport | undefined = reportQuery.data?.report
  const pagination = reportQuery.data?.pagination
  const reportError = reportQuery.error ? errorText(reportQuery.error) : ''
  const selectedDay = report?.selectedDay

  async function collectInvestment() {
    setConfirmOpen(false)
    setIsCollecting(true)
    setError('')
    setNotice('')
    try {
      const response = await confirmBranchInvestmentCollection(productionDate)
      if (!response.data) throw new Error('The server did not return the investment collection record.')
      setNotice(`${money(response.data.collectedAmount)} was recorded for ${formatDateOnly(productionDate)}.`)
      await queryClient.invalidateQueries({ queryKey: ['branch-investment-report'] })
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setIsCollecting(false)
    }
  }

  const metrics = report ? [
    { label: 'Total invested', value: money(report.summary.investmentAmount) },
    { label: 'Collected to date', value: money(report.summary.totalCollected) },
    { label: 'Pending recovery', value: money(report.summary.pendingAmount) },
    { label: 'Daily recovery rate', value: `${Number(report.summary.collectionPercentage).toFixed(2)}%` },
  ] : []

  return (
    <AdminLayout user={user} roleLabel="Administrator" sectionTitle="Branch investment" onLogout={onLogout}>
      <main className="operations-page">
        <header className="operations-heading">
          <div>
            <p className="eyebrow">BRANCH-WISE RECOVERY</p>
            <h1>Branch investment</h1>
            <p>Review the amount invested, collections, remaining balance, and recovery history for the branch selected in the top navigation.</p>
          </div>
        </header>

        <div className="reports-page-layout">
          <ReportsSubnav active="branch-investment" />
          <div className="reports-page-content">
        {reportError && <AutoDismissMessage message={reportError}><div className="operations-alert operations-alert-error" role="alert">{reportError}</div></AutoDismissMessage>}
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage>}
        {notice && <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}

        <section className="operations-panel branch-investment-date-panel">
          <AppDatePicker
          label="Business date to review"
          value={productionDate}
          onChange={(value) => {
            setProductionDate(value)
            setPage(1)
          }}
          />
          {reportQuery.isFetching && <ApiLoadingIndicator label="Loading investment report…" compact />}
        </section>

        {report && selectedDay && (
          <>
            <section className="operations-metrics branch-investment-metrics" aria-label="Branch investment totals">
              {metrics.map((metric) => (
                <article className="operations-metric" key={metric.label}>
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                </article>
              ))}
            </section>

            <section className="operations-panel branch-investment-collection-panel">
              <div className="operations-panel-heading">
                <div>
                  <h2>Daily profit recovery</h2>
                  <p>{formatDateOnly(selectedDay.productionDate)} · {selectedDay.isClosed ? 'Production day closed' : 'Production day open'}</p>
                </div>
              </div>
              <div className="branch-investment-day-summary">
                <div><span>Net profit</span><strong>{money(selectedDay.netProfit)}</strong></div>
                <div><span>Configured rate</span><strong>{Number(report.summary.collectionPercentage).toFixed(2)}%</strong></div>
                <div>
                  <span>{selectedDay.collection ? 'Collected for this day' : 'Proposed collection'}</span>
                  <strong>{money(selectedDay.collection?.collectedAmount ?? selectedDay.estimatedCollection)}</strong>
                </div>
              </div>
              <div className={`branch-investment-eligibility${selectedDay.canCollect ? ' is-ready' : ''}`}>
                <p>{selectedDay.canCollect
                  ? `Ready for Admin confirmation. Collection cannot exceed the pending balance of ${money(report.summary.pendingAmount)}.`
                  : selectedDay.unavailableReason}</p>
                <button
                  className="sfh-button"
                  type="button"
                  disabled={!selectedDay.canCollect || isCollecting}
                  onClick={() => setConfirmOpen(true)}
                >
                  {isCollecting ? 'Recording collection…' : 'Confirm collection'}
                </button>
              </div>
            </section>

            <section className="operations-panel branch-investment-history">
              <div className="operations-panel-heading">
                <div>
                  <h2>Collection history</h2>
                  <p>Confirmed collections are recorded once per closed business date.</p>
                </div>
              </div>
              <div className="operations-table-wrap">
                <table className="sfh-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Net profit</th>
                      <th>Rate</th>
                      <th>Calculated</th>
                      <th>Collected</th>
                      <th>Pending after</th>
                      <th>Confirmed by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.history.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatDateOnly(entry.productionDate)}</td>
                        <td>{money(entry.netProfit)}</td>
                        <td>{Number(entry.collectionPercentage).toFixed(2)}%</td>
                        <td>{money(entry.calculatedAmount)}</td>
                        <td className="branch-investment-collected">{money(entry.collectedAmount)}</td>
                        <td>{money(entry.pendingAfter)}</td>
                        <td>{entry.actor?.name ?? 'Admin'}</td>
                      </tr>
                    ))}
                    {report.history.length === 0 && (
                      <tr><td className="operations-empty" colSpan={7}>No confirmed investment collections yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {pagination && (
                <TablePagination
                  page={pagination.page}
                  pageCount={pagination.totalPages}
                  label={`${pagination.total} collections`}
                  onPageChange={setPage}
                />
              )}
            </section>
          </>
        )}
          </div>
        </div>
      </main>
      {confirmOpen && selectedDay && (
        <ConfirmDialog
          title="Confirm branch investment collection?"
          message={`Record ${money(selectedDay.estimatedCollection)} from the ${formatDateOnly(productionDate)} net profit? This will reduce the pending investment balance and cannot be applied twice for this date.`}
          confirmLabel="Confirm collection"
          icon="deactivate"
          danger={false}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void collectInvestment()}
        />
      )}
    </AdminLayout>
  )
}
