export type BranchInvestmentSettings = {
  investmentAmount: number
  collectionPercentage: number
  totalCollected: number
  pendingAmount: number
  updatedAt: string | null
}

export type BranchInvestmentSettingsInput = Pick<
  BranchInvestmentSettings,
  'investmentAmount' | 'collectionPercentage'
>

export type BranchInvestmentCollection = {
  id: string
  productionDate: string
  netProfit: number | string
  collectionPercentage: number | string
  calculatedAmount: number | string
  collectedAmount: number | string
  pendingBefore: number | string
  pendingAfter: number | string
  actorUserId: string
  actor?: { id: string; name: string }
  createdAt: string
}

export type BranchInvestmentReport = {
  summary: BranchInvestmentSettings
  selectedDay: {
    productionDate: string
    isClosed: boolean
    netProfit: number
    estimatedCollection: number
    canCollect: boolean
    unavailableReason: string | null
    collection: BranchInvestmentCollection | null
  }
  history: BranchInvestmentCollection[]
}

export type BranchInvestmentApiResponse<T> = {
  statusCode: number
  status: string
  message: string
  data?: T
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
