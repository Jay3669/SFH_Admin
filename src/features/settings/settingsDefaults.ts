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
  customerOrdering: {
    enabled: false,
    pickupEnabled: false,
    deliveryEnabled: false,
    taxRate: 0,
    discountPercent: 0,
    minimumOrder: 0,
    deliveryCharge: 0,
    deliveryRadiusKm: 0,
    paymentMethods: {
      payAtRestaurant: false,
      cashOnDelivery: false,
      upi: false,
    },
    upi: {
      id: '',
      qrImageUrl: '',
      instructions: '',
    },
    branches: [],
  },
}
