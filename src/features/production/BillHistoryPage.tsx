import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Dialog } from '@mui/material'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { AdminLayout } from '../../layouts/AdminLayout'
import type { AuthUser } from '../../types/auth.types'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import { getActiveBranchId } from '../../services/storage/branchStorage'
import { getMenuItems } from './productionService'
import {
  applyAdminBillCorrection,
  createBillCorrectionRequest,
  decideBillCorrection,
  getProductionSaleDetails,
  listBillCorrections,
  listProductionSales,
  settleBillCorrection,
} from './productionService'
import type {
  BillCorrection,
  BillCorrectionChanges,
  MenuItem,
  ProductionSale,
  ProductionSaleDetails,
} from './production.types'
import './productionOperations.css'

const offsetDateKey = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const asNumber = (value: number | string | null | undefined) => Number(value ?? 0)
const money = (value: number | string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(asNumber(value))
const requestError = (error: unknown) =>
  error instanceof Error ? error.message : 'The request could not be completed.'

type BillHistoryProps = { user: AuthUser; onLogout: () => void }
const EMPTY_CORRECTIONS: BillCorrection[] = []

function Alert({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error && <AutoDismissMessage message={error}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage>}
      {notice && <AutoDismissMessage message={notice}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}
    </>
  )
}

function initialItems(sale: ProductionSale) {
  const quantities = new Map<string, number>()
  for (const item of sale.items) quantities.set(item.menuItemId, (quantities.get(item.menuItemId) || 0) + asNumber(item.quantity))
  return [...quantities].map(([menuItemId, quantity]) => ({ menuItemId, quantity }))
}

