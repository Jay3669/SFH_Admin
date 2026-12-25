export type StockItem = {
  id: string
  branchIds: string[]
  name: string
  sku: string | null
  imageUrl: string | null
  categoryId: string
  category: string
  unit: string
  quantity: number | string
  reorderLevel: number | string
  unitCost: number | string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type StockCategory = {
  id: string
  name: string
  description: string | null
  imageUrl: string | null
  displayOrder: number
  createdAt: string
  updatedAt: string
}

export type StockSummary = {
  totalItems: number
  lowStock: number
  outOfStock: number
  stockValue: number
  dailyUsedItems?: number
  dailyUsage?: Array<{
    itemId: string
    name: string
    unit: string
    quantity: number
  }>
  recentMovements?: StockMovement[]
  totalQuantity?: number
}

export type StockMovement = {
  id: string
  stockItemId: string
  type: 'in' | 'out' | 'count'
  quantity: number | string
  unitCost: number | string | null
  totalCost?: number | string | null
  change: number | string
  beforeQuantity: number | string
  afterQuantity: number | string
  unit: string
  reason: string
  referenceType?: string | null
  referenceId?: string | null
  actorUserId: string
  createdAt: string
  item?: Pick<StockItem, 'id' | 'name' | 'sku' | 'unit'>
}

export type StockItemInput = {
  branchIds: string[]
  name: string
  sku: string | null
  imageUrl?: string | null
  categoryId: string
  unit: string
  reorderLevel: number
}

export type StockCategoryInput = {
  name: string
  description: string | null
  imageUrl?: string | null
  displayOrder?: number
}

export type StockMovementInput =
  | { type: 'in'; quantity: number; totalCost: number; reason: string }
  | { type: 'out' | 'count'; quantity: number; reason: string }

export type StockTransferInput = {
  destinationBranchId: string
  destinationStockItemId: string
  quantity: number
}

export type StockTransferResult = {
  transferId: string
  sourceItem: StockItem
  destinationItem: StockItem
  sourceMovement: StockMovement
  destinationMovement: StockMovement
}

export type ApiResponse<T> = {
  success: boolean
  message: string
  data?: T
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}
