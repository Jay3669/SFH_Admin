import { apiEndpoints } from '../../services/api/apiEndpoints'
import { authenticatedApiRequest } from '../../services/api/apiClient'
import {
  DEFAULT_REGIONAL_FORMAT,
  type RegionalFormat,
} from '../../utils/dateFormatting'
import { DEFAULT_APPLICATION_SETTINGS } from './settingsDefaults'
import type {
  ApplicationSettings,
  ApplicationSettingsResponse,
  AdditionalChargeSetting,
  CustomerOrderingBranch,
  DateFormat,
  TimeFormat,
} from './settings.types'

type StoredSetting = {
  branch_id: number | string | null
  key: string
  updated_at?: string | null
  value: unknown
}

type SettingsListResponse = {
  message?: string
  statusCode?: number
  data: unknown
}

const dateFormats: readonly DateFormat[] = [
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'YYYY/MM/DD',
  'DD-MM-YYYY',
  'MM-DD-YYYY',
  'YYYY-MM-DD',
  'MMMM D, YYYY',
  'MMM D, YYYY',
  'YYYY, MMM DD',
]

const timeFormats: readonly TimeFormat[] = [
  '12h',
  '24h',
  '12h-seconds',
  '24h-seconds',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isStoredSetting(value: unknown): value is StoredSetting {
  return isRecord(value) &&
    typeof value.key === 'string' &&
    (typeof value.branch_id === 'number' ||
      typeof value.branch_id === 'string' ||
      value.branch_id === null)
}

function parseStoredValue(value: unknown) {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    throw new Error('A saved application setting contains invalid JSON.')
  }
}

function regionalSettings(value: unknown): RegionalFormat {
  const savedValue = parseStoredValue(value)
  if (!isRecord(savedValue)) {
    throw new Error('Saved regional settings are not a valid object.')
  }

  const dateFormat = dateFormats.find((format) => format === savedValue.dateFormat)
    ?? DEFAULT_REGIONAL_FORMAT.dateFormat
  const timeFormat = timeFormats.find((format) => format === savedValue.timeFormat)
    ?? DEFAULT_REGIONAL_FORMAT.timeFormat
  let timeZone = DEFAULT_REGIONAL_FORMAT.timeZone
  if (typeof savedValue.timeZone === 'string') {
    try {
      new Intl.DateTimeFormat('en', { timeZone: savedValue.timeZone })
      timeZone = savedValue.timeZone
    } catch {
      timeZone = DEFAULT_REGIONAL_FORMAT.timeZone
    }
  }

  return { dateFormat, timeFormat, timeZone }
}

function isAdditionalCharge(value: unknown): value is AdditionalChargeSetting {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.enabled === 'boolean' &&
    (value.calculationType === 'fixed' || value.calculationType === 'percentage') &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount)
}

function customerOrderingBranch(value: unknown): value is Record<string, unknown> {
  return isRecord(value) &&
    (typeof value.branchId === 'string' || typeof value.branchId === 'number') &&
    typeof value.priority === 'number' &&
    (value.latitude === null || typeof value.latitude === 'number') &&
    (value.longitude === null || typeof value.longitude === 'number') &&
    typeof value.pickupEnabled === 'boolean' &&
    typeof value.deliveryEnabled === 'boolean' &&
    typeof value.maxOpenOrders === 'number'
}