function CorrectionEditor({
  sale,
  menuItems,
  initialChanges,
  reasonLabel,
  optionalReason = false,
  submitLabel,
  saving,
  onSubmit,
}: {
  sale: ProductionSaleDetails
  menuItems: MenuItem[]
  initialChanges?: BillCorrectionChanges
  reasonLabel: string
  optionalReason?: boolean
  submitLabel: string
  saving: boolean
  onSubmit: (input: { reason: string; changes: BillCorrectionChanges }) => void
}) {
  const [reason, setReason] = useState('')
  const [items, setItems] = useState<Array<{ menuItemId: string; quantity: number | '' }>>(
    () => initialChanges?.items ?? initialItems(sale),
  )
  const [editItems, setEditItems] = useState(initialChanges?.items !== undefined)
  const [editDiscount, setEditDiscount] = useState(initialChanges?.discountAmount !== undefined)
  const [discount, setDiscount] = useState(String(initialChanges?.discountAmount ?? sale.discountAmount))
  const [editPacking, setEditPacking] = useState(initialChanges?.packingCharge !== undefined)
  const [packing, setPacking] = useState(String(initialChanges?.packingCharge ?? sale.packingCharge))
  const [editPayment, setEditPayment] = useState(
    initialChanges?.paymentMethod !== undefined || initialChanges?.paymentBreakdown !== undefined,
  )
  const currentMethod = initialChanges?.paymentMethod ?? sale.paymentMethod
  const [paymentMethod, setPaymentMethod] = useState(currentMethod)
  const [tenders, setTenders] = useState<Record<'cash' | 'card' | 'upi', string>>(() => ({
    cash: String(initialChanges?.paymentBreakdown?.cash ?? sale.paymentBreakdown.cash ?? ''),
    card: String(initialChanges?.paymentBreakdown?.card ?? sale.paymentBreakdown.card ?? ''),
    upi: String(initialChanges?.paymentBreakdown?.upi ?? sale.paymentBreakdown.upi ?? ''),
  }))
  const [voidBill, setVoidBill] = useState(initialChanges?.voidBill === true)
  const [newMenuItemId, setNewMenuItemId] = useState('')

  const addMenuItems = useMemo(() => menuItems.filter((item) =>
    item.isActive && !items.some((line) => line.menuItemId === item.id)), [items, menuItems])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!optionalReason && reason.trim().length < 3) return
    const changes: BillCorrectionChanges = {}
    if (voidBill) {
      changes.voidBill = true
    } else {
      if (editItems) changes.items = items.map((item) => ({
        ...item,
        quantity: item.quantity === '' ? 0 : item.quantity,
      }))
      if (editDiscount) changes.discountAmount = Number(discount)
      if (editPacking) changes.packingCharge = Number(packing)
      if (editPayment) {
        changes.paymentMethod = paymentMethod
        if (paymentMethod === 'split') {
          changes.paymentBreakdown = Object.fromEntries(
            (['cash', 'card', 'upi'] as const)
              .filter((method) => Number(tenders[method]) > 0)
              .map((method) => [method, Number(tenders[method])]),
          )
        }
      }
    }
    if (Object.keys(changes).length === 0) return
    onSubmit({ reason: reason.trim(), changes })
  }

  return (
    <form className="production-form bill-correction-form" onSubmit={submit}>
      <label>{reasonLabel}
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={optionalReason ? undefined : 3} maxLength={500} required={!optionalReason} rows={2} />
      </label>

      <label className="bill-correction-toggle">
        <input type="checkbox" checked={editItems} disabled={voidBill} onChange={(event) => setEditItems(event.target.checked)} />
        Correct items and quantities
      </label>
      {editItems && !voidBill && (
        <div className="bill-correction-items">
          {items.map((item) => {
            const menuItem = menuItems.find((candidate) => candidate.id === item.menuItemId)
            return (
              <label key={item.menuItemId}>
                {menuItem?.name || sale.items.find((line) => line.menuItemId === item.menuItemId)?.menuItemName || 'Menu item'}
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="1"
                  value={item.quantity}
                  onChange={(event) => setItems((current) => current.map((line) =>
                    line.menuItemId === item.menuItemId
                      ? { ...line, quantity: event.target.value === '' ? '' : Number(event.target.value) }
                      : line))}
                />
              </label>
            )
          })}
          {addMenuItems.length > 0 && (
            <div className="bill-correction-add-item">
              <select aria-label="Add menu item" value={newMenuItemId} onChange={(event) => setNewMenuItemId(event.target.value)}>
                <option value="">Add an item…</option>
                {addMenuItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <button type="button" className="sfh-button sfh-button-secondary" disabled={!newMenuItemId} onClick={() => {
                if (!newMenuItemId) return
                setItems((current) => [...current, { menuItemId: newMenuItemId, quantity: 1 }])
                setNewMenuItemId('')
              }}>Add item</button>
            </div>
          )}
        </div>
      )}

      <label className="bill-correction-toggle">
        <input type="checkbox" checked={editDiscount} disabled={voidBill} onChange={(event) => setEditDiscount(event.target.checked)} />
        Correct discount
      </label>
      {editDiscount && !voidBill && <label>Discount amount
        <input type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} />
      </label>}

      <label className="bill-correction-toggle">
        <input type="checkbox" checked={editPacking} disabled={voidBill} onChange={(event) => setEditPacking(event.target.checked)} />
        Correct packing charge
      </label>
      {editPacking && !voidBill && <label>Packing charge
        <input type="number" min="0" step="0.01" value={packing} onChange={(event) => setPacking(event.target.value)} />
      </label>}

      <label className="bill-correction-toggle">
        <input type="checkbox" checked={editPayment} disabled={voidBill} onChange={(event) => setEditPayment(event.target.checked)} />
        Correct payment method or amount
      </label>
      {editPayment && !voidBill && (
        <div className="bill-correction-payment">
          <label>Payment method
            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)}>
              <option value="cash">Cash</option><option value="card">Card</option><option value="upi">UPI</option><option value="split">Split payment</option>
            </select>
          </label>
          {paymentMethod === 'split' && (['cash', 'card', 'upi'] as const).map((method) => (
            <label key={method}>{method.toUpperCase()} amount
              <input type="number" min="0" step="0.01" value={tenders[method]} onChange={(event) =>
                setTenders((current) => ({ ...current, [method]: event.target.value }))} />
            </label>
          ))}
          {paymentMethod === 'split' && <small className="bill-correction-help">Split tender amounts must equal the corrected bill total.</small>}
        </div>
      )}

      <label className="bill-correction-toggle bill-correction-void">
        <input type="checkbox" checked={voidBill} onChange={(event) => setVoidBill(event.target.checked)} />
        Void this bill
      </label>
      <button className="sfh-button" disabled={saving || (!optionalReason && reason.trim().length < 3) || (!voidBill && !editItems && !editDiscount && !editPacking && !editPayment)}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}

