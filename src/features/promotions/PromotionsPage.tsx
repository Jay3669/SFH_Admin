import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BadgePercent, Copy, Pause, Play, RefreshCw } from 'lucide-react'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import type { AuthUser } from '../../types/auth.types'
import {
  clonePromotionalCampaign,
  createPromotionalCampaign,
  getPromotionalCampaignMetrics,
  getPromotionalCampaigns,
  getMembershipTiers,
  getPromotionalCampaignRedemptions,
  saveMembershipTiers,
  setPromotionalCampaignStatus,
  setPromotionalCampaignsStatus,
  updatePromotionalCampaign,
  type CampaignInput,
  type CampaignMetric,
  type CampaignRedemption,
  type CampaignStatus,
  type CampaignType,
  type MembershipTier,
  type PromotionalCampaign,
} from './promotionalCampaignService'
import './promotions.css'

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const segmentOptions = [
  ['new_customers', 'New customers'], ['existing_customers', 'Existing customers'],
  ['first_time_buyers', 'First-time buyers'], ['regular_customers', 'Regular customers'],
  ['high_frequency', 'High-frequency customers'], ['high_spending', 'High-spending customers'],
  ['inactive', 'Inactive customers'], ['birthday', 'Birthday customers'],
  ['festival', 'Festival customers'], ['preorder', 'Pre-order customers'],
  ['silver', 'Silver members'], ['gold', 'Gold members'], ['platinum', 'Platinum members'],
]

type FormState = {
  name: string
  description: string
  code: string
  campaignType: CampaignType
  status: 'draft' | 'scheduled' | 'active' | 'inactive'
  startsAt: string
  endsAt: string
  timezone: string
  weekdays: number[]
  startTime: string
  endTime: string
  blackoutDates: string
  eligibleDates: string
  bookingCutoffAt: string
  fulfillmentTypes: Array<'pickup' | 'delivery'>
  branchIds: string
  categoryIds: string
  menuItemIds: string
  minimumOrderAmount: string
  minimumQuantity: string
  discountType: 'percentage' | 'fixed'
  discountTarget: 'order_subtotal' | 'delivery_fee'
  automaticApplication: boolean
  discountValue: string
  maximumDiscount: string
  maximumBudget: string
  maxEligibleCustomers: string
  priority: string
  maximumUsage: string
  perCustomerUsageLimit: string
  minAdvanceBookingHours: string
  maxAdvanceBookingDays: string
  audience: 'all' | 'selected_customers' | 'segments' | 'new_customers' | 'existing_customers'
  customerIds: string
  segments: string[]
  timeSlots: string
  requiresCollection: boolean
  allowWithGeneralDiscount: boolean
  allowWithOtherCampaign: boolean
  reservationReleaseOnCancellation: boolean
}