function normalizeApplicationSettings(values: Record<string, unknown>): ApplicationSettings {
  const billing = isRecord(values.billing) ? values.billing : {}
  const tax = isRecord(billing.tax) ? billing.tax : {}
  const packingCharge = isRecord(billing.packingCharge) ? billing.packingCharge : {}
  const payments = isRecord(values.payments) ? values.payments : {}
  const enabledMethods = isRecord(payments.enabledMethods) ? payments.enabledMethods : {}
  const staff = isRecord(values.staff) ? values.staff : {}
  const customerOrdering = isRecord(values.customerOrdering) ? values.customerOrdering : {}
  const customerPayments = isRecord(customerOrdering.paymentMethods) ? customerOrdering.paymentMethods : {}
  const customerUpi = isRecord(customerOrdering.upi) ? customerOrdering.upi : {}
  const customerBranches = Array.isArray(customerOrdering.branches)
    ? customerOrdering.branches.filter(customerOrderingBranch).map((branch): CustomerOrderingBranch => ({
      branchId: String(branch.branchId),
      priority: branch.priority as number,
      latitude: branch.latitude as number | null,
      longitude: branch.longitude as number | null,
      pickupEnabled: branch.pickupEnabled as boolean,
      deliveryEnabled: branch.deliveryEnabled as boolean,
      maxOpenOrders: branch.maxOpenOrders as number,
    }))
    : DEFAULT_APPLICATION_SETTINGS.customerOrdering.branches
  const additionalCharges = Array.isArray(billing.additionalCharges)
    ? billing.additionalCharges.filter(isAdditionalCharge)
    : DEFAULT_APPLICATION_SETTINGS.billing.additionalCharges

  return {
    billing: {
      invoicePrefix: typeof billing.invoicePrefix === 'string'
        ? billing.invoicePrefix
        : DEFAULT_APPLICATION_SETTINGS.billing.invoicePrefix,
      tax: {
        enabled: typeof tax.enabled === 'boolean'
          ? tax.enabled
          : DEFAULT_APPLICATION_SETTINGS.billing.tax.enabled,
        rate: typeof tax.rate === 'number' && Number.isFinite(tax.rate)
          ? tax.rate
          : DEFAULT_APPLICATION_SETTINGS.billing.tax.rate,
      },
      packingCharge: {
        enabled: typeof packingCharge.enabled === 'boolean'
          ? packingCharge.enabled
          : DEFAULT_APPLICATION_SETTINGS.billing.packingCharge.enabled,
        mode: packingCharge.mode === 'custom' ? 'custom' : 'fixed',
        amount: typeof packingCharge.amount === 'number' && Number.isFinite(packingCharge.amount)
          ? packingCharge.amount
          : DEFAULT_APPLICATION_SETTINGS.billing.packingCharge.amount,
      },
      additionalCharges,
    },
    payments: {
      enabledMethods: {
        cash: typeof enabledMethods.cash === 'boolean'
          ? enabledMethods.cash
          : DEFAULT_APPLICATION_SETTINGS.payments.enabledMethods.cash,
        card: typeof enabledMethods.card === 'boolean'
          ? enabledMethods.card
          : DEFAULT_APPLICATION_SETTINGS.payments.enabledMethods.card,
        upi: typeof enabledMethods.upi === 'boolean'
          ? enabledMethods.upi
          : DEFAULT_APPLICATION_SETTINGS.payments.enabledMethods.upi,
      },
      allowSplit: typeof payments.allowSplit === 'boolean'
        ? payments.allowSplit
        : DEFAULT_APPLICATION_SETTINGS.payments.allowSplit,
    },
    regional: values.regional === undefined
      ? DEFAULT_REGIONAL_FORMAT
      : regionalSettings(values.regional),
    staff: {
      employeeIdPrefix: typeof staff.employeeIdPrefix === 'string'
        ? staff.employeeIdPrefix
        : DEFAULT_APPLICATION_SETTINGS.staff.employeeIdPrefix,
    },
    customerOrdering: {
      enabled: typeof customerOrdering.enabled === 'boolean'
        ? customerOrdering.enabled
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.enabled,
      pickupEnabled: typeof customerOrdering.pickupEnabled === 'boolean'
        ? customerOrdering.pickupEnabled
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.pickupEnabled,
      deliveryEnabled: typeof customerOrdering.deliveryEnabled === 'boolean'
        ? customerOrdering.deliveryEnabled
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.deliveryEnabled,
      taxRate: typeof customerOrdering.taxRate === 'number' && Number.isFinite(customerOrdering.taxRate)
        ? customerOrdering.taxRate
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.taxRate,
      discountPercent: typeof customerOrdering.discountPercent === 'number' && Number.isFinite(customerOrdering.discountPercent)
        ? customerOrdering.discountPercent
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.discountPercent,
      minimumOrder: typeof customerOrdering.minimumOrder === 'number' && Number.isFinite(customerOrdering.minimumOrder)
        ? customerOrdering.minimumOrder
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.minimumOrder,
      deliveryCharge: typeof customerOrdering.deliveryCharge === 'number' && Number.isFinite(customerOrdering.deliveryCharge)
        ? customerOrdering.deliveryCharge
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.deliveryCharge,
      deliveryRadiusKm: typeof customerOrdering.deliveryRadiusKm === 'number' && Number.isFinite(customerOrdering.deliveryRadiusKm)
        ? customerOrdering.deliveryRadiusKm
        : DEFAULT_APPLICATION_SETTINGS.customerOrdering.deliveryRadiusKm,
      paymentMethods: {
        payAtRestaurant: typeof customerPayments.payAtRestaurant === 'boolean'
          ? customerPayments.payAtRestaurant
          : DEFAULT_APPLICATION_SETTINGS.customerOrdering.paymentMethods.payAtRestaurant,
        cashOnDelivery: typeof customerPayments.cashOnDelivery === 'boolean'
          ? customerPayments.cashOnDelivery
          : DEFAULT_APPLICATION_SETTINGS.customerOrdering.paymentMethods.cashOnDelivery,
        upi: typeof customerPayments.upi === 'boolean'
          ? customerPayments.upi
          : DEFAULT_APPLICATION_SETTINGS.customerOrdering.paymentMethods.upi,
      },
      upi: {
        id: typeof customerUpi.id === 'string' ? customerUpi.id : '',
        qrImageUrl: typeof customerUpi.qrImageUrl === 'string' ? customerUpi.qrImageUrl : '',
        instructions: typeof customerUpi.instructions === 'string' ? customerUpi.instructions : '',
      },
      branches: customerBranches,
    },
  }
}

