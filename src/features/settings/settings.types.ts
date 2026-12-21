export type PaymentTender = 'cash' | 'card' | 'upi'
export type PaymentMethod = PaymentTender | 'split'
export type DateFormat =
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'YYYY/MM/DD'
  | 'DD-MM-YYYY'
  | 'MM-DD-YYYY'
  | 'YYYY-MM-DD'
  | 'MMMM D, YYYY'
  | 'MMM D, YYYY'
  | 'YYYY, MMM DD'
export type TimeFormat = '12h' | '24h' | '12h-seconds' | '24h-seconds'

export type AdditionalChargeSetting = {
  id: string
  name: string
  enabled: boolean
  calculationType: 'fixed' | 'percentage'
  amount: number
}

export type ApplicationSettings = {
  billing: {
    invoicePrefix: string
    tax: { enabled: boolean; rate: number }
    packingCharge: { enabled: boolean; mode: 'fixed' | 'custom'; amount: number }
    additionalCharges: AdditionalChargeSetting[]
  }
  payments: {
    enabledMethods: Record<PaymentTender, boolean>
    allowSplit: boolean
  }
  regional: {
    dateFormat: DateFormat
    timeFormat: TimeFormat
    timeZone: string
  }
  staff: {
    employeeIdPrefix: string
  }
}

export type ApplicationSettingsResponse = {
  success: boolean
  statusCode: number
  message: string
  data?: {
    settings: ApplicationSettings
    nextInvoiceNumber?: string
    settingsUpdatedAt?: string
  }
}