function localDateTime(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86400000)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function localDateTimeFrom(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return localDateTime()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

const emptyForm = (): FormState => ({
  name: '', description: '', code: '', campaignType: 'weekly', status: 'draft',
  startsAt: localDateTime(), endsAt: localDateTime(30), timezone: 'Asia/Kolkata',
  weekdays: [], startTime: '', endTime: '', branchIds: '', categoryIds: '', menuItemIds: '',
  blackoutDates: '', eligibleDates: '', bookingCutoffAt: '', fulfillmentTypes: [],
  minimumOrderAmount: '0', minimumQuantity: '1', discountType: 'percentage',
  discountTarget: 'order_subtotal', automaticApplication: false, discountValue: '',
  maximumDiscount: '', maximumBudget: '', maxEligibleCustomers: '', priority: '0',
  maximumUsage: '', perCustomerUsageLimit: '1',
  minAdvanceBookingHours: '24', maxAdvanceBookingDays: '30', audience: 'all',
  customerIds: '', segments: [], timeSlots: '', requiresCollection: false,
  allowWithGeneralDiscount: false, allowWithOtherCampaign: false,
  reservationReleaseOnCancellation: true,
})

function splitIds(value: string) {
  return value.split(',').map((id) => id.trim()).filter(Boolean)
}

function optionalNumber(value: string) {
  return value.trim() ? Number(value) : null
}

function splitTimeslots(value: string) {
  return value.split(',').map((slot) => slot.trim()).filter(Boolean).map((slot) => {
    const [startsAt, endsAt] = slot.split('-').map((time) => time.trim())
    return { startsAt, endsAt }
  })
}

function campaignPayload(form: FormState): CampaignInput {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    code: form.code.trim().toUpperCase(),
    campaignType: form.campaignType,
    status: form.status,
    startsAt: new Date(form.startsAt).toISOString(),
    endsAt: new Date(form.endsAt).toISOString(),
    timezone: form.timezone.trim(),
    configuration: {
      weekdays: form.weekdays,
      startTime: form.startTime || undefined,
      endTime: form.endTime || undefined,
      blackoutDates: splitIds(form.blackoutDates),
      eligibleDates: splitIds(form.eligibleDates),
      bookingCutoffAt: form.bookingCutoffAt ? new Date(form.bookingCutoffAt).toISOString() : null,
      minAdvanceBookingHours: form.campaignType === 'preorder' ? Number(form.minAdvanceBookingHours) : 0,
      maxAdvanceBookingDays: form.campaignType === 'preorder' ? optionalNumber(form.maxAdvanceBookingDays) : null,
      fulfillmentTypes: form.fulfillmentTypes,
      branchIds: splitIds(form.branchIds),
      categoryIds: splitIds(form.categoryIds),
      menuItemIds: splitIds(form.menuItemIds),
      minimumQuantity: Number(form.minimumQuantity),
      minimumOrderAmount: Number(form.minimumOrderAmount),
      discountType: form.discountType,
      discountTarget: form.discountTarget,
      automaticApplication: form.automaticApplication,
      discountValue: Number(form.discountValue),
      maximumDiscount: optionalNumber(form.maximumDiscount),
      maximumBudget: optionalNumber(form.maximumBudget),
      maxEligibleCustomers: optionalNumber(form.maxEligibleCustomers),
      priority: Number(form.priority),
      maximumUsage: optionalNumber(form.maximumUsage),
      perCustomerUsageLimit: optionalNumber(form.perCustomerUsageLimit),
      audience: form.audience,
      customerIds: splitIds(form.customerIds),
      segments: form.segments,
      requiresCollection: form.requiresCollection,
      allowWithGeneralDiscount: form.allowWithGeneralDiscount,
      allowWithOtherCampaign: form.allowWithOtherCampaign,
      festival: form.campaignType === 'festival' ? form.name : null,
      timeSlots: splitTimeslots(form.timeSlots),
      reservationReleaseOnCancellation: form.reservationReleaseOnCancellation,
    },
  }
}

function campaignTypeLabel(type: CampaignType) {
  return type === 'preorder' ? 'Pre-order' : type.charAt(0).toUpperCase() + type.slice(1)
}