function globalSettingValues(rows: StoredSetting[]) {
  return new Map(
    rows
      .filter((setting) => setting.branch_id === null)
      .map((setting) => [setting.key, parseStoredValue(setting.value)]),
  )
}

function settingsTimestamp(rows: StoredSetting[]) {
  return rows
    .filter((setting) => setting.branch_id === null && typeof setting.updated_at === 'string')
    .map((setting) => setting.updated_at as string)
    .sort()
    .at(-1)
}

async function loadApplicationSettings(): Promise<ApplicationSettingsResponse> {
  const response = await authenticatedApiRequest<SettingsListResponse>(
    apiEndpoints.settings,
    { suppressNotification: true },
  )
  if (!Array.isArray(response.data)) {
    throw new Error('The server returned an invalid settings list.')
  }

  const rows = response.data.filter(isStoredSetting)
  const settings = normalizeApplicationSettings(Object.fromEntries(globalSettingValues(rows)))
  const rawNextInvoiceNumber = globalSettingValues(rows).get('nextInvoiceNumber')
  const nextInvoiceNumber = typeof rawNextInvoiceNumber === 'string'
    ? rawNextInvoiceNumber
    : typeof rawNextInvoiceNumber === 'number' && Number.isSafeInteger(rawNextInvoiceNumber)
      ? String(rawNextInvoiceNumber)
      : undefined
  const updatedAt = settingsTimestamp(rows)

  return {
    success: true,
    statusCode: response.statusCode ?? 200,
    message: response.message ?? 'Settings retrieved.',
    data: {
      settings,
      ...(nextInvoiceNumber ? { nextInvoiceNumber } : {}),
      ...(updatedAt ? { settingsUpdatedAt: updatedAt } : {}),
    },
  }
}

let applicationSettingsRequest: Promise<ApplicationSettingsResponse> | null = null

export function getApplicationSettings(): Promise<ApplicationSettingsResponse> {
  if (!applicationSettingsRequest) {
    applicationSettingsRequest = loadApplicationSettings().finally(() => {
      applicationSettingsRequest = null
    })
  }
  return applicationSettingsRequest
}

async function saveSettings(
  body: Pick<ApplicationSettings, 'regional'> | ApplicationSettings,
): Promise<SettingsListResponse> {
  const response = await authenticatedApiRequest<SettingsListResponse>(
    apiEndpoints.settings,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      suppressNotification: true,
    },
  )
  applicationSettingsRequest = null
  return response
}

export async function updateRegionalSettings(regional: RegionalFormat): Promise<RegionalFormat> {
  const response = await saveSettings({ regional })
  if (!isRecord(response.data) || !('regional' in response.data)) {
    throw new Error('The server returned no saved regional settings.')
  }
  return regionalSettings(response.data.regional)
}

export async function updateApplicationSettings(
  settings: ApplicationSettings,
): Promise<ApplicationSettingsResponse> {
  const response = await saveSettings(settings)
  if (!isRecord(response.data)) {
    throw new Error('The server returned no saved application settings.')
  }
  const normalizedSettings = normalizeApplicationSettings(response.data)
  return {
    success: true,
    statusCode: response.statusCode ?? 200,
    message: response.message ?? 'Settings updated.',
    data: { settings: normalizedSettings },
  }
}