function CorrectionSummary({ changes, menuItems }: { changes: BillCorrectionChanges; menuItems: MenuItem[] }) {
  const details: string[] = []
  if (changes.voidBill) details.push('Void the bill')
  if (changes.items) {
    details.push(`Items: ${changes.items.map((line) => {
      const name = menuItems.find((item) => item.id === line.menuItemId)?.name || 'Menu item'
      return `${name} × ${line.quantity}`
    }).join(', ')}`)
  }
  if (changes.discountAmount !== undefined) details.push(`Discount: ${money(changes.discountAmount)}`)
  if (changes.packingCharge !== undefined) details.push(`Packing charge: ${money(changes.packingCharge)}`)
  if (changes.paymentMethod) details.push(`Payment method: ${changes.paymentMethod}`)
  if (changes.paymentBreakdown) {
    details.push(`Tender amounts: ${Object.entries(changes.paymentBreakdown)
      .map(([method, amount]) => `${method.toUpperCase()} ${money(amount)}`).join(', ')}`)
  }
  return <ul className="bill-correction-summary">{details.map((detail) => <li key={detail}>{detail}</li>)}</ul>
}

export function BillHistoryPage({ user, onLogout }: BillHistoryProps) {
  const [searchParams] = useSearchParams()
  const { formatDateOnly, formatDateFromTimestamp, getTodayDateKey } = useDateTimeFormat()
  const today = getTodayDateKey()
  const activeBranchId = getActiveBranchId() ?? ''
  const admin = user.role === 'admin'
  const canReadMenu = admin || user.permissions.includes('menu:read')
  const [from, setFrom] = useState(() => offsetDateKey(today, -30))
  const [to, setTo] = useState(today)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'completed' | 'cancelled'>('all')
  const [page, setPage] = useState(1)
  const [selectedBill, setSelectedBill] = useState<ProductionSaleDetails | null>(null)
  const [selectedCorrection, setSelectedCorrection] = useState<BillCorrection | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [directEdit, setDirectEdit] = useState(false)
  const [proposalEdit, setProposalEdit] = useState(false)
  const [reviewNote, setReviewNote] = useState('')
  const [settlementDate, setSettlementDate] = useState(today)
  const [settlementNote, setSettlementNote] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const historyQuery = useQuery({
    queryKey: ['production-bill-history', activeBranchId, admin, canReadMenu, from, to, page, search, status, refreshKey],
    queryFn: async () => {
      const billResponse = await listProductionSales({
        branchId: activeBranchId,
        from,
        to,
        page,
        limit: 25,
        search,
        paymentStatus: status,
      })
      if (!billResponse.data) throw new Error('The server returned no bill history.')
      const optionalErrors: string[] = []
      let menuItems: MenuItem[] = []
      if (canReadMenu) {
        try {
          menuItems = (await getMenuItems()).data ?? []
        } catch (requestError) {
          optionalErrors.push(`Correction editing menu could not be loaded: ${requestError instanceof Error ? requestError.message : 'The request failed.'}`)
        }
      }
      let pendingCorrections: BillCorrection[] = []
      if (admin) {
        try {
          pendingCorrections = (await listBillCorrections('pending')).data ?? []
        } catch (requestError) {
          optionalErrors.push(`Correction queue could not be loaded: ${requestError instanceof Error ? requestError.message : 'The request failed.'}`)
        }
      }
      return {
        bills: billResponse.data,
        totalPages: billResponse.pagination?.totalPages ?? 1,
        menuItems,
        pendingCorrections,
        auxiliaryError: optionalErrors.length
          ? `Bills loaded, but ${optionalErrors.join(' ')}`
          : '',
      }
    },
  })

  const bills = historyQuery.data?.bills ?? []
  const totalPages = historyQuery.data?.totalPages ?? 1
  const menuItems = historyQuery.data?.menuItems ?? []
  const pendingCorrections = historyQuery.data?.pendingCorrections ?? EMPTY_CORRECTIONS
  const loading = historyQuery.isLoading
  const loadError = historyQuery.error
    ? requestError(historyQuery.error)
    : historyQuery.data?.auxiliaryError ?? ''
  const refresh = () => setRefreshKey((key) => key + 1)
  const chooseDateRange = (days: number) => {
    const end = getTodayDateKey()
    setFrom(offsetDateKey(end, -days + 1))
    setTo(end)
    setPage(1)
  }
  const openBill = useCallback(async (saleId: string) => {
    setError('')
    setDirectEdit(false)
    setProposalEdit(false)
    setSelectedCorrection(null)
    try {
      const result = await getProductionSaleDetails(saleId)
      if (!result.data) throw new Error('The server returned no bill details.')
      setSelectedBill(result.data)
    } catch (loadError) {
      setError(requestError(loadError))
    }
  }, [])
  const openCorrection = useCallback(async (correction: BillCorrection) => {
    setSelectedCorrection(correction)
    setProposalEdit(false)
    setReviewNote('')
    await openBill(correction.saleId)
    setSelectedCorrection(correction)
  }, [openBill])

  useEffect(() => {
    const correctionId = searchParams.get('correction')
    if (!admin || !correctionId || !pendingCorrections.length) return
    const correction = pendingCorrections.find((entry) => entry.id === correctionId)
    if (correction) void Promise.resolve().then(() => openCorrection(correction))
  }, [admin, pendingCorrections, searchParams, openCorrection])

  async function submitManagerRequest(input: { reason: string; changes: BillCorrectionChanges }) {
    if (!selectedBill) return
    setSaving(true)
    try {
      await createBillCorrectionRequest(selectedBill.id, input)
      setNotice('Correction request sent to Admin for review.')
      setSelectedBill(null)
      refresh()
    } catch (submitError) {
      setError(requestError(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function submitAdminDirect(input: { reason: string; changes: BillCorrectionChanges }) {
    if (!selectedBill) return
    setSaving(true)
    try {
      await applyAdminBillCorrection(selectedBill.id, input)
      setNotice('Bill corrected and the audit record was saved.')
      setSelectedBill(null)
      refresh()
    } catch (submitError) {
      setError(requestError(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function submitReview(input: { reason: string; changes: BillCorrectionChanges }) {
    if (!selectedCorrection) return
    setSaving(true)
    try {
      await decideBillCorrection(selectedCorrection.id, {
        decision: 'approve',
        note: reviewNote.trim() || input.reason || undefined,
        changes: input.changes,
      })
      setNotice('Correction approved and applied to the bill.')
      setSelectedBill(null)
      setSelectedCorrection(null)
      refresh()
    } catch (submitError) {
      setError(requestError(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function declineCorrection() {
    if (!selectedCorrection || reviewNote.trim().length < 3) return
    setSaving(true)
    try {
      await decideBillCorrection(selectedCorrection.id, { decision: 'decline', note: reviewNote.trim() })
      setNotice('Correction request declined.')
      setSelectedBill(null)
      setSelectedCorrection(null)
      refresh()
    } catch (submitError) {
      setError(requestError(submitError))
    } finally {
      setSaving(false)
    }
  }

  async function recordSettlement(correction: BillCorrection) {
    if (settlementNote.trim().length < 3) return
    setSaving(true)
    try {
      await settleBillCorrection(correction.id, {
        settlementDate,
        note: settlementNote.trim(),
      })
      setNotice('Payment adjustment recorded in the audit history.')
      if (selectedBill) await openBill(selectedBill.id)
      refresh()
    } catch (submitError) {
      setError(requestError(submitError))
    } finally {
      setSaving(false)
    }
  }

  const totalCountLabel = useMemo(() => `${bills.length} bill${bills.length === 1 ? '' : 's'} on this page`, [bills.length])

  return (
    <AdminLayout user={user} roleLabel={admin ? 'Administrator' : 'Manager'} sectionTitle="Bill history" onLogout={onLogout}>
      <main className="operations-page bill-history-page">
        <header className="operations-heading">
          <div><p className="eyebrow">FRONT OF HOUSE</p><h1>Bill history</h1>
            <p>Review branch bills, request corrections, and audit Admin decisions and payment adjustments. Search up to 367 days at a time.</p>
          </div>
        </header>
        <Alert error={error || loadError} notice={notice} />

        {admin && (
          <section className="operations-panel bill-review-queue">
            <div className="operations-panel-heading"><div><h2>Correction requests</h2><p>Manager requests waiting for Admin review.</p></div>
              <span className="bill-review-count">{pendingCorrections.length} pending</span>
            </div>
            {pendingCorrections.length === 0
              ? <p className="operations-empty">No pending bill corrections.</p>
              : <div className="bill-review-list">{pendingCorrections.map((correction) => (
                <button type="button" className="bill-review-item" key={correction.id} onClick={() => void openCorrection(correction)}>
                  <span><strong>{correction.sale?.reference || 'Bill correction'}</strong><small>{correction.reason}</small></span>
                  <span>{formatDateFromTimestamp(correction.createdAt)} · Review</span>
                </button>
              ))}</div>}
          </section>
        )}

        <section className="operations-panel operations-toolbar bill-history-filters">
          <AppDatePicker label="From" value={from} maxDate={to} onChange={(value) => { setPage(1); setFrom(value) }} />
          <AppDatePicker label="To" value={to} minDate={from} onChange={(value) => { setPage(1); setTo(value) }} />
          <label>Payment status<select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as typeof status) }}>
            <option value="all">All statuses</option><option value="completed">Completed</option><option value="cancelled">Voided</option>
          </select></label>
          <label>Search bill<input type="search" value={search} maxLength={80} placeholder="Invoice reference" onChange={(event) => { setPage(1); setSearch(event.target.value) }} /></label>
          <div className="bill-history-presets" aria-label="Quick date ranges">
            <button type="button" className="production-text-button" onClick={() => chooseDateRange(1)}>Today</button>
            <button type="button" className="production-text-button" onClick={() => chooseDateRange(7)}>Last 7 days</button>
            <button type="button" className="production-text-button" onClick={() => chooseDateRange(30)}>Last 30 days</button>
          </div>
          <span className="bill-history-count">{totalCountLabel}</span>
        </section>

        <section className="operations-panel">
          <div className="operations-panel-heading"><div><h2>Bills</h2><p>Select a bill to inspect payment details and correction history.</p></div></div>
          {loading ? <ApiLoadingIndicator label="Loading bill history…" compact /> : (
            <div className="operations-table-wrap">
              <table className="sfh-table">
                <thead><tr><th>Bill</th><th>Date</th><th>Items</th><th>Payment</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>{bill.reference}</td><td>{formatDateOnly(bill.productionDate)}</td>
                    <td>{bill.items.length}</td><td>{bill.paymentMethod === 'split' ? 'Split tender' : bill.paymentMethod.toUpperCase()}</td>
                    <td>{money(bill.totalAmount)}</td><td><span className={`production-status ${bill.paymentStatus === 'completed' ? 'status-active' : 'status-inactive'}`}>{bill.paymentStatus === 'cancelled' ? 'Voided' : bill.paymentStatus}</span></td>
                    <td><button className="production-text-button" type="button" onClick={() => void openBill(bill.id)}>View / correct</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!bills.length && <p className="operations-empty">No bills found for this date range and filter.</p>}
            </div>
          )}
          <div className="bill-history-pagination">
            <button type="button" className="sfh-button sfh-button-secondary" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <span>Page {page} of {totalPages}</span>
            <button type="button" className="sfh-button sfh-button-secondary" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
          </div>
        </section>
      </main>

      <Dialog open={Boolean(selectedBill)} onClose={() => { setSelectedBill(null); setSelectedCorrection(null) }} maxWidth="md" fullWidth>
        {selectedBill && <section className="bill-detail-dialog">
          <header className="bill-detail-heading"><div><p className="eyebrow">{selectedBill.reference}</p><h2>Bill details</h2>
            <p>{formatDateOnly(selectedBill.productionDate)} · {selectedBill.orderType === 'dine_in' ? 'Dine-in' : 'Takeaway'} · {selectedBill.paymentStatus}</p>
          </div><button type="button" className="production-modal-close" onClick={() => { setSelectedBill(null); setSelectedCorrection(null) }} aria-label="Close bill details">×</button></header>
          <div className="operations-table-wrap"><table className="sfh-table"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>{selectedBill.items.map((item) => <tr key={item.id}><td>{item.menuItemName}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.totalPrice)}</td></tr>)}</tbody>
          </table></div>
          <dl className="bill-detail-totals"><div><dt>Subtotal</dt><dd>{money(selectedBill.subtotal)}</dd></div><div><dt>Discount</dt><dd>{money(selectedBill.discountAmount)}</dd></div>
            <div><dt>Tax</dt><dd>{money(selectedBill.taxAmount)}</dd></div><div><dt>Packing</dt><dd>{money(selectedBill.packingCharge)}</dd></div>
            <div><dt>Paid via {selectedBill.paymentMethod}</dt><dd>{money(selectedBill.totalAmount)}</dd></div><div className="bill-total"><dt>Total</dt><dd>{money(selectedBill.totalAmount)}</dd></div>
          </dl>
          <section className="bill-correction-history"><h3>Correction audit history</h3>
            {selectedBill.corrections.length ? selectedBill.corrections.map((correction) => (
              <article key={correction.id}><strong>{correction.source === 'manager_request' ? 'Manager request' : 'Admin edit'} · {correction.status}</strong>
                <p>{correction.reason}</p>
                {correction.originalSnapshot && <small>
                  Bill total {money(correction.originalSnapshot.totalAmount)}
                  {correction.finalSnapshot ? ` → ${money(correction.finalSnapshot.totalAmount)}` : ''}
                </small>}
                <CorrectionSummary changes={correction.appliedChanges ?? correction.requestedChanges} menuItems={menuItems} />
                <small>Payment adjustment: {correction.settlementStatus.replace('_', ' ')} · {correction.paymentChanges.map((change) => `${change.method} ${Number(change.amount) > 0 ? '+' : ''}${money(change.amount)}`).join(', ') || 'none'}</small>
                {admin && correction.settlementStatus === 'pending' && (
                  <div className="bill-settlement-form">
                    <AppDatePicker label="Settlement date" value={settlementDate} onChange={setSettlementDate} />
                    <label>Settlement note<input value={settlementNote} maxLength={500} onChange={(event) => setSettlementNote(event.target.value)} placeholder="How was the difference settled?" /></label>
                    <button className="sfh-button sfh-button-secondary" type="button" disabled={saving || settlementNote.trim().length < 3} onClick={() => void recordSettlement(correction)}>Record payment adjustment</button>
                  </div>
                )}
              </article>
            )) : <p className="operations-empty">No bill changes have been recorded.</p>}
          </section>

          {selectedCorrection && admin && selectedCorrection.status === 'pending' && (
            <section className="bill-correction-action">
              <h3>Review manager request</h3><p>{selectedCorrection.reason}</p>
              <CorrectionSummary changes={selectedCorrection.requestedChanges} menuItems={menuItems} />
              {proposalEdit
                ? <CorrectionEditor key={`review-${selectedCorrection.id}`} sale={selectedBill} menuItems={menuItems} initialChanges={selectedCorrection.requestedChanges}
                    reasonLabel="Review note (optional)" optionalReason submitLabel="Approve and apply correction" saving={saving} onSubmit={(input) => void submitReview(input)} />
                : null}
              {!proposalEdit && <label className="bill-review-note">Decline reason<input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={500} /></label>}
              {!proposalEdit && <div className="bill-review-actions">
                <button className="sfh-button sfh-button-danger" type="button" disabled={saving || reviewNote.trim().length < 3} onClick={() => void declineCorrection()}>Decline request</button>
                <button className="sfh-button" type="button" disabled={saving} onClick={() => {
                  setProposalEdit(true)
                }}>Edit and approve</button>
              </div>}
            </section>
          )}

          {!selectedCorrection && selectedBill.paymentStatus === 'completed' && (
            admin
              ? <section className="bill-correction-action"><h3>Admin correction</h3>
                  {directEdit
                    ? <CorrectionEditor key={`direct-${selectedBill.id}`} sale={selectedBill} menuItems={menuItems} reasonLabel="Correction reason" submitLabel="Save direct correction" saving={saving} onSubmit={(input) => void submitAdminDirect(input)} />
                    : <button className="sfh-button sfh-button-secondary" type="button" onClick={() => setDirectEdit(true)}>Correct this bill directly</button>}
                </section>
              : <section className="bill-correction-action"><h3>Request a correction</h3>
                  <CorrectionEditor key={`manager-${selectedBill.id}`} sale={selectedBill} menuItems={menuItems} reasonLabel="Why does this bill need correction?" submitLabel="Send request to Admin" saving={saving} onSubmit={(input) => void submitManagerRequest(input)} />
                </section>
          )}
        </section>}
      </Dialog>
    </AdminLayout>
  )
}