export function PromotionsPage({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([])
  const [metrics, setMetrics] = useState<CampaignMetric[]>([])
  const [tiers, setTiers] = useState<MembershipTier[]>([])
  const [tierBenefitsText, setTierBenefitsText] = useState<Record<string, string>>({})
  const [form, setForm] = useState<FormState>(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null)
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([])
  const [redemptions, setRedemptions] = useState<CampaignRedemption[]>([])
  const [redemptionsFor, setRedemptionsFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const reload = useCallback(async () => {
    const [campaignRows, metricRows, tierRows] = await Promise.all([
      getPromotionalCampaigns(),
      getPromotionalCampaignMetrics(),
      getMembershipTiers(),
    ])
    setCampaigns(campaignRows)
    setMetrics(metricRows)
    setTiers(tierRows)
    setTierBenefitsText(Object.fromEntries(tierRows.map((tier) => [tier.id, JSON.stringify(tier.benefits, null, 2)])))
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        await reload()
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Campaigns could not be loaded.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [reload])

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = campaignPayload(form)
      if (editingCampaignId) {
        await updatePromotionalCampaign(editingCampaignId, payload)
      } else {
        await createPromotionalCampaign(payload)
      }
      setForm(emptyForm())
      setEditingCampaignId(null)
      await reload()
      setNotice(editingCampaignId ? 'Campaign rules updated.' : 'Campaign created. The backend enforces its schedule and eligibility rules.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Campaign could not be created.')
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (campaign: PromotionalCampaign, status: CampaignStatus) => {
    const reason = status === 'paused'
      ? window.prompt('Enter the mandatory customer-visible pause reason:')
      : undefined
    if (status === 'paused' && !reason?.trim()) return
    const reactivateValue = status === 'paused'
      ? window.prompt('Optional automatic reactivation (local time, YYYY-MM-DDTHH:mm):')
      : null
    const reactivateTimestamp = reactivateValue?.trim() ? Date.parse(reactivateValue) : Number.NaN
    const reactivateAt = Number.isFinite(reactivateTimestamp) ? new Date(reactivateTimestamp).toISOString() : undefined
    if (reactivateValue?.trim() && (!reactivateAt || reactivateTimestamp <= Date.now())) {
      setError('Enter a valid future date and time for automatic reactivation.')
      return
    }
    setError('')
    setNotice('')
    try {
      await setPromotionalCampaignStatus(campaign.id, status, reason?.trim(), reactivateAt)
      await reload()
      setNotice(`${campaign.name} is now ${status}.`)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Campaign status could not be updated.')
    }
  }

  const changeSelectedStatus = async (status: 'active' | 'inactive' | 'paused') => {
    if (!selectedCampaignIds.length) return
    const reason = status === 'paused'
      ? window.prompt('Enter the mandatory customer-visible pause reason for all selected campaigns:')
      : undefined
    if (status === 'paused' && !reason?.trim()) return
    setError('')
    setNotice('')
    try {
      await setPromotionalCampaignsStatus(selectedCampaignIds, status, reason?.trim())
      const changedCount = selectedCampaignIds.length
      setSelectedCampaignIds([])
      await reload()
      setNotice(`${changedCount} campaign${changedCount === 1 ? '' : 's'} ${status === 'active' ? 'activated' : status === 'paused' ? 'paused' : 'deactivated'}.`)
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Campaign statuses could not be updated.')
    }
  }

  const toggleCampaignSelection = (id: string) => {
    setSelectedCampaignIds((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    )
  }

  const cloneCampaign = async (campaign: PromotionalCampaign) => {
    try {
      await clonePromotionalCampaign(campaign.id)
      await reload()
      setNotice(`${campaign.name} was cloned as a draft.`)
      setError('')
    } catch (cloneError) {
      setError(cloneError instanceof Error ? cloneError.message : 'Campaign could not be cloned.')
    }
  }

  const showRedemptions = async (campaign: PromotionalCampaign) => {
    setError('')
    try {
      const rows = await getPromotionalCampaignRedemptions(campaign.id)
      setRedemptions(rows)
      setRedemptionsFor(campaign.id)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Redemption history could not be loaded.')
    }
  }

  const saveTiers = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const nextTiers = tiers.map((tier) => ({
        name: tier.name,
        minimumMonthlyOrders: Number(tier.minimum_monthly_orders),
        minimumMonthlySpend: Number(tier.minimum_monthly_spend),
        benefits: JSON.parse(tierBenefitsText[tier.id] || '{}') as Record<string, unknown>,
        isActive: tier.is_active,
      }))
      await saveMembershipTiers(nextTiers)
      await reload()
      setNotice('Membership tier thresholds and benefits were saved.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Membership tiers could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const updateTier = (id: string, changes: Partial<MembershipTier>) => {
    setTiers((current) => current.map((tier) => tier.id === id ? { ...tier, ...changes } : tier))
  }

  const editCampaign = (campaign: PromotionalCampaign) => {
    const config = campaign.configuration
    const list = (key: string) => Array.isArray(config[key]) ? (config[key] as Array<string | number>).join(', ') : ''
    setEditingCampaignId(campaign.id)
    setForm({
      name: campaign.name,
      description: campaign.description,
      code: campaign.code,
      campaignType: campaign.campaign_type,
      status: campaign.status === 'paused' ? 'active' : campaign.status === 'inactive' ? 'inactive' : campaign.status,
      startsAt: localDateTimeFrom(campaign.starts_at),
      endsAt: localDateTimeFrom(campaign.ends_at),
      timezone: campaign.timezone,
      weekdays: Array.isArray(config.weekdays) ? config.weekdays as number[] : [],
      startTime: typeof config.startTime === 'string' ? config.startTime : '',
      endTime: typeof config.endTime === 'string' ? config.endTime : '',
      blackoutDates: list('blackoutDates'),
      eligibleDates: list('eligibleDates'),
      bookingCutoffAt: typeof config.bookingCutoffAt === 'string' ? localDateTimeFrom(config.bookingCutoffAt) : '',
      fulfillmentTypes: Array.isArray(config.fulfillmentTypes) ? config.fulfillmentTypes as Array<'pickup' | 'delivery'> : [],
      branchIds: list('branchIds'),
      categoryIds: list('categoryIds'),
      menuItemIds: list('menuItemIds'),
      minimumOrderAmount: String(config.minimumOrderAmount ?? 0),
      minimumQuantity: String(config.minimumQuantity ?? 1),
      discountType: config.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountTarget: config.discountTarget === 'delivery_fee' ? 'delivery_fee' : 'order_subtotal',
      automaticApplication: config.automaticApplication === true,
      discountValue: String(config.discountValue ?? ''),
      maximumDiscount: config.maximumDiscount == null ? '' : String(config.maximumDiscount),
      maximumBudget: config.maximumBudget == null ? '' : String(config.maximumBudget),
      maxEligibleCustomers: config.maxEligibleCustomers == null ? '' : String(config.maxEligibleCustomers),
      priority: String(config.priority ?? 0),
      maximumUsage: config.maximumUsage == null ? '' : String(config.maximumUsage),
      perCustomerUsageLimit: config.perCustomerUsageLimit == null ? '' : String(config.perCustomerUsageLimit),
      minAdvanceBookingHours: String(config.minAdvanceBookingHours ?? 0),
      maxAdvanceBookingDays: config.maxAdvanceBookingDays == null ? '' : String(config.maxAdvanceBookingDays),
      audience: (config.audience as FormState['audience']) || 'all',
      customerIds: list('customerIds'),
      segments: Array.isArray(config.segments) ? config.segments as string[] : [],
      timeSlots: Array.isArray(config.timeSlots)
        ? (config.timeSlots as Array<{ startsAt: string; endsAt: string }>).map((slot) => `${slot.startsAt}-${slot.endsAt}`).join(', ')
        : '',
      requiresCollection: config.requiresCollection === true,
      allowWithGeneralDiscount: config.allowWithGeneralDiscount === true,
      allowWithOtherCampaign: config.allowWithOtherCampaign === true,
      reservationReleaseOnCancellation: config.reservationReleaseOnCancellation !== false,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const totals = [
    ['Campaigns', campaigns.length],
    ['Collections', metrics.reduce((sum, row) => sum + Number(row.collections), 0)],
    ['Redemptions', metrics.reduce((sum, row) => sum + Number(row.redemptions), 0)],
    ['Discount given', `₹${metrics.reduce((sum, row) => sum + Number(row.discount_given), 0).toFixed(2)}`],
  ]

  return (
    <AdminLayout user={user} roleLabel="Administrator" sectionTitle="Promotional campaigns" onLogout={onLogout}>
      <div className="promotions-page">
        <header className="promotions-header">
          <div>
            <p className="promotions-eyebrow">CUSTOMER ENGAGEMENT</p>
            <h1>Promotional campaigns</h1>
            <p>Control weekly specials, member rewards and advance-booking offers from one place.</p>
          </div>
          <button type="button" className="promotions-refresh" onClick={() => void reload()} aria-label="Refresh campaigns">
            <RefreshCw size={18} /> Refresh
          </button>
        </header>
        {error ? <AutoDismissMessage message={error} onDismiss={() => setError('')}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage> : null}
        {notice ? <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage> : null}
        <section className="promotions-metrics" aria-label="Campaign analytics">
          {totals.map(([label, value]) => (
            <div className="promotions-metric" key={String(label)}><span>{label}</span><strong>{value}</strong></div>
          ))}
        </section>
        <section className="promotions-section">
          <div className="promotions-section-heading">
            <h2>Monthly membership tiers</h2>
            <button
              type="button"
              className="promotions-refresh"
              onClick={() => {
                const id = `new-${Date.now()}`
                const tier: MembershipTier = {
                  id,
                  name: 'New tier',
                  minimum_monthly_orders: 0,
                  minimum_monthly_spend: 0,
                  benefits: {},
                  is_active: true,
                }
                setTiers((current) => [...current, tier])
                setTierBenefitsText((current) => ({ ...current, [id]: '{}' }))
              }}
            >Add tier</button>
          </div>
          <p className="promotions-help">Evaluated monthly from completed orders, excluding refunds. This does not change the five-stamp loyalty program.</p>
          <div className="promotions-tier-list">
            {tiers.map((tier) => (
              <div className="promotions-tier" key={tier.id}>
                <label>Tier name<input value={tier.name} onChange={(event) => updateTier(tier.id, { name: event.target.value })} /></label>
                <label>Qualifying orders<input type="number" min="0" step="1" value={tier.minimum_monthly_orders} onChange={(event) => updateTier(tier.id, { minimum_monthly_orders: Number(event.target.value) })} /></label>
                <label>Minimum monthly spend (₹)<input type="number" min="0" step="0.01" value={tier.minimum_monthly_spend} onChange={(event) => updateTier(tier.id, { minimum_monthly_spend: Number(event.target.value) })} /></label>
                <label className="promotions-tier-benefits">Benefits (JSON)<textarea rows={2} value={tierBenefitsText[tier.id] || '{}'} onChange={(event) => setTierBenefitsText((current) => ({ ...current, [tier.id]: event.target.value }))} /></label>
                <label className="promotions-tier-active"><input type="checkbox" checked={tier.is_active} onChange={(event) => updateTier(tier.id, { is_active: event.target.checked })} />Active</label>
              </div>
            ))}
          </div>
          <button type="button" className="promotions-submit" disabled={saving} onClick={() => void saveTiers()}>
            {saving ? 'Saving…' : 'Save membership tiers'}
          </button>
        </section>
        <section className="promotions-section">
          <h2><BadgePercent size={20} /> Create a campaign</h2>
          <form className="promotions-form" onSubmit={(event) => void submit(event)}>
            <label>Campaign name<input required minLength={2} maxLength={160} value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
            <label>{form.automaticApplication ? 'Internal campaign code' : 'Campaign code'}<input required minLength={2} maxLength={48} pattern="[A-Za-z0-9_-]+" value={form.code} onChange={(event) => update('code', event.target.value.toUpperCase())} /></label>
            <label>Type<select value={form.campaignType} onChange={(event) => update('campaignType', event.target.value as CampaignType)}>
              {(['weekly', 'monthly', 'preorder', 'customer', 'festival', 'birthday'] as CampaignType[]).map((type) => <option key={type} value={type}>{campaignTypeLabel(type)}</option>)}
            </select></label>
            <label>Initial status<select value={form.status} onChange={(event) => update('status', event.target.value as FormState['status'])}>
              <option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select></label>
            <label className="promotions-span">Description<textarea rows={2} maxLength={4000} value={form.description} onChange={(event) => update('description', event.target.value)} /></label>
            <label>Starts at<input required type="datetime-local" value={form.startsAt} onChange={(event) => update('startsAt', event.target.value)} /></label>
            <label>Expires at<input required type="datetime-local" value={form.endsAt} onChange={(event) => update('endsAt', event.target.value)} /></label>
            <label>Timezone<input required value={form.timezone} onChange={(event) => update('timezone', event.target.value)} placeholder="Asia/Kolkata" /></label>
            <label>Minimum order (₹)<input type="number" min="0" step="0.01" value={form.minimumOrderAmount} onChange={(event) => update('minimumOrderAmount', event.target.value)} /></label>
            <label>Minimum item quantity<input type="number" min="1" step="1" value={form.minimumQuantity} onChange={(event) => update('minimumQuantity', event.target.value)} /></label>
            <label>Discount type<select value={form.discountType} onChange={(event) => update('discountType', event.target.value as FormState['discountType'])}>
              <option value="percentage">Percentage</option><option value="fixed">Fixed amount</option>
            </select></label>
            <label>Discount value<input required type="number" min="0.01" step="0.01" value={form.discountValue} onChange={(event) => update('discountValue', event.target.value)} /></label>
            <label>Maximum discount (₹)<input type="number" min="0" step="0.01" value={form.maximumDiscount} onChange={(event) => update('maximumDiscount', event.target.value)} placeholder="No cap" /></label>
            <label>Total usage limit<input type="number" min="1" step="1" value={form.maximumUsage} onChange={(event) => update('maximumUsage', event.target.value)} placeholder="Unlimited" /></label>
            <label>Maximum eligible customers<input type="number" min="1" step="1" value={form.maxEligibleCustomers} onChange={(event) => update('maxEligibleCustomers', event.target.value)} placeholder="Unlimited" /></label>
            <label>Maximum discount budget (₹)<input type="number" min="0" step="0.01" value={form.maximumBudget} onChange={(event) => update('maximumBudget', event.target.value)} placeholder="Unlimited" /></label>
            <label>Per-customer limit<input type="number" min="1" step="1" value={form.perCustomerUsageLimit} onChange={(event) => update('perCustomerUsageLimit', event.target.value)} placeholder="Unlimited" /></label>
            <label>Campaign priority<input type="number" min="0" max="10000" step="1" value={form.priority} onChange={(event) => update('priority', event.target.value)} /></label>
            {form.campaignType === 'customer' ? (
              <fieldset className="promotions-span">
                <legend>Welcome offer behavior</legend>
                <div className="promotions-check-grid">
                  <label><input type="checkbox" checked={form.automaticApplication} onChange={(event) => {
                    update('automaticApplication', event.target.checked)
                    if (event.target.checked) update('audience', 'new_customers')
                  }} />Automatically apply as a new-customer welcome offer</label>
                </div>
                {form.automaticApplication ? (
                  <>
                    <p className="promotions-help">Requires an active, identity-verified account and an unused first-order benefit. Customer-facing checkout does not require this internal code.</p>
                    <div className="promotions-inline">
                      <label>Discount target<select value={form.discountTarget} onChange={(event) => update('discountTarget', event.target.value as FormState['discountTarget'])}>
                        <option value="delivery_fee">Delivery fee</option><option value="order_subtotal">Order subtotal</option>
                      </select></label>
                    </div>
                  </>
                ) : null}
              </fieldset>
            ) : null}
            {form.campaignType === 'weekly' ? (
              <fieldset className="promotions-span">
                <legend>Recurring weekdays</legend>
                <div className="promotions-check-grid">{weekdays.map((day, index) => (
                  <label key={day}><input type="checkbox" checked={form.weekdays.includes(index)} onChange={(event) => update('weekdays', event.target.checked ? [...form.weekdays, index].sort() : form.weekdays.filter((value) => value !== index))} />{day}</label>
                ))}</div>
                <div className="promotions-inline">
                  <label>Daily start<input type="time" value={form.startTime} onChange={(event) => update('startTime', event.target.value)} /></label>
                  <label>Daily end<input type="time" value={form.endTime} onChange={(event) => update('endTime', event.target.value)} /></label>
                </div>
              </fieldset>
            ) : null}
            {form.campaignType === 'preorder' ? (
              <>
                <label>Minimum advance hours<input required type="number" min="0" step="1" value={form.minAdvanceBookingHours} onChange={(event) => update('minAdvanceBookingHours', event.target.value)} /></label>
                <label>Maximum advance days<input type="number" min="0" step="1" value={form.maxAdvanceBookingDays} onChange={(event) => update('maxAdvanceBookingDays', event.target.value)} /></label>
                <label>Booking cutoff<input type="datetime-local" value={form.bookingCutoffAt} onChange={(event) => update('bookingCutoffAt', event.target.value)} /></label>
                <label className="promotions-span">Eligible time slots<input value={form.timeSlots} onChange={(event) => update('timeSlots', event.target.value)} placeholder="09:00-12:00, 17:00-20:00" /></label>
              </>
            ) : null}
            <fieldset className="promotions-span">
              <legend>Fulfillment methods</legend>
              <div className="promotions-check-grid">
                {(['pickup', 'delivery'] as const).map((type) => (
                  <label key={type}><input type="checkbox" checked={form.fulfillmentTypes.includes(type)} onChange={(event) => update('fulfillmentTypes', event.target.checked ? [...form.fulfillmentTypes, type] : form.fulfillmentTypes.filter((value) => value !== type))} />{type === 'pickup' ? 'Pickup' : 'Delivery'}</label>
                ))}
              </div>
            </fieldset>
            <label>Eligible dates<input value={form.eligibleDates} onChange={(event) => update('eligibleDates', event.target.value)} placeholder="YYYY-MM-DD, YYYY-MM-DD (all dates if blank)" /></label>
            <label>Blackout dates<input value={form.blackoutDates} onChange={(event) => update('blackoutDates', event.target.value)} placeholder="YYYY-MM-DD, YYYY-MM-DD" /></label>
            <label>Branch IDs<input value={form.branchIds} onChange={(event) => update('branchIds', event.target.value)} placeholder="All or comma-separated IDs" /></label>
            <label>Category IDs<input value={form.categoryIds} onChange={(event) => update('categoryIds', event.target.value)} placeholder="All or comma-separated IDs" /></label>
            <label>Menu item IDs<input value={form.menuItemIds} onChange={(event) => update('menuItemIds', event.target.value)} placeholder="All or comma-separated IDs" /></label>
            <label>Audience<select value={form.audience} onChange={(event) => update('audience', event.target.value as FormState['audience'])}>
              <option value="all">All customers</option><option value="selected_customers">Selected customers</option>
              <option value="segments">Customer segments</option><option value="new_customers">New customers</option>
              <option value="existing_customers">Existing customers</option>
            </select></label>
            {form.audience === 'selected_customers' ? (
              <label className="promotions-span">Customer IDs<input required value={form.customerIds} onChange={(event) => update('customerIds', event.target.value)} placeholder="Comma-separated customer IDs" /></label>
            ) : null}
            {form.audience === 'segments' ? (
              <fieldset className="promotions-span">
                <legend>Eligible customer segments</legend>
                <div className="promotions-check-grid">{segmentOptions.map(([value, label]) => (
                  <label key={value}><input type="checkbox" checked={form.segments.includes(value)} onChange={(event) => update('segments', event.target.checked ? [...form.segments, value] : form.segments.filter((segment) => segment !== value))} />{label}</label>
                ))}</div>
              </fieldset>
            ) : null}
            <fieldset className="promotions-span">
              <legend>Offer rules</legend>
              <div className="promotions-check-grid">
                <label><input type="checkbox" checked={form.requiresCollection} onChange={(event) => update('requiresCollection', event.target.checked)} />Require customers to collect before use</label>
                <label><input type="checkbox" checked={form.allowWithGeneralDiscount} onChange={(event) => update('allowWithGeneralDiscount', event.target.checked)} />Allow stacking with general discount</label>
                <label><input type="checkbox" checked={form.allowWithOtherCampaign} onChange={(event) => update('allowWithOtherCampaign', event.target.checked)} />Allow stacking with another campaign</label>
                <label><input type="checkbox" checked={form.reservationReleaseOnCancellation} onChange={(event) => update('reservationReleaseOnCancellation', event.target.checked)} />Release reserved use when order is cancelled</label>
              </div>
            </fieldset>
            <button type="submit" className="promotions-submit" disabled={saving}>{saving ? 'Saving campaign…' : editingCampaignId ? 'Save campaign changes' : 'Create campaign'}</button>
            {editingCampaignId ? <button type="button" className="promotions-refresh" onClick={() => { setForm(emptyForm()); setEditingCampaignId(null) }}>Cancel edit</button> : null}
          </form>
        </section>
        <section className="promotions-section">
          <h2>Campaign schedule</h2>
          {selectedCampaignIds.length ? (
            <div className="promotions-actions" aria-label="Bulk campaign actions">
              <span>{selectedCampaignIds.length} selected</span>
              <button type="button" onClick={() => void changeSelectedStatus('active')}>Activate selected</button>
              <button type="button" onClick={() => void changeSelectedStatus('inactive')}>Deactivate selected</button>
              <button type="button" onClick={() => void changeSelectedStatus('paused')}>Pause selected</button>
              <button type="button" onClick={() => setSelectedCampaignIds([])}>Clear selection</button>
            </div>
          ) : null}
          {loading ? <ApiLoadingIndicator label="Loading campaigns…" /> : campaigns.length ? (
            <div className="promotions-list">{campaigns.map((campaign) => (
              <article className="promotions-campaign" key={campaign.id}>
                <label className="promotions-select-campaign"><input type="checkbox" checked={selectedCampaignIds.includes(campaign.id)} onChange={() => toggleCampaignSelection(campaign.id)} />Select</label>
                <div className="promotions-campaign-main">
                  <div className="promotions-campaign-title">
                    <h3>{campaign.name}</h3><span className={`promotions-status promotions-status-${campaign.status}`}>{campaign.status}</span>
                  </div>
                  <p>{campaign.code} · {campaignTypeLabel(campaign.campaign_type)} · {new Date(campaign.starts_at).toLocaleString()} – {new Date(campaign.ends_at).toLocaleString()}</p>
                  {campaign.pause_reason ? <p className="promotions-pause-reason">Customer-visible pause reason: {campaign.pause_reason}</p> : null}
                  {campaign.reactivate_at ? <p>Automatic reactivation: {new Date(campaign.reactivate_at).toLocaleString()}</p> : null}
                  <small>{campaign.redemptions || 0} redemptions · ₹{Number(campaign.discount_given || 0).toFixed(2)} discount</small>
                </div>
                <div className="promotions-actions">
                  <button type="button" disabled={campaign.status === 'paused'} onClick={() => editCampaign(campaign)}>Edit</button>
                  {campaign.status === 'active' || campaign.status === 'scheduled'
                    ? <button type="button" onClick={() => void changeStatus(campaign, 'paused')}><Pause size={16} /> Pause</button>
                    : <button type="button" onClick={() => void changeStatus(campaign, 'active')}><Play size={16} /> Activate</button>}
                  <button type="button" onClick={() => void cloneCampaign(campaign)}><Copy size={16} /> Clone</button>
                  <button type="button" onClick={() => void showRedemptions(campaign)}>Redemption history</button>
                </div>
              </article>
            ))}</div>
          ) : <p>No campaigns created yet.</p>}
        </section>
        {redemptionsFor ? (
          <section className="promotions-section">
            <div className="promotions-section-heading">
              <h2>Redemption history · {campaigns.find((campaign) => campaign.id === redemptionsFor)?.name || ''}</h2>
              <div className="promotions-actions">
                <button type="button" onClick={() => {
                  const header = ['status', 'discount_amount', 'order_id', 'reserved_at', 'redeemed_at', 'first_name', 'last_name', 'email', 'phone_number']
                  const rows = redemptions.map((redemption) => header.map((key) => String(redemption[key as keyof CampaignRedemption] ?? ''))
                    .map((value) => `"${value.replace(/"/g, '""')}"`).join(','))
                  const blob = new Blob([[header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' })
                  const url = URL.createObjectURL(blob)
                  const link = document.createElement('a')
                  link.href = url
                  link.download = 'welcome-offer-redemptions.csv'
                  link.click()
                  URL.revokeObjectURL(url)
                }}>Export CSV</button>
                <button type="button" onClick={() => setRedemptionsFor(null)}>Close</button>
              </div>
            </div>
            <div className="promotions-table-wrap">
              <table className="promotions-table">
                <thead><tr><th>Customer</th><th>Contact</th><th>Status</th><th>Discount</th><th>Reserved at</th><th>Order</th></tr></thead>
                <tbody>{redemptions.map((redemption) => (
                  <tr key={redemption.id}>
                    <td>{redemption.first_name} {redemption.last_name || ''}</td>
                    <td>{redemption.email || redemption.phone_number || '—'}</td>
                    <td>{redemption.status}</td>
                    <td>₹{Number(redemption.discount_amount).toFixed(2)}</td>
                    <td>{new Date(redemption.reserved_at).toLocaleString()}</td>
                    <td>{redemption.order_id || '—'}</td>
                  </tr>
                ))}</tbody>
              </table>
              {!redemptions.length ? <p>No customers have reserved or redeemed this offer.</p> : null}
            </div>
          </section>
        ) : null}
        <section className="promotions-section">
          <h2>Performance by campaign</h2>
          <div className="promotions-table-wrap">
            <table className="promotions-table">
              <thead><tr><th>Campaign</th><th>Collections</th><th>Redemptions</th><th>Revenue</th><th>Discount</th><th>Avg. order</th></tr></thead>
              <tbody>{metrics.map((metric) => (
                <tr key={metric.campaign_id}>
                  <td>{metric.name}<small>{metric.code}</small></td>
                  <td>{metric.collections}</td><td>{metric.redemptions}</td>
                  <td>₹{Number(metric.revenue_generated).toFixed(2)}</td>
                  <td>₹{Number(metric.discount_given).toFixed(2)}</td>
                  <td>₹{Number(metric.average_order_value).toFixed(2)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}