import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { CalendarDays, CircleDollarSign, CreditCard, ReceiptText, ShoppingBag } from 'lucide-react'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AppSelect } from '../../components/common/AppSelect'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import type { AuthUser } from '../../types/auth.types'
import { getNumericInputError, type NumericInputConstraints } from '../../utils/validators'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import {
  DEFAULT_REGIONAL_FORMAT,
  formatDateOnly,
  formatTimeOnly,
  type RegionalFormat,
} from '../../utils/dateFormatting'
import {
  getApplicationSettings,
  updateApplicationSettings,
  updateRegionalSettings,
} from './settingsService'
import { DEFAULT_APPLICATION_SETTINGS as defaultSettings } from './settingsDefaults'
import type {
  AdditionalChargeSetting,
  ApplicationSettings,
  CustomerOrderingBranch,
  CustomerOrderingSettings,
  PaymentTender,
} from './settings.types'
import './settings.css'
import {
  getBranchInvestmentSettings,
  updateBranchInvestmentSettings,
} from '../branchInvestment/branchInvestmentService'
import type {
  BranchInvestmentSettings,
} from '../branchInvestment/branchInvestment.types'
import { getBranches } from '../branches/branchService'

const normalizeSettings = (settings: ApplicationSettings): ApplicationSettings => ({
  ...settings,
  billing: {
    ...settings.billing,
    packingCharge: {
      ...defaultSettings.billing.packingCharge,
      ...settings.billing.packingCharge,
    },
  },
  staff: { ...defaultSettings.staff, ...settings.staff },
  regional: { ...defaultSettings.regional, ...settings.regional },
  customerOrdering: {
    ...defaultSettings.customerOrdering,
    ...settings.customerOrdering,
    paymentMethods: {
      ...defaultSettings.customerOrdering.paymentMethods,
      ...settings.customerOrdering.paymentMethods,
    },
    upi: { ...defaultSettings.customerOrdering.upi, ...settings.customerOrdering.upi },
  },
})

const requestError = (error: unknown) =>
  error instanceof Error ? error.message : 'The settings request could not be completed.'

const paymentLabels: Record<PaymentTender, string> = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
}

const settingsSections = [
  { id: 'billing-settings', label: 'Billing & numbering', icon: ReceiptText },
  { id: 'payment-settings', label: 'Payments', icon: CreditCard },
  { id: 'customer-ordering-settings', label: 'Customer ordering', icon: ShoppingBag },
  { id: 'regional-settings', label: 'Date & time', icon: CalendarDays },
  { id: 'branch-investment-settings', label: 'Branch investment', icon: CircleDollarSign },
]

function SettingSwitch({
  checked,
  label,
  onChange,
  disabled = false,
}: {
  checked: boolean
  label: string
  onChange: () => void
  disabled?: boolean
}) {
  return (
    <button
      className="sfh-switch"
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
    />
  )
}

