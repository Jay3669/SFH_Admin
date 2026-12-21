import { useMemo, useState } from 'react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { ReportsSubnav } from '../reports/ReportsSubnav'
import type { AuthUser } from '../../types/auth.types'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import { getNumericInputError } from '../../utils/validators'
import { getActiveBranchId } from '../../services/storage/branchStorage'
import {
  confirmCashDrawerHandover,
  decideCashDrawerAdjustment,
  getCashDrawerRecipients,
  getCashDrawerReport,
  getCashDrawerSession,
  issueAdditionalFloat,
  openCashDrawer,
  requestCashDrawerAdjustment,
  submitCashDrawerClose,
  verifyCashDrawer,
} from './cashDrawerService'
import type { DenominationCount } from './cashDrawer.types'
import './cashDrawer.css'

const denominations = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5]
const money = (value: number | string | null | undefined) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(Number(value) || 0)
const emptyCounts = (): DenominationCount[] => denominations.map((denomination) => ({ denomination, quantity: 0 }))
const totalCounts = (rows: DenominationCount[]) => Math.round(
  rows.reduce((total, row) => total + row.denomination * row.quantity, 0) * 100,
) / 100
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'The cash drawer request could not be completed.'

type View = 'dashboard' | 'opening' | 'closing' | 'transactions' | 'reports'

