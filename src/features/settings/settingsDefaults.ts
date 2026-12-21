import type { ApplicationSettings } from './settings.types'

export const DEFAULT_APPLICATION_SETTINGS: ApplicationSettings = {
  billing: {
    invoicePrefix: 'POS',
    tax: { enabled: false, rate: 0 },
    packingCharge: { enabled: false, mode: 'fixed', amount: 0 },
    additionalCharges: [],
  },
  payments: {
    enabledMethods: { cash: true, card: true, upi: true },
    allowSplit: true,
  },
  regional: {
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    timeZone: 'Asia/Kolkata',
  },
  staff: {
    employeeIdPrefix: 'SFH000',
  },
}