export function SettingsPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const { regional, setRegional } = useDateTimeFormat()
  const [settings, setSettings] = useState<ApplicationSettings>(defaultSettings)
  const [activeBranches, setActiveBranches] = useState<Array<{ id: string; name: string }>>([])
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activeSection, setActiveSection] = useState(settingsSections[0].id)
  const [regionalDraft, setRegionalDraft] = useState<RegionalFormat | null>(null)
  const [numericDrafts, setNumericDrafts] = useState<Record<string, string>>({})
  const currentRegional = regionalDraft ?? regional

  useEffect(() => {
    let active = true
    Promise.all([getApplicationSettings(), getBranches()])
      .then(([response, branchResponse]) => {
        if (!response.data) throw new Error('The server returned no application settings.')
        if (!active) return
        const branches = branchResponse.data.map(({ id, name }) => ({ id, name }))
        const loadedSettings = normalizeSettings(response.data.settings)
        const configuredBranches = new Map(
          loadedSettings.customerOrdering.branches.map((branch) => [branch.branchId, branch]),
        )
        const branchRouting = branches.map(({ id }, index): CustomerOrderingBranch =>
          configuredBranches.get(id) ?? {
            branchId: id,
            priority: index + 1,
            latitude: null,
            longitude: null,
            pickupEnabled: false,
            deliveryEnabled: false,
            maxOpenOrders: 0,
          })
        const knownBranchIds = new Set(branches.map(({ id }) => id))
        loadedSettings.customerOrdering.branches = [
          ...branchRouting,
          ...loadedSettings.customerOrdering.branches.filter((branch) => !knownBranchIds.has(branch.branchId)),
        ]
        setActiveBranches(branches)
        setSettings(loadedSettings)
        if (response.data.nextInvoiceNumber) {
          setNextInvoiceNumber(response.data.nextInvoiceNumber)
        }
        setRegional(response.data.settings.regional)
        setError('')
      })
      .catch((loadError: unknown) => {
        if (!active) return
        console.error('Saved settings could not be loaded; defaults are being used.', loadError)
        setSettings(defaultSettings)
        setRegional(defaultSettings.regional)
        setError('Saved settings could not be loaded. Defaults are being used.')
      })
    return () => { active = false }
  }, [setRegional])

  function updateRegionalDraft(update: Partial<RegionalFormat>) {
    setRegionalDraft((current) => ({ ...regional, ...current, ...update }))
  }

  function updateCharge(id: string, update: Partial<AdditionalChargeSetting>) {
    setSettings((current) => ({
      ...current,
      billing: {
        ...current.billing,
        additionalCharges: current.billing.additionalCharges.map((charge) =>
          charge.id === id ? { ...charge, ...update } : charge),
      },
    }))
  }

  function updateCustomerOrdering(update: Partial<CustomerOrderingSettings>) {
    setSettings((current) => ({
      ...current,
      customerOrdering: { ...current.customerOrdering, ...update },
    }))
  }

  function updateCustomerOrderingBranch(branchId: string, update: Partial<CustomerOrderingBranch>) {
    setSettings((current) => ({
      ...current,
      customerOrdering: {
        ...current.customerOrdering,
        branches: current.customerOrdering.branches.map((branch) =>
          branch.branchId === branchId ? { ...branch, ...update } : branch),
      },
    }))
  }

  function selectQrImage(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP QR image.')
      return
    }
    if (file.size > 500 * 1024) {
      setError('The QR image must be no larger than 500 KB.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setError('The QR image could not be read. Choose it again and retry.')
        return
      }
      const imageData = reader.result
      setSettings((current) => ({
        ...current,
        customerOrdering: {
          ...current.customerOrdering,
          upi: { ...current.customerOrdering.upi, qrImageUrl: imageData },
        },
      }))
      setError('')
    }
    reader.onerror = () => setError('The QR image could not be read. Choose it again and retry.')
    reader.readAsDataURL(file)
  }

  function setNumericDraft(key: string, value: string, updateValue: (value: number) => void) {
    setNumericDrafts((current) => ({ ...current, [key]: value }))
    if (value === '') return
    const number = Number(value)
    if (Number.isFinite(number)) updateValue(number)
  }

  function commitNumericDraft(key: string, onEmpty: () => void, constraints: NumericInputConstraints) {
    const draft = numericDrafts[key]
    if (draft === undefined) return
    if (draft !== '' && getNumericInputError(draft, constraints)) return
    if (draft === '') onEmpty()
    setNumericDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([draftKey]) => draftKey !== key)))
  }

  function addCharge() {
    if (settings.billing.additionalCharges.length >= 10) return
    const charge: AdditionalChargeSetting = {
      id: crypto.randomUUID(),
      name: '',
      enabled: false,
      calculationType: 'fixed',
      amount: 0,
    }
    setSettings((current) => ({
      ...current,
      billing: {
        ...current.billing,
        additionalCharges: [...current.billing.additionalCharges, charge],
      },
    }))
  }

  function togglePaymentMethod(method: PaymentTender) {
    setSettings((current) => {
      const enabledMethods = {
        ...current.payments.enabledMethods,
        [method]: !current.payments.enabledMethods[method],
      }
      const enabledCount = Object.values(enabledMethods).filter(Boolean).length
      return {
        ...current,
        payments: {
          enabledMethods,
          allowSplit: current.payments.allowSplit && enabledCount >= 2,
        },
      }
    })
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (activeSection === 'regional-settings') {
        const savedRegional = await updateRegionalSettings(currentRegional)
        setRegional(savedRegional)
        setRegionalDraft(null)
        setNotice('Date and time formats saved and now apply throughout the application.')
        return
      }

      const customerOrdering = settings.customerOrdering
      if (customerOrdering.enabled && customerOrdering.pickupEnabled &&
        !customerOrdering.branches.some((branch) => branch.pickupEnabled)) {
        throw new Error('Enable pickup routing for at least one active branch.')
      }
      if (customerOrdering.enabled && customerOrdering.deliveryEnabled) {
        if (customerOrdering.deliveryRadiusKm <= 0) {
          throw new Error('Set a delivery radius before enabling delivery.')
        }
        if (!customerOrdering.branches.some((branch) =>
          branch.deliveryEnabled && branch.latitude !== null && branch.longitude !== null)) {
          throw new Error('Enable delivery routing and enter coordinates for at least one active branch.')
        }
      }

      const response = await updateApplicationSettings(settings)
      if (!response.data) throw new Error('The server returned no saved settings.')
      const savedSettings = normalizeSettings(response.data.settings)
      setSettings(savedSettings)
      setRegional(savedSettings.regional)
      if (response.data.nextInvoiceNumber) {
        setNextInvoiceNumber(response.data.nextInvoiceNumber)
      }
      setNotice('Settings saved. Date and time formats now apply across the application.')
    } catch (saveError) {
      setError(requestError(saveError))
    } finally {
      setSaving(false)
    }
  }

  const enabledPaymentCount = Object.values(settings.payments.enabledMethods).filter(Boolean).length
  const previewNumber = `${settings.billing.invoicePrefix}-${nextInvoiceNumber.padStart(6, '0')}`

  return (
    <AdminLayout
      user={user}
      roleLabel="Administrator"
      sectionTitle="Settings"
      onLogout={onLogout}
    >
      <main className="settings-page">
        <header className="settings-heading">
          <div>
            <p className="eyebrow">WORKSPACE PREFERENCES</p>
            <h1>Settings</h1>
            <p>Manage billing, staff IDs, payment methods, and regional formats.</p>
          </div>
        </header>

        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage>}
        {notice && <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}
        <div className="settings-layout">
          <nav className="settings-subnav" aria-label="Settings sections">
            <p className="settings-subnav-label">PREFERENCES</p>
            {settingsSections.map(({ id, label, icon: SectionIcon }) => (
              <button
                type="button"
                id={`${id}-nav`}
                className={`settings-subnav-link${activeSection === id ? ' active' : ''}`}
                key={id}
                aria-current={activeSection === id ? 'page' : undefined}
                onClick={() => setActiveSection(id)}
              >
                <span className="settings-subnav-icon"><SectionIcon size={17} /></span>
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="settings-content">
          {activeSection === 'branch-investment-settings'
            ? <BranchInvestmentSettingsSection />
            : <form className="settings-form" onSubmit={(event) => void saveSettings(event)}>
            {activeSection === 'customer-ordering-settings' && <section className="settings-card settings-section" id="customer-ordering-settings" role="region" aria-labelledby="customer-ordering-settings-nav">
              <div className="settings-card-heading">
                <div><p className="settings-overline">CUSTOMER APP</p><h2>Online ordering</h2></div>
                <span className="settings-status">Branch details stay internal</span>
              </div>
              <p className="settings-preview">
                Configure customer checkout, server-calculated charges and internal fulfilment routing. Ordering stays disabled until you enable it.
              </p>
              <div className="settings-rule">
                <div className="settings-rule-copy"><strong>Enable customer ordering</strong><span>Customers may place orders after at least one fulfilment route and payment method are configured.</span></div>
                <SettingSwitch
                  checked={settings.customerOrdering.enabled}
                  label="Enable customer ordering"
                  onChange={() => updateCustomerOrdering({ enabled: !settings.customerOrdering.enabled })}
                />
              </div>
              <div className="settings-option-list">
                <div className="settings-rule">
                  <div className="settings-rule-copy"><strong>Pickup</strong><span>Allow customers to collect orders at a restaurant location.</span></div>
                  <SettingSwitch
                    checked={settings.customerOrdering.pickupEnabled}
                    label="Enable pickup ordering"
                    disabled={!settings.customerOrdering.enabled}
                    onChange={() => updateCustomerOrdering({ pickupEnabled: !settings.customerOrdering.pickupEnabled })}
                  />
                </div>
                <div className="settings-rule">
                  <div className="settings-rule-copy"><strong>Delivery</strong><span>Route deliveries to the nearest configured eligible location.</span></div>
                  <SettingSwitch
                    checked={settings.customerOrdering.deliveryEnabled}
                    label="Enable delivery ordering"
                    disabled={!settings.customerOrdering.enabled}
                    onChange={() => updateCustomerOrdering({ deliveryEnabled: !settings.customerOrdering.deliveryEnabled })}
                  />
                </div>
              </div>
              <div className="settings-grid">
                <label>Tax rate (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={settings.customerOrdering.taxRate}
                    onChange={(event) => updateCustomerOrdering({ taxRate: Number(event.target.value) })}
                  />
                </label>
                <label>Discount rate (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={settings.customerOrdering.discountPercent}
                    onChange={(event) => updateCustomerOrdering({ discountPercent: Number(event.target.value) })}
                  />
                </label>
                <label>Minimum order (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={settings.customerOrdering.minimumOrder}
                    onChange={(event) => updateCustomerOrdering({ minimumOrder: Number(event.target.value) })}
                  />
                </label>
                <label>Delivery charge (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!settings.customerOrdering.deliveryEnabled}
                    value={settings.customerOrdering.deliveryCharge}
                    onChange={(event) => updateCustomerOrdering({ deliveryCharge: Number(event.target.value) })}
                  />
                </label>
                <label>Delivery radius (km)
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="0.1"
                    disabled={!settings.customerOrdering.deliveryEnabled}
                    value={settings.customerOrdering.deliveryRadiusKm}
                    onChange={(event) => updateCustomerOrdering({ deliveryRadiusKm: Number(event.target.value) })}
                  />
                </label>
              </div>
              <div className="settings-subheading"><div><h3>Customer payment methods</h3><p>UPI remains pending until authorized staff verifies the submitted proof.</p></div></div>
              {([
                ['payAtRestaurant', 'Pay at restaurant', 'Pickup orders paid at collection.'],
                ['cashOnDelivery', 'Cash on delivery', 'Delivery orders paid in cash on delivery.'],
                ['upi', 'Manual UPI', 'Customer submits a transaction reference and screenshot for verification.'],
              ] as const).map(([key, label, description]) => (
                <div className="settings-rule" key={key}>
                  <div className="settings-rule-copy"><strong>{label}</strong><span>{description}</span></div>
                  <SettingSwitch
                    checked={settings.customerOrdering.paymentMethods[key]}
                    label={`Enable ${label}`}
                    disabled={!settings.customerOrdering.enabled}
                    onChange={() => updateCustomerOrdering({
                      paymentMethods: {
                        ...settings.customerOrdering.paymentMethods,
                        [key]: !settings.customerOrdering.paymentMethods[key],
                      },
                    })}
                  />
                </div>
              ))}
              {settings.customerOrdering.paymentMethods.upi && (
                <div className="settings-grid">
                  <label>Restaurant UPI ID
                    <input
                      value={settings.customerOrdering.upi.id}
                      onChange={(event) => updateCustomerOrdering({
                        upi: { ...settings.customerOrdering.upi, id: event.target.value },
                      })}
                      maxLength={120}
                      autoComplete="off"
                    />
                  </label>
                  <label className="settings-qr-upload">QR image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={selectQrImage}
                    />
                    <small>Upload JPEG, PNG, or WebP (maximum 500 KB).</small>
                  </label>
                  {settings.customerOrdering.upi.qrImageUrl && (
                    <div className="settings-qr-preview">
                      <img src={settings.customerOrdering.upi.qrImageUrl} alt="UPI QR code preview" />
                      <button
                        className="settings-remove-button"
                        type="button"
                        onClick={() => updateCustomerOrdering({
                          upi: { ...settings.customerOrdering.upi, qrImageUrl: '' },
                        })}
                      >
                        Remove QR image
                      </button>
                    </div>
                  )}
                  <label className="settings-wide-field">Payment instructions
                    <textarea
                      value={settings.customerOrdering.upi.instructions}
                      onChange={(event) => updateCustomerOrdering({
                        upi: { ...settings.customerOrdering.upi, instructions: event.target.value },
                      })}
                      maxLength={1000}
                      rows={3}
                    />
                  </label>
                </div>
              )}
              <div className="settings-subheading"><div><h3>Internal fulfilment locations</h3><p>Coordinates power distance checks; branch details are never returned to customers.</p></div></div>
              {activeBranches.map((branch, index) => {
                const routing = settings.customerOrdering.branches.find((entry) => entry.branchId === branch.id)
                if (!routing) return null
                return (
                  <article className="settings-charge" key={branch.id}>
                    <div className="settings-charge-title">
                      <strong>{branch.name}</strong>
                      <label className="settings-inline-field">Routing priority
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={routing.priority}
                          onChange={(event) => updateCustomerOrderingBranch(branch.id, {
                            priority: Number(event.target.value || index + 1),
                          })}
                        />
                      </label>
                    </div>
                    <div className="settings-rule">
                      <div className="settings-rule-copy"><strong>Accept pickup orders</strong><span>Allow this location to fulfil customer pickup orders.</span></div>
                      <SettingSwitch
                        checked={routing.pickupEnabled}
                        label={`Enable pickup routing for ${branch.name}`}
                        disabled={!settings.customerOrdering.enabled || !settings.customerOrdering.pickupEnabled}
                        onChange={() => updateCustomerOrderingBranch(branch.id, { pickupEnabled: !routing.pickupEnabled })}
                      />
                    </div>
                    <div className="settings-rule">
                      <div className="settings-rule-copy"><strong>Accept delivery orders</strong><span>Include this location in nearest-location delivery routing.</span></div>
                      <SettingSwitch
                        checked={routing.deliveryEnabled}
                        label={`Enable delivery routing for ${branch.name}`}
                        disabled={!settings.customerOrdering.enabled || !settings.customerOrdering.deliveryEnabled}
                        onChange={() => updateCustomerOrderingBranch(branch.id, { deliveryEnabled: !routing.deliveryEnabled })}
                      />
                    </div>
                    <div className="settings-grid">
                      <label>Latitude
                        <input
                          type="number"
                          min="-90"
                          max="90"
                          step="any"
                          value={routing.latitude ?? ''}
                          onChange={(event) => updateCustomerOrderingBranch(branch.id, {
                            latitude: event.target.value === '' ? null : Number(event.target.value),
                          })}
                        />
                      </label>
                      <label>Longitude
                        <input
                          type="number"
                          min="-180"
                          max="180"
                          step="any"
                          value={routing.longitude ?? ''}
                          onChange={(event) => updateCustomerOrderingBranch(branch.id, {
                            longitude: event.target.value === '' ? null : Number(event.target.value),
                          })}
                        />
                      </label>
                      <label>Maximum open orders (0 = unlimited)
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={routing.maxOpenOrders}
                          onChange={(event) => updateCustomerOrderingBranch(branch.id, {
                            maxOpenOrders: Number(event.target.value),
                          })}
                        />
                      </label>
                    </div>
                  </article>
                )
              })}
              {activeBranches.length === 0 && <p className="settings-muted">No active branches are available for routing configuration.</p>}
              <div className="settings-save-row">
                <p>Customers see the unified menu only; the API validates every final total and routing choice.</p>
                <button className="sfh-button" type="submit" disabled={saving}>
                  {saving ? 'Saving settings…' : 'Save customer ordering'}
                </button>
              </div>
            </section>}
            {activeSection === 'billing-settings' && <section className="settings-card settings-section" id="billing-settings" role="region" aria-labelledby="billing-settings-nav">
              <div className="settings-card-heading">
                <div><p className="settings-overline">BILLING &amp; NUMBERING</p><h2>Bill defaults</h2></div>
                <span className="settings-status">Applied at checkout</span>
              </div>
              <div className="settings-grid">
                <label>Invoice prefix
                  <input
                    value={settings.billing.invoicePrefix}
                    onChange={(event) => setSettings((current) => ({
                      ...current,
                      billing: { ...current.billing, invoicePrefix: event.target.value.toUpperCase() },
                    }))}
                    maxLength={12}
                    pattern="[A-Za-z0-9][A-Za-z0-9\x2d]{0,11}"
                    required
                  />
                </label>
                <label>Next sequential number
                  <input value={nextInvoiceNumber} readOnly aria-readonly="true" />
                </label>
              </div>
              <p className="settings-preview">Next bill reference <strong>{previewNumber}</strong>. Numbers continue sequentially and are never reset when the prefix changes.</p>
              <div className="settings-grid" style={{ marginTop: 16 }}>
                <label>Employee ID prefix
                  <input
                    value={settings.staff.employeeIdPrefix}
                    onChange={(event) => setSettings((current) => ({
                      ...current,
                      staff: { ...current.staff, employeeIdPrefix: event.target.value.toUpperCase() },
                    }))}
                    maxLength={30}
                    pattern="[A-Za-z0-9][A-Za-z0-9\x2d]{0,29}"
                    required
                  />
                </label>
              </div>
              <p className="settings-preview">New staff receive this prefix followed by the next available sequence number. Existing employee IDs do not change.</p>

              <div className="settings-rule">
                <div className="settings-rule-copy"><strong>Tax</strong><span>Apply tax to the discounted subtotal.</span></div>
                <SettingSwitch
                  checked={settings.billing.tax.enabled}
                  label="Enable tax"
                  onChange={() => setSettings((current) => ({
                    ...current,
                    billing: { ...current.billing, tax: { ...current.billing.tax, enabled: !current.billing.tax.enabled } },
                  }))}
                />
              </div>
              <label className="settings-inline-field">Tax rate (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={numericDrafts.taxRate ?? String(settings.billing.tax.rate)}
                  disabled={!settings.billing.tax.enabled}
                  onChange={(event) => setNumericDraft('taxRate', event.target.value, (rate) => setSettings((current) => ({
                    ...current,
                    billing: { ...current.billing, tax: { ...current.billing.tax, rate } },
                  })))}
                  onBlur={() => commitNumericDraft('taxRate', () => setSettings((current) => ({
                    ...current,
                    billing: { ...current.billing, tax: { ...current.billing.tax, rate: 0 } },
                  })), { min: 0, max: 100, step: 0.01 })}
                />
              </label>

              <div className="settings-rule">
                <div className="settings-rule-copy"><strong>Packing charge</strong><span>Apply a preset charge or let staff enter a charge for each takeaway order.</span></div>
                <SettingSwitch
                  checked={settings.billing.packingCharge.enabled}
                  label="Enable packing charge"
                  onChange={() => setSettings((current) => ({
                    ...current,
                    billing: {
                      ...current.billing,
                      packingCharge: { ...current.billing.packingCharge, enabled: !current.billing.packingCharge.enabled },
                    },
                  }))}
                />
              </div>
              <label className="settings-inline-field">Packing charge mode
                <AppSelect
                  value={settings.billing.packingCharge.mode}
                  disabled={!settings.billing.packingCharge.enabled}
                  onChange={(event) => setSettings((current) => ({
                    ...current,
                    billing: {
                      ...current.billing,
                      packingCharge: {
                        ...current.billing.packingCharge,
                        mode: event.target.value as 'fixed' | 'custom',
                      },
                    },
                  }))}
                  options={[
                    { value: 'fixed', label: 'Fixed amount' },
                    { value: 'custom', label: 'Custom at checkout' },
                  ]}
                />
              </label>
              {settings.billing.packingCharge.mode === 'fixed' && (
                <label className="settings-inline-field">Fixed packing charge (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={numericDrafts.packingCharge ?? String(settings.billing.packingCharge.amount)}
                    disabled={!settings.billing.packingCharge.enabled}
                    onChange={(event) => setNumericDraft('packingCharge', event.target.value, (amount) => setSettings((current) => ({
                      ...current,
                      billing: {
                        ...current.billing,
                        packingCharge: { ...current.billing.packingCharge, amount },
                      },
                    })))}
                    onBlur={() => commitNumericDraft('packingCharge', () => setSettings((current) => ({
                      ...current,
                      billing: {
                        ...current.billing,
                        packingCharge: { ...current.billing.packingCharge, amount: 0 },
                      },
                    })), { min: 0, step: 0.01 })}
                  />
                </label>
              )}

              <div className="settings-subheading">
                <div><h3>Additional charges</h3><p>Configure optional fixed or percentage charges, each with its own switch.</p></div>
                <button className="sfh-button sfh-button-secondary" type="button" onClick={addCharge} disabled={settings.billing.additionalCharges.length >= 10}>
                  Add charge
                </button>
              </div>
              <div className="settings-charge-list">
                {settings.billing.additionalCharges.map((charge) => (
                  <article className="settings-charge" key={charge.id}>
                    <div className="settings-charge-title">
                      <label>Charge name
                        <input
                          value={charge.name}
                          onChange={(event) => updateCharge(charge.id, { name: event.target.value })}
                          maxLength={40}
                          required
                        />
                      </label>
                      <div className="settings-charge-enabled">
                        <span>Enabled</span>
                        <SettingSwitch
                          checked={charge.enabled}
                          label={`Enable ${charge.name || 'additional charge'}`}
                          onChange={() => updateCharge(charge.id, { enabled: !charge.enabled })}
                        />
                      </div>
                      <button
                        className="settings-remove-button"
                        type="button"
                        onClick={() => {
                          setNumericDrafts((current) =>
                            Object.fromEntries(Object.entries(current).filter(([key]) => key !== `charge-${charge.id}`)))
                          setSettings((current) => ({
                            ...current,
                            billing: {
                              ...current.billing,
                              additionalCharges: current.billing.additionalCharges.filter((entry) => entry.id !== charge.id),
                            },
                          }))
                        }}
                      >
                        Remove
                      </button>
                    </div>
                    <div className="settings-charge-fields">
                      <label>Calculation
                        <AppSelect
                          value={charge.calculationType}
                          onChange={(event) => {
                            setNumericDrafts((current) =>
                              Object.fromEntries(Object.entries(current).filter(([key]) => key !== `charge-${charge.id}`)))
                            updateCharge(charge.id, {
                              calculationType: event.target.value as AdditionalChargeSetting['calculationType'],
                              amount: 0,
                            })
                          }}
                          options={[
                            { value: 'fixed', label: 'Fixed amount' },
                            { value: 'percentage', label: 'Percentage' },
                          ]}
                        />
                      </label>
                      <label>{charge.calculationType === 'fixed' ? 'Amount (₹)' : 'Rate (%)'}
                        <input
                          type="number"
                          min="0"
                          max={charge.calculationType === 'percentage' ? 100 : undefined}
                          step="0.01"
                          value={numericDrafts[`charge-${charge.id}`] ?? String(charge.amount)}
                          disabled={!charge.enabled}
                          onChange={(event) => setNumericDraft(`charge-${charge.id}`, event.target.value, (amount) => updateCharge(charge.id, { amount }))}
                          onBlur={() => commitNumericDraft(
                            `charge-${charge.id}`,
                            () => updateCharge(charge.id, { amount: 0 }),
                            {
                              min: 0,
                              max: charge.calculationType === 'percentage' ? 100 : undefined,
                              step: 0.01,
                            },
                          )}
                        />
                      </label>
                    </div>
                  </article>
                ))}
                {settings.billing.additionalCharges.length === 0 && (
                  <p className="settings-muted">No additional charges configured.</p>
                )}
              </div>
            </section>}

            {activeSection === 'payment-settings' && <section className="settings-card settings-section" id="payment-settings" role="region" aria-labelledby="payment-settings-nav">
              <div className="settings-card-heading">
                <div><p className="settings-overline">PAYMENTS</p><h2>Accepted tender types</h2></div>
              </div>
              <div className="settings-option-list">
                {(['cash', 'card', 'upi'] as const).map((method) => (
                  <div className="settings-rule" key={method}>
                    <div className="settings-rule-copy"><strong>{paymentLabels[method]}</strong><span>Allow cashiers to record {paymentLabels[method].toLowerCase()} payments.</span></div>
                    <SettingSwitch
                      checked={settings.payments.enabledMethods[method]}
                      label={`Enable ${paymentLabels[method]} payments`}
                      onChange={() => togglePaymentMethod(method)}
                    />
                  </div>
                ))}
              </div>
              <div className="settings-rule settings-split-rule">
                <div className="settings-rule-copy"><strong>Split payment</strong><span>Allow any two enabled methods on a single bill.</span></div>
                <SettingSwitch
                  checked={settings.payments.allowSplit}
                  label="Enable split payments"
                  disabled={enabledPaymentCount < 2}
                  onChange={() => setSettings((current) => ({
                    ...current,
                    payments: { ...current.payments, allowSplit: !current.payments.allowSplit },
                  }))}
                />
              </div>
              <p className="settings-preview">For split payments, the two tender amounts must add up exactly to the bill total.</p>
            </section>}

            {activeSection === 'regional-settings' && <section className="settings-card settings-section" id="regional-settings" role="region" aria-labelledby="regional-settings-nav">
              <div className="settings-card-heading">
                <div><p className="settings-overline">DATE &amp; TIME</p><h2>Regional format</h2></div>
              </div>
              <div className="settings-grid">
                <label>Date format
                  <AppSelect
                    value={currentRegional.dateFormat}
                    onChange={(event) => updateRegionalDraft({
                      dateFormat: event.target.value as ApplicationSettings['regional']['dateFormat'],
                    })}
                    options={[
                      { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY — 08/12/2026' },
                      { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY — 12/08/2026' },
                      { value: 'YYYY/MM/DD', label: 'YYYY/MM/DD — 2026/12/08' },
                      { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY — 08-12-2026' },
                      { value: 'MM-DD-YYYY', label: 'MM-DD-YYYY — 12-08-2026' },
                      { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD — 2026-12-08' },
                      { value: 'MMMM D, YYYY', label: 'MMMM D, YYYY — December 8, 2026' },
                      { value: 'MMM D, YYYY', label: 'MMM D, YYYY — Dec 8, 2026' },
                      { value: 'YYYY, MMM DD', label: 'YYYY, MMM DD — 2026, Dec 08' },
                    ]}
                  />
                </label>
                <label>Time format
                  <AppSelect
                    value={currentRegional.timeFormat}
                    onChange={(event) => updateRegionalDraft({
                      timeFormat: event.target.value as ApplicationSettings['regional']['timeFormat'],
                    })}
                    options={[
                      { value: '12h', label: '12-hour — 03:30 PM' },
                      { value: '24h', label: '24-hour — 15:30' },
                      { value: '12h-seconds', label: '12-hour with seconds — 03:30:45 PM' },
                      { value: '24h-seconds', label: '24-hour with seconds — 15:30:45' },
                    ]}
                  />
                </label>
                <label>Time zone
                  <AppSelect
                    value={currentRegional.timeZone}
                    onChange={(event) => updateRegionalDraft({ timeZone: event.target.value })}
                    options={['Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'UTC'].map((zone) => ({
                      value: zone,
                      label: zone.replace('_', ' '),
                    }))}
                  />
                </label>
              </div>
              <p className="settings-preview">
                Preview: <strong>{formatDateOnly('2026-12-08', currentRegional)} · {formatTimeOnly('15:30:45', currentRegional)}</strong>
              </p>
              <div className="settings-save-row">
                <p>These formats apply throughout the application after saving.</p>
                <button
                  className="sfh-button sfh-button-secondary"
                  type="button"
                  disabled={saving}
                  onClick={() => setRegionalDraft({ ...DEFAULT_REGIONAL_FORMAT })}
                >
                  Reset to Default
                </button>
              </div>
            </section>}

            <div className="settings-save-row">
              <p>Application settings apply across all registers.</p>
              <button className="sfh-button" type="submit" disabled={saving}>
                {saving ? 'Saving settings…' : 'Save settings'}
              </button>
            </div>
          </form>}
          </div>
        </div>
      </main>
    </AdminLayout>
  )
}

function BranchInvestmentSettingsSection() {
  const [settings, setSettings] = useState<BranchInvestmentSettings | null>(null)
  const [investmentAmount, setInvestmentAmount] = useState('0')
  const [collectionPercentage, setCollectionPercentage] = useState('0')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    getBranchInvestmentSettings()
      .then((response) => {
        if (!response.data) throw new Error('The server returned no branch investment settings.')
        if (!active) return
        setSettings(response.data)
        setInvestmentAmount(String(response.data.investmentAmount))
        setCollectionPercentage(String(response.data.collectionPercentage))
      })
      .catch((loadError: unknown) => {
        if (active) setError(requestError(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await updateBranchInvestmentSettings({
        investmentAmount: Number(investmentAmount),
        collectionPercentage: Number(collectionPercentage),
      })
      if (!response.data) throw new Error('The server returned no saved investment settings.')
      setSettings(response.data)
      setInvestmentAmount(String(response.data.investmentAmount))
      setCollectionPercentage(String(response.data.collectionPercentage))
      setNotice('Branch investment settings saved.')
    } catch (saveError) {
      setError(requestError(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-card settings-section" id="branch-investment-settings" role="region" aria-labelledby="branch-investment-settings-nav">
      <div className="settings-card-heading">
        <div><p className="settings-overline">BRANCH INVESTMENT</p><h2>Profit recovery settings</h2></div>
        <span className="settings-status">Selected branch only</span>
      </div>
      {loading ? (
        <ApiLoadingIndicator label="Loading branch investment settings…" compact />
      ) : (
        <>
          <p className="settings-preview">
            Set the total amount invested in the branch and the share of positive daily net profit to recover.
            Admin confirms each collection from the Branch investment report after the day is closed.
          </p>
          {error && <div className="operations-alert operations-alert-error" role="alert">{error}</div>}
          {notice && <div className="operations-alert operations-alert-success" role="status">{notice}</div>}
          {settings && (
            <div className="branch-investment-settings-summary" aria-label="Current investment totals">
              <div><span>Already collected</span><strong>₹{Number(settings.totalCollected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
              <div><span>Amount pending</span><strong>₹{Number(settings.pendingAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
            </div>
          )}
          <form className="settings-form" onSubmit={(event) => void save(event)}>
            <div className="settings-grid">
              <label>Total investment amount (₹)
                <input
                  type="number"
                  min="0"
                  max="999999999999.99"
                  step="0.01"
                  required
                  value={investmentAmount}
                  onChange={(event) => setInvestmentAmount(event.target.value)}
                />
              </label>
              <label>Daily net profit recovery (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  required
                  value={collectionPercentage}
                  onChange={(event) => setCollectionPercentage(event.target.value)}
                />
              </label>
            </div>
            <div className="settings-save-row">
              <p>Collection is capped at the remaining investment balance.</p>
              <button className="sfh-button" type="submit" disabled={saving}>
                {saving ? 'Saving settings…' : 'Save investment settings'}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  )
}
