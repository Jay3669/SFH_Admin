export type CashDrawerApiResponse<T> = {
  statusCode: number
  status: string
  message: string
  data?: T
}

export type DenominationCount = { denomination: number; quantity: number }
export type CashDrawerRecipient = { id: string; name: string; role: string }

export type CashDrawerTransaction = {
  id: string
  transactionType: string
  amount: number | string
  reference: string | null
  relatedSaleId: string | null
  description: string | null
  createdByUserId: string
  createdAt: string
}

export type CashDrawerHandover = {
  id: string
  handoverType: 'opening_float' | 'additional_float' | 'float_return' | 'sales_handover'
  amount: number | string
  senderUserId: string
  receiverUserId: string
  status: 'pending' | 'confirmed'
  sender?: { id: string; name: string }
  receiver?: { id: string; name: string }
  createdAt: string
}

export type CashDrawerAdjustment = {
  id: string
  direction: 'in' | 'out'
  amount: number | string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  requestedByUserId: string
  requester?: { id: string; name: string }
  reviewedByUserId: string | null
  reviewer?: { id: string; name: string } | null
}

export type CashDrawerSession = {
  id: string
  branchId: string
  business_date: string
  cashier_id: string
  issuedByUserId: string | null
  receivedByUserId: string | null
  opening_balance: number | string
  actual_cash: number | string | null
  expected_cash: number | string | null
  variance: number | string | null
  cash_taken: number | string
  status: 'opening_pending' | 'open' | 'closing_submitted' | 'closed' | 'verified' | string
  opened_at: string
  closed_at: string | null
  verifiedAt: string | null
  summary: {
    openingFloat: number
    customerCashReceived: number
    changeGiven: number
    additionalFloat: number
    approvedOutflows: number
    adjustmentsIn: number
    expectedDrawerCash: number
    expectedAtClose: number
    actualDrawerCash: number | null
    cashDifference: number | null
    shortage: number
    excess: number
    transactions: CashDrawerTransaction[]
  }
  denominations: Array<DenominationCount & { stage: 'opening' | 'closing' }>
  handovers: CashDrawerHandover[]
  adjustments: CashDrawerAdjustment[]
}

export type CashDrawerSessionResponse = {
  businessDate: string
  session: CashDrawerSession | null
}

export type CashDrawerReport = {
  period: { from: string; to: string }
  totals: {
    openingFloat: number
    customerCashReceived: number
    changeGiven: number
    additionalFloat: number
    approvedOutflows: number
    expectedDrawerCash: number
    actualDrawerCash: number
    shortage: number
    excess: number
    sessionCount: number
  }
  sessions: Array<CashDrawerSession & { branch: { id: string; name: string } }>
}

export type CashDrawerHandoverForm = {
  amount: number
  receiverUserId: string
  notes?: string
}

export type CashDrawerCloseForm = {
  denominations: DenominationCount[]
  floatReturnAmount: number
  floatReceiverUserId?: string
  salesHandoverAmount: number
  salesReceiverUserId?: string
  notes?: string
}