export function CashDrawerManagementPage({
  user,
  onLogout,
  initialView,
}: {
  user: AuthUser
  onLogout: () => void
  initialView?: 'reports'
}) {
  const queryClient = useQueryClient()
  const { getTodayDateKey, formatDateOnly, formatTimeFromTimestamp } = useDateTimeFormat()
  const today = getTodayDateKey()
  const activeBranchId = getActiveBranchId() ?? ''
  const [businessDate, setBusinessDate] = useState(today)
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const [view, setView] = useState<View>(initialView ?? 'dashboard')
  const [openingCounts, setOpeningCounts] = useState(emptyCounts)
  const [closingCounts, setClosingCounts] = useState(emptyCounts)
  const [openingCountDrafts, setOpeningCountDrafts] = useState<Record<string, string>>({})
  const [closingCountDrafts, setClosingCountDrafts] = useState<Record<string, string>>({})
  const [openingReceiver, setOpeningReceiver] = useState('')
  const [openingNotes, setOpeningNotes] = useState('')
  const [floatReceiver, setFloatReceiver] = useState('')
  const [floatAmount, setFloatAmount] = useState('')
  const [floatNotes, setFloatNotes] = useState('')
  const [floatReturnReceiver, setFloatReturnReceiver] = useState('')
  const [salesReceiver, setSalesReceiver] = useState('')
  const [closingNotes, setClosingNotes] = useState('')
  const [adjustmentDirection, setAdjustmentDirection] = useState<'in' | 'out'>('out')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const sessionQuery = useQuery({
    queryKey: ['cash-drawer-session', activeBranchId, businessDate],
    queryFn: async () => {
      const response = await getCashDrawerSession(businessDate)
      if (!response.data) throw new Error('The server returned no cash drawer session.')
      return response.data
    },
  })
  const recipientsQuery = useQuery({
    queryKey: ['cash-drawer-recipients'],
    queryFn: async () => {
      const response = await getCashDrawerRecipients()
      if (!response.data) throw new Error('The server returned no cash receivers.')
      return response.data
    },
  })
  const reportQuery = useQuery({
    queryKey: ['cash-drawer-report', activeBranchId, from, to],
    queryFn: async () => {
      const response = await getCashDrawerReport(from, to, false)
      if (!response.data) throw new Error('The server returned no cash drawer report.')
      return response.data
    },
    enabled: view === 'reports',
  })
  const session = sessionQuery.data?.session
  const recipients = recipientsQuery.data ?? []
  const isManager = user.role === 'admin' || user.role === 'manager'
  const openingTotal = totalCounts(openingCounts)
  const countedCash = totalCounts(closingCounts)
  const openingFloat = Number(session?.opening_balance) || 0
  const defaultFloatReturn = Math.min(openingFloat, countedCash)
  const returnedFloat = defaultFloatReturn
  const defaultSalesHandover = Math.max(0, Math.round((countedCash - returnedFloat) * 100) / 100)
  const handedOverSales = defaultSalesHandover
  const handoverTotalMatches = Math.round((returnedFloat + handedOverSales) * 100) === Math.round(countedCash * 100)

  const metrics = useMemo(() => {
    const summary = session?.summary
    if (!summary) return []
    return [
      { label: 'Opening cash float', value: money(summary.openingFloat) },
      { label: 'Customer cash received', value: money(summary.customerCashReceived) },
      { label: 'Change given', value: money(summary.changeGiven) },
      { label: 'Additional float', value: money(summary.additionalFloat) },
      { label: 'Expected drawer cash', value: money(summary.expectedDrawerCash) },
      { label: 'Actual counted cash', value: summary.actualDrawerCash === null ? 'Not counted' : money(summary.actualDrawerCash) },
      { label: 'Shortage', value: money(summary.shortage) },
      { label: 'Excess', value: money(summary.excess) },
    ]
  }, [session])

  function setCount(
    setter: Dispatch<SetStateAction<DenominationCount[]>>,
    current: DenominationCount[],
    denomination: number,
    value: string,
  ) {
    const quantity = Number(value)
    if (!Number.isInteger(quantity) || quantity < 0) return
    setter(current.map((row) => row.denomination === denomination ? { ...row, quantity } : row))
  }

  function updateCountDraft(type: 'opening' | 'closing', denomination: number, value: string) {
    const key = String(denomination)
    if (type === 'opening') {
      setOpeningCountDrafts((current) => ({ ...current, [key]: value }))
      if (value !== '') setCount(setOpeningCounts, openingCounts, denomination, value)
    } else {
      setClosingCountDrafts((current) => ({ ...current, [key]: value }))
      if (value !== '') setCount(setClosingCounts, closingCounts, denomination, value)
    }
  }

  function finishCountDraft(type: 'opening' | 'closing', denomination: number) {
    const key = String(denomination)
    const drafts = type === 'opening' ? openingCountDrafts : closingCountDrafts
    const setter = type === 'opening' ? setOpeningCounts : setClosingCounts
    const counts = type === 'opening' ? openingCounts : closingCounts
    if (drafts[key] === undefined) return
    if (drafts[key] !== '' && getNumericInputError(drafts[key], { min: 0, step: 1 })) return
    if (drafts[key] === '') setCount(setter, counts, denomination, '0')
    const updateDrafts = type === 'opening' ? setOpeningCountDrafts : setClosingCountDrafts
    updateDrafts((current) => Object.fromEntries(
      Object.entries(current).filter(([draftKey]) => draftKey !== key),
    ))
  }

  async function runAction(action: () => Promise<unknown>, success: string) {
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cash-drawer-session'] }),
        queryClient.invalidateQueries({ queryKey: ['cash-drawer-report'] }),
      ])
      return true
    } catch (requestError) {
      setError(errorMessage(requestError))
      return false
    } finally {
      setIsSaving(false)
    }
  }

  async function submitOpening(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!openingReceiver) {
      setError('Select the person who will receive and confirm the opening float.')
      return
    }
    await runAction(() => openCashDrawer({
      businessDate,
      openingAmount: openingTotal,
      receiverUserId: openingReceiver,
      denominations: openingCounts,
      notes: openingNotes,
    }), 'Opening cash issued. The receiver must confirm it before POS cash payments are enabled.')
  }

  async function submitAdditionalFloat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = await runAction(() => issueAdditionalFloat({
      businessDate,
      amount: Number(floatAmount),
      receiverUserId: floatReceiver,
      notes: floatNotes,
    }), 'Additional float issued. Waiting for the receiver to confirm.')
    if (saved) {
      setFloatAmount('')
      setFloatNotes('')
    }
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session) return
    await runAction(() => requestCashDrawerAdjustment(session.id, {
      direction: adjustmentDirection,
      amount: Number(adjustmentAmount),
      reason: adjustmentReason,
    }), 'Cash adjustment submitted for another Admin or Manager to review.')
    setAdjustmentAmount('')
    setAdjustmentReason('')
  }

  async function submitClosing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session) return
    if (!handoverTotalMatches) {
      setError('Float returned plus sales cash handed over must equal the counted cash.')
      return
    }
    await runAction(() => submitCashDrawerClose(session.id, {
      denominations: closingCounts,
      floatReturnAmount: returnedFloat,
      floatReceiverUserId: returnedFloat > 0 ? floatReturnReceiver : undefined,
      salesHandoverAmount: handedOverSales,
      salesReceiverUserId: handedOverSales > 0 ? salesReceiver : undefined,
      notes: closingNotes,
    }), 'Closing count submitted. Both receivers must confirm their handovers before Admin verification.')
  }

  async function confirmHandover(id: string) {
    await runAction(() => confirmCashDrawerHandover(id), 'Cash handover received and recorded.')
  }

  async function reviewAdjustment(id: string, decision: 'approve' | 'reject') {
    await runAction(() => decideCashDrawerAdjustment(id, decision), `Cash adjustment ${decision === 'approve' ? 'approved' : 'rejected'}.`)
  }

  async function verifySession() {
    if (!session) return
    await runAction(() => verifyCashDrawer(session.id), 'Cash session verified and locked.')
  }

  const receiverOptions = (excludeUserId?: string) =>
    recipients.filter((recipient) => recipient.id !== excludeUserId)

  return (
    <AdminLayout
      user={user}
      roleLabel={user.role === 'admin' ? 'Administrator' : user.role === 'manager' ? 'Manager' : 'Branch staff'}
      sectionTitle="Cash Drawer Management"
      onLogout={onLogout}
    >
      <main className="cash-drawer-page">
        <header className="cash-drawer-heading">
          <div>
            <p className="eyebrow">BRANCH CASH CONTROL</p>
            <h1>Cash Drawer Management</h1>
            <p>Opening float is a cash transfer, not revenue. Customer receipts and change are linked to each POS bill.</p>
          </div>
          <AppDatePicker label="Business date" value={businessDate} onChange={setBusinessDate} />
        </header>

        {error && <div className="cash-drawer-alert is-error" role="alert">{error}</div>}
        {notice && <div className="cash-drawer-alert is-success" role="status">{notice}</div>}
        {sessionQuery.error && <div className="cash-drawer-alert is-error" role="alert">{errorMessage(sessionQuery.error)}</div>}
        {recipientsQuery.error && <div className="cash-drawer-alert is-error" role="alert">{errorMessage(recipientsQuery.error)}</div>}

        {!initialView && <nav className="cash-drawer-tabs" aria-label="Cash drawer sections">
          {([
            ['dashboard', 'Dashboard'],
            ['opening', 'Opening cash'],
            ['closing', 'Closing cash'],
            ['transactions', 'Transactions & adjustments'],
            ['reports', 'Reports'],
          ] as Array<[View, string]>).map(([key, label]) => (
            <button type="button" className={view === key ? 'is-active' : ''} key={key} onClick={() => setView(key)}>{label}</button>
          ))}
        </nav>}

        {view === 'dashboard' && (sessionQuery.isLoading
          ? <div className="cash-drawer-panel">Loading branch cash session…</div>
          : <section className="cash-drawer-panel">
            {!session && (
              <div className="cash-drawer-empty">
                <h2>No drawer session for {formatDateOnly(businessDate)}</h2>
                <p>Admin or Manager can issue and record the denominations of the opening float.</p>
                {isManager && <button className="sfh-button" type="button" onClick={() => setView('opening')}>Open cash drawer</button>}
              </div>
            )}
            {session && (
              <>
                <div className="cash-drawer-session-title">
                  <div><h2>Session status: <span className={`cash-drawer-status status-${session.status}`}>{session.status.replaceAll('_', ' ')}</span></h2>
                    <p>{formatDateOnly(session.business_date)} · Issued by {recipients.find((recipient) => recipient.id === session.issuedByUserId)?.name ?? session.issuedByUserId ?? '—'}</p>
                  </div>
                  <div className="cash-drawer-session-actions">
                    {isManager && session.status === 'open' && <button type="button" className="sfh-button" onClick={() => setView('closing')}>Count & close drawer</button>}
                    {user.role === 'admin' && session.status === 'closed' && <button type="button" className="sfh-button" disabled={isSaving} onClick={() => void verifySession()}>Verify closing</button>}
                  </div>
                </div>
                <div className="cash-drawer-metrics">
                  {metrics.map((metric) => <article key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></article>)}
                </div>
                {session.summary.cashDifference !== null && (
                  <p className={`cash-drawer-reconciliation${session.summary.cashDifference === 0 ? ' is-balanced' : ' is-variance'}`}>
                    Closing difference: {money(session.summary.cashDifference)}
                  </p>
                )}
                {session.handovers.some((handover) => handover.status === 'pending') && (
                  <div className="cash-drawer-subpanel">
                    <h3>Pending cash handovers</h3>
                    {session.handovers.filter((handover) => handover.status === 'pending').map((handover) => (
                      <div className="cash-drawer-row" key={handover.id}>
                        <div><strong>{handover.handoverType.replaceAll('_', ' ')}</strong><span>{money(handover.amount)} · to {handover.receiver?.name ?? 'designated receiver'}</span></div>
                        {handover.receiverUserId === user.id && <button type="button" className="sfh-button" disabled={isSaving} onClick={() => void confirmHandover(handover.id)}>Confirm receipt</button>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>)}

        {view === 'opening' && (
          <section className="cash-drawer-panel">
            <h2>Open cash drawer</h2>
            {!isManager
              ? <p>Only Admin or Manager can issue an opening float.</p>
              : session
                ? <p>A session already exists for this branch and date. It cannot be reopened or duplicated.</p>
                : <form className="cash-drawer-form" onSubmit={(event) => void submitOpening(event)}>
                  <div className="cash-drawer-denominations">
                    {openingCounts.map((row) => (
                      <label key={row.denomination}>₹{row.denomination}
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={openingCountDrafts[String(row.denomination)] ?? row.quantity}
                          onChange={(event) => updateCountDraft('opening', row.denomination, event.target.value)}
                          onBlur={() => finishCountDraft('opening', row.denomination)}
                        />
                      </label>
                    ))}
                  </div>
                  <strong className="cash-drawer-total">Opening float total: {money(openingTotal)}</strong>
                  <label>Received by
                    <select required value={openingReceiver} onChange={(event) => setOpeningReceiver(event.target.value)}>
                      <option value="">Select a cash receiver</option>
                      {receiverOptions(user.id).map((receiver) => <option value={receiver.id} key={receiver.id}>{receiver.name} · {receiver.role}</option>)}
                    </select>
                  </label>
                  <label>Notes<input maxLength={500} value={openingNotes} onChange={(event) => setOpeningNotes(event.target.value)} /></label>
                  <button className="sfh-button" disabled={isSaving || openingTotal <= 0}>{isSaving ? 'Issuing float…' : 'Issue opening float'}</button>
                </form>}
          </section>
        )}

        {view === 'closing' && (
          <section className="cash-drawer-panel">
            <h2>Count and close drawer</h2>
            {!isManager || !session || session.status !== 'open'
              ? <p>An open session and Admin/Manager access are required to submit a closing count.</p>
              : <form className="cash-drawer-form" onSubmit={(event) => void submitClosing(event)}>
                <div className="cash-drawer-denominations">
                  {closingCounts.map((row) => (
                    <label key={row.denomination}>₹{row.denomination}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={closingCountDrafts[String(row.denomination)] ?? row.quantity}
                        onChange={(event) => updateCountDraft('closing', row.denomination, event.target.value)}
                        onBlur={() => finishCountDraft('closing', row.denomination)}
                      />
                    </label>
                  ))}
                </div>
                <strong className="cash-drawer-total">Actual counted cash: {money(countedCash)}</strong>
                <div className="cash-drawer-close-split">
                    <label>Opening float returned (₹)
                      <input type="number" min="0" max={Math.min(openingFloat, countedCash)} step="0.01" value={returnedFloat} readOnly />
                  </label>
                  <label>Float received by
                    <select value={floatReturnReceiver} onChange={(event) => setFloatReturnReceiver(event.target.value)} required={returnedFloat > 0}>
                      <option value="">Select receiver</option>
                      {receiverOptions(user.id).map((receiver) => <option value={receiver.id} key={receiver.id}>{receiver.name} · {receiver.role}</option>)}
                    </select>
                  </label>
                  <label>Sales cash handed over (₹)
                    <input type="number" min="0" max={countedCash} step="0.01" value={handedOverSales} readOnly />
                  </label>
                  <label>Sales cash received by
                    <select value={salesReceiver} onChange={(event) => setSalesReceiver(event.target.value)} required={handedOverSales > 0}>
                      <option value="">Select receiver</option>
                      {receiverOptions(user.id).map((receiver) => <option value={receiver.id} key={receiver.id}>{receiver.name} · {receiver.role}</option>)}
                    </select>
                  </label>
                </div>
                <p className={handoverTotalMatches ? 'cash-drawer-help is-valid' : 'cash-drawer-help is-error'}>
                  Float return + sales handover: {money(returnedFloat + handedOverSales)} / counted {money(countedCash)}
                </p>
                <p>Expected before handover: {money(session.summary.expectedDrawerCash)} · Shortage: {money(Math.max(0, session.summary.expectedDrawerCash - countedCash))} · Excess: {money(Math.max(0, countedCash - session.summary.expectedDrawerCash))}</p>
                <label>Closing notes<input maxLength={1000} value={closingNotes} onChange={(event) => setClosingNotes(event.target.value)} /></label>
                <button className="sfh-button" disabled={isSaving || !handoverTotalMatches}>{isSaving ? 'Submitting count…' : 'Submit closing count'}</button>
              </form>}
          </section>
        )}

        {view === 'transactions' && (
          <section className="cash-drawer-panel">
            <h2>Cash transactions and adjustments</h2>
            {isManager && session?.status === 'open' && (
              <div className="cash-drawer-forms-grid">
                <form className="cash-drawer-form" onSubmit={(event) => void submitAdditionalFloat(event)}>
                  <h3>Issue additional float</h3>
                  <label>Amount (₹)<input type="number" min="0.01" step="0.01" value={floatAmount} onChange={(event) => setFloatAmount(event.target.value)} required /></label>
                  <label>Received by
                    <select value={floatReceiver} onChange={(event) => setFloatReceiver(event.target.value)} required>
                      <option value="">Select receiver</option>
                      {receiverOptions(user.id).map((receiver) => <option value={receiver.id} key={receiver.id}>{receiver.name} · {receiver.role}</option>)}
                    </select>
                  </label>
                  <label>Notes<input maxLength={500} value={floatNotes} onChange={(event) => setFloatNotes(event.target.value)} /></label>
                  <button className="sfh-button" disabled={isSaving}>Issue cash</button>
                </form>
                <form className="cash-drawer-form" onSubmit={(event) => void submitAdjustment(event)}>
                  <h3>Request cash adjustment</h3>
                  <label>Adjustment type<select value={adjustmentDirection} onChange={(event) => setAdjustmentDirection(event.target.value as 'in' | 'out')}><option value="out">Cash withdrawal</option><option value="in">Cash correction in</option></select></label>
                  <label>Amount (₹)<input type="number" min="0.01" step="0.01" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} required /></label>
                  <label>Reason<input maxLength={500} value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} required /></label>
                  <button className="sfh-button" disabled={isSaving}>Submit for approval</button>
                </form>
              </div>
            )}
            {!session && <p className="cash-drawer-empty">No cash session is recorded for this date.</p>}
            {session && <>
              <div className="cash-drawer-table-wrap">
                <table className="sfh-table">
                  <thead><tr><th>Time</th><th>Transaction</th><th>Reference</th><th>Amount</th><th>Recorded by</th></tr></thead>
                  <tbody>{session.summary.transactions.map((transaction) => (
                    <tr key={transaction.id}><td>{formatTimeFromTimestamp(transaction.createdAt)}</td><td>{transaction.transactionType.replaceAll('_', ' ')}</td><td>{transaction.reference ?? '—'}</td><td>{money(transaction.amount)}</td><td>{recipients.find((recipient) => recipient.id === transaction.createdByUserId)?.name ?? '—'}</td></tr>
                  ))}{session.summary.transactions.length === 0 && <tr><td colSpan={5}>No transactions recorded.</td></tr>}</tbody>
                </table>
              </div>
              <h3>Adjustments awaiting review / history</h3>
              {session.adjustments.map((adjustment) => (
                <div className="cash-drawer-row" key={adjustment.id}>
                  <div><strong>{adjustment.direction === 'out' ? 'Withdrawal' : 'Cash in'} · {money(adjustment.amount)} · {adjustment.status}</strong><span>{adjustment.reason} · Requested by {adjustment.requester?.name ?? 'staff'}</span></div>
                  {isManager && adjustment.status === 'pending' && adjustment.requestedByUserId !== user.id && (
                    <div className="cash-drawer-row-actions">
                      <button type="button" className="sfh-button" onClick={() => void reviewAdjustment(adjustment.id, 'approve')}>Approve</button>
                      <button type="button" className="sfh-button sfh-button-secondary" onClick={() => void reviewAdjustment(adjustment.id, 'reject')}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </>}
          </section>
        )}

        {view === 'reports' && (
          <div className="reports-page-layout">
            <ReportsSubnav active="cash-drawer" />
            <section className="cash-drawer-panel reports-page-content">
            <h2>Cash drawer reports</h2>
            <div className="cash-drawer-report-filters">
              <AppDatePicker label="From" value={from} onChange={setFrom} />
              <AppDatePicker label="To" value={to} onChange={setTo} />
              <span>Active branch only</span>
            </div>
            {reportQuery.isLoading && <p>Loading report…</p>}
            {reportQuery.error && <div className="cash-drawer-alert is-error" role="alert">{errorMessage(reportQuery.error)}</div>}
            {reportQuery.data && <>
              <div className="cash-drawer-metrics">
                {Object.entries(reportQuery.data.totals).filter(([key]) => key !== 'sessionCount').map(([key, value]) => (
                  <article key={key}><span>{key.replace(/([A-Z])/g, ' $1')}</span><strong>{money(value as number)}</strong></article>
                ))}
                <article><span>Sessions</span><strong>{reportQuery.data.totals.sessionCount}</strong></article>
              </div>
              <div className="cash-drawer-table-wrap">
                <table className="sfh-table">
                  <thead><tr><th>Branch</th><th>Date</th><th>Status</th><th>Opening float</th><th>Cash received</th><th>Change</th><th>Expected</th><th>Counted</th><th>Difference</th></tr></thead>
                  <tbody>{reportQuery.data.sessions.map((row) => (
                    <tr key={row.id}><td>{row.branch.name}</td><td>{formatDateOnly(row.business_date)}</td><td>{row.status.replaceAll('_', ' ')}</td><td>{money(row.summary.openingFloat)}</td><td>{money(row.summary.customerCashReceived)}</td><td>{money(row.summary.changeGiven)}</td><td>{money(row.summary.expectedAtClose)}</td><td>{row.summary.actualDrawerCash === null ? '—' : money(row.summary.actualDrawerCash)}</td><td>{row.summary.cashDifference === null ? '—' : money(row.summary.cashDifference)}</td></tr>
                  ))}{reportQuery.data.sessions.length === 0 && <tr><td colSpan={9}>No cash drawer sessions in this period.</td></tr>}</tbody>
                </table>
              </div>
            </>}
            </section>
          </div>
        )}
      </main>
    </AdminLayout>
  )
}