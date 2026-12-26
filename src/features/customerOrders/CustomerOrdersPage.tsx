import { useCallback, useEffect, useState } from 'react'
import { Check, CircleDollarSign, Clock3, RefreshCw, X } from 'lucide-react'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import type { AuthUser } from '../../types/auth.types'
import {
  getCustomerOrders,
  getCustomerPaymentProof,
  updateCustomerOrder,
  type CustomerOrder,
} from './customerOrdersService'
import './customerOrders.css'

const money = (value: number | string) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(Number(value) || 0)

const statusLabel = (value: string) => value.replaceAll('_', ' ').toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase())

function nextStatus(order: CustomerOrder) {
  const choices: Record<string, string> = {
    PENDING: 'CONFIRMED',
    CONFIRMED: 'PREPARING',
    PREPARING: 'READY',
    READY: order.fulfillment_type === 'delivery' ? 'OUT_FOR_DELIVERY' : 'COMPLETED',
    OUT_FOR_DELIVERY: 'COMPLETED',
  }
  return choices[order.status]
}

function customerAddress(order: CustomerOrder) {
  const address = order.delivery_address_snapshot
  return [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.state,
    address.postal_code,
  ].filter((part): part is string => typeof part === 'string' && Boolean(part)).join(', ')
}

export function CustomerOrdersPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [verificationNotes, setVerificationNotes] = useState<Record<string, string>>({})
  const [proofUrl, setProofUrl] = useState<string | null>(null)

  const loadOrders = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    try {
      setOrders(await getCustomerOrders())
      setError('')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Customer orders could not be loaded.')
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    let initialLoad = true
    const refreshOrders = async () => {
      try {
        const nextOrders = await getCustomerOrders()
        if (active) {
          setOrders(nextOrders)
          setError('')
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Customer orders could not be loaded.')
        }
      } finally {
        if (active && initialLoad) {
          initialLoad = false
          setLoading(false)
        }
      }
    }
    void refreshOrders()
    const timer = window.setInterval(() => void refreshOrders(), 20_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => () => {
    if (proofUrl) URL.revokeObjectURL(proofUrl)
  }, [proofUrl])

  async function runOrderAction(order: CustomerOrder, update: { status?: string; paymentStatus?: string }) {
    setBusyOrderId(String(order.id))
    setError('')
    setNotice('')
    try {
      const verificationNote = update.paymentStatus
        ? verificationNotes[String(order.id)]?.trim() || null
        : undefined
      await updateCustomerOrder(order.id, { ...update, verificationNote })
      setNotice(`Order ${order.order_number} updated.`)
      await loadOrders()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The order could not be updated.')
    } finally {
      setBusyOrderId(null)
    }
  }

  async function showProof(order: CustomerOrder) {
    setError('')
    try {
      const blob = await getCustomerPaymentProof(order.id)
      setProofUrl((current) => {
        if (current) URL.revokeObjectURL(current)
        return URL.createObjectURL(blob)
      })
    } catch (proofError) {
      setError(proofError instanceof Error ? proofError.message : 'The payment screenshot could not be loaded.')
    }
  }

  return (
    <AdminLayout
      user={user}
      roleLabel={user.role === 'admin' ? 'Administrator' : 'Manager'}
      sectionTitle="Customer orders"
      onLogout={onLogout}
    >
      <main className="customer-orders-page">
        <header className="customer-orders-heading">
          <div>
            <p className="eyebrow">ONLINE FULFILMENT</p>
            <h1>Customer orders</h1>
            <p>Review incoming orders, verify manual UPI payments, and advance fulfilment status.</p>
          </div>
          <button className="sfh-button sfh-button-secondary" type="button" onClick={() => void loadOrders(true)} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
        </header>
        {error && <AutoDismissMessage message={error}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage>}
        {notice && <AutoDismissMessage message={notice}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}
        {loading ? <ApiLoadingIndicator label="Loading customer orders…" /> : (
          <section className="customer-order-list" aria-label="Customer orders">
            {orders.map((order) => {
              const orderId = String(order.id)
              const transition = nextStatus(order)
              return (
                <article className="customer-order-card" key={order.id}>
                  <div className="customer-order-top">
                    <div>
                      <p className="customer-order-number">{order.order_number}</p>
                      <p className="customer-order-person">{[order.first_name, order.last_name].filter(Boolean).join(' ') || 'Customer'} · {order.phone_number || 'No phone'}</p>
                      <p className="customer-order-branch">{order.branch_name} · {order.fulfillment_type === 'pickup' ? 'Pickup' : 'Delivery'}</p>
                    </div>
                    <div className="customer-order-total"><span>Total</span><strong>{money(order.total_amount)}</strong></div>
                  </div>
                  {order.fulfillment_type === 'delivery' && (
                    <p className="customer-order-address">{customerAddress(order) || 'Delivery address unavailable'}</p>
                  )}
                  <ul className="customer-order-items">
                    {order.items.map((item, index) => (
                      <li key={`${order.id}-${index}`}>
                        <span>{item.name} <small>× {item.quantity}</small></span>
                        <strong>{money(item.lineTotal)}</strong>
                      </li>
                    ))}
                    <li><span>Subtotal</span><strong>{money(order.subtotal)}</strong></li>
                    {Number(order.discount_amount) > 0 && (
                      <li><span>Discount</span><strong>−{money(order.discount_amount)}</strong></li>
                    )}
                    {Number(order.tax_amount) > 0 && (
                      <li><span>Tax</span><strong>{money(order.tax_amount)}</strong></li>
                    )}
                    {Number(order.delivery_charge) > 0 && (
                      <li><span>Delivery</span><strong>{money(order.delivery_charge)}</strong></li>
                    )}
                  </ul>
                  <div className="customer-order-meta">
                    <span className={`customer-order-status customer-order-status-${order.status.toLowerCase()}`}>
                      <Clock3 size={14} /> {statusLabel(order.status)}
                    </span>
                    <span className={`customer-payment-status customer-payment-status-${order.payment_status.toLowerCase()}`}>
                      <CircleDollarSign size={14} /> {statusLabel(order.payment_status)}
                    </span>
                    <span>{statusLabel(order.payment_method)}</span>
                    <span>{new Date(order.created_at).toLocaleString('en-IN')}</span>
                  </div>
                  {order.audit_history.length > 0 && (
                    <details className="customer-order-audit">
                      <summary>Audit history ({order.audit_history.length})</summary>
                      <ul>
                        {order.audit_history.map((entry, index) => (
                          <li key={`${entry.created_at}-${index}`}>
                            <strong>{statusLabel(entry.action)}</strong>
                            <span>{entry.actor_name || 'System'} · {new Date(entry.created_at).toLocaleString('en-IN')}</span>
                            <code>{JSON.stringify(entry.changes)}</code>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {order.payment_method === 'upi' && order.payment_proof_id != null && (
                    <div className="customer-order-proof">
                      <div>
                        <strong>UPI reference</strong>
                        <span>{order.transaction_reference || 'No transaction reference supplied'}</span>
                      </div>
                      <button className="sfh-button sfh-button-secondary" type="button" onClick={() => void showProof(order)}>
                        View proof
                      </button>
                      {order.payment_status === 'PENDING_VERIFICATION' && (
                        <div className="customer-order-verification">
                          <label>
                            Verification note
                            <input
                              value={verificationNotes[orderId] ?? ''}
                              onChange={(event) => setVerificationNotes((current) => ({
                                ...current,
                                [orderId]: event.target.value,
                              }))}
                              maxLength={500}
                              placeholder="Optional note"
                            />
                          </label>
                          <button
                            className="sfh-button"
                            type="button"
                            disabled={busyOrderId === orderId}
                            onClick={() => void runOrderAction(order, { paymentStatus: 'PAID' })}
                          >
                            <Check size={15} /> Verify paid
                          </button>
                          <button
                            className="sfh-button sfh-button-danger"
                            type="button"
                            disabled={busyOrderId === orderId}
                            onClick={() => void runOrderAction(order, { paymentStatus: 'FAILED' })}
                          >
                            <X size={15} /> Reject proof
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="customer-order-actions">
                    {transition && (
                      <button
                        className="sfh-button"
                        type="button"
                        disabled={busyOrderId === orderId || (order.payment_method === 'upi' && order.status === 'PENDING' && order.payment_status !== 'PAID')}
                        onClick={() => void runOrderAction(order, { status: transition })}
                      >
                        Mark {statusLabel(transition)}
                      </button>
                    )}
                    {['PENDING', 'CONFIRMED'].includes(order.status) && (
                      <button
                        className="sfh-button sfh-button-danger"
                        type="button"
                        disabled={busyOrderId === orderId}
                        onClick={() => void runOrderAction(order, { status: 'CANCELLED' })}
                      >
                        Cancel order
                      </button>
                    )}
                    {order.status === 'CANCELLED' && order.payment_status === 'PAID' && (
                      <button
                        className="sfh-button sfh-button-danger"
                        type="button"
                        disabled={busyOrderId === orderId}
                        onClick={() => void runOrderAction(order, { paymentStatus: 'REFUNDED' })}
                      >
                        Mark refunded
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
            {orders.length === 0 && <div className="customer-orders-empty">No customer orders have been placed.</div>}
          </section>
        )}
        {proofUrl && (
          <div className="customer-proof-modal" role="dialog" aria-modal="true" aria-label="Payment screenshot" onClick={() => setProofUrl(null)}>
            <button type="button" aria-label="Close payment screenshot" onClick={() => setProofUrl(null)}><X size={20} /></button>
            <img src={proofUrl} alt="Customer-submitted UPI payment screenshot" onClick={(event) => event.stopPropagation()} />
          </div>
        )}
      </main>
    </AdminLayout>
  )
}
