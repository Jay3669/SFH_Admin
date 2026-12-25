import { apiEndpoints } from '../../services/api/apiEndpoints'
import { authenticatedApiRequest, unsupportedApiOperation, unsupportedApiRequest } from '../../services/api/apiClient'
import { getActiveBranchId } from '../branches/branchService'
import type {
  ApiResponse,
  StockCategory,
  StockCategoryInput,
  StockItem,
  StockItemInput,
  StockMovement,
  StockMovementInput,
  StockSummary,
  StockTransferInput,
  StockTransferResult,
} from './stock.types'

type BackendEnvelope<T> = { success: boolean; message: string; data: T }
type BackendPage<T> = { rows?: T[]; pagination?: { page: number; limit: number; total: number; pages?: number } }
type BackendUnit = { id: string | number; code: string; label: string }
type BackendStockItem = {
  id: string | number
  branch_id?: string | number | null
  branch_ids?: Array<string | number>
  branches?: Array<{ id: string | number; name?: string }>
  category_id: string | number | null
  name: string
  sku: string | null
  image_url?: string | null
  base_unit_id: string | number | null
  reorder_level: number | string
  available_balance: number | string
  average_unit_cost: number | string
  is_active: boolean
  created_at: string
  updated_at: string
}
type BackendCategory = {
  id: string | number
  branch_id: string | number | null
  name: string
  description: string | null
  image_url?: string | null
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}
type BackendStockSkuPreview = {
  category_id: string | number
  next_sku: string | null
  requires_initial_sku: boolean
}

function mapStockItem(
  item: BackendStockItem,
  categories: Map<string, string> = new Map(),
  units: Map<string, string> = new Map(),
): StockItem {
  return {
    id: String(item.id),
    branchIds: item.branch_ids?.map(String)
      ?? item.branches?.map((branch) => String(branch.id))
      ?? (item.branch_id == null ? [] : [String(item.branch_id)]),
    name: item.name,
    sku: item.sku,
    imageUrl: item.image_url ?? null,
    categoryId: item.category_id == null ? '' : String(item.category_id),
    category: item.category_id == null ? '' : categories.get(String(item.category_id)) ?? '',
    unit: item.base_unit_id == null ? '' : units.get(String(item.base_unit_id)) ?? String(item.base_unit_id),
    quantity: item.available_balance,
    reorderLevel: item.reorder_level,
    unitCost: item.average_unit_cost,
    isActive: item.is_active,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  }
}

function mapCategory(category: BackendCategory): StockCategory {
  return {
    id: String(category.id),
    name: category.name,
    description: category.description,
    imageUrl: category.image_url ?? null,
    displayOrder: category.sort_order,
    createdAt: category.created_at,
    updatedAt: category.updated_at,
  }
}

function unwrapRows<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[]
  if (payload && typeof payload === 'object') {
    const record = payload as BackendPage<T> & Record<string, unknown>
    if (Array.isArray(record.rows)) return record.rows
    const key = Object.keys(record).find((candidate) => Array.isArray(record[candidate]))
    if (key) return record[key] as T[]
  }
  return []
}

function pageInfo(payload: unknown, fallbackPage: number, fallbackLimit: number, count: number) {
  const pagination = payload && typeof payload === 'object'
    ? (payload as BackendPage<unknown>).pagination
    : undefined
  return {
    page: pagination?.page ?? fallbackPage,
    limit: pagination?.limit ?? fallbackLimit,
    total: pagination?.total ?? count,
    totalPages: pagination?.pages ?? Math.ceil((pagination?.total ?? count) / (pagination?.limit ?? fallbackLimit)),
  }
}

function stockPayload(input: Partial<StockItemInput>) {
  const body: Record<string, unknown> = {}
  if (input.branchIds !== undefined) body.branch_ids = input.branchIds
  if (input.name !== undefined) body.name = input.name
  if (input.sku !== undefined) body.sku = input.sku
  if (input.imageUrl !== undefined) body.image_url = input.imageUrl
  if (input.categoryId !== undefined) body.category_id = input.categoryId || null
  if (input.reorderLevel !== undefined) body.reorder_level = input.reorderLevel
  return body
}

function requireActiveBranchId() {
  const branchId = getActiveBranchId()
  if (!branchId) throw new Error('Select an active branch to view stock inventory.')
  return branchId
}

async function getBaseUnitId(unitCode: string) {
  const response = await authenticatedApiRequest<BackendEnvelope<Array<{ id: string | number; code: string; label: string }>>>(
    '/api/inventory/units',
  )
  const units = Array.isArray(response.data) ? response.data : []
  const match = units.find((unit) =>
    String(unit.id) === unitCode ||
    unit.code.toLowerCase() === unitCode.toLowerCase() ||
    unit.label.toLowerCase() === unitCode.toLowerCase(),
  )
  if (match) return match.id

  const createdUnit = await authenticatedApiRequest<BackendEnvelope<BackendUnit>>(
    '/api/inventory/units',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: unitCode }),
    },
  )
  return createdUnit.data.id
}

export async function getStockSummary() {
  const branchId = requireActiveBranchId()
  const summaryQuery = new URLSearchParams({ branch_id: branchId })
  const firstPageQuery = new URLSearchParams({ page: '1', limit: '100', is_active: 'true', branch_id: branchId })
  const [dashboard, firstPage] = await Promise.all([
    authenticatedApiRequest<BackendEnvelope<{ stock: { items: number; balance: number } }>>(
      `${apiEndpoints.stock.summary}?${summaryQuery}`,
    ),
    authenticatedApiRequest<BackendEnvelope<BackendPage<BackendStockItem>>>(
      `${apiEndpoints.stock.items}/getAllItems?${firstPageQuery}`,
    ),
  ])
  const rawItems = unwrapRows<BackendStockItem>(firstPage.data)
  const totalPages = pageInfo(firstPage.data, 1, 100, rawItems.length).totalPages
  for (let page = 2; page <= totalPages; page += 1) {
    const query = new URLSearchParams({
      page: String(page),
      limit: '100',
      is_active: 'true',
      branch_id: branchId,
    })
    const result = await authenticatedApiRequest<BackendEnvelope<BackendPage<BackendStockItem>>>(
      `${apiEndpoints.stock.items}/getAllItems?${query}`,
    )
    rawItems.push(...unwrapRows<BackendStockItem>(result.data))
  }
  const items = rawItems.map((item) => mapStockItem(item))
  const totalQuantity = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  const lowStock = items.filter((item) => Number(item.quantity) > 0 && Number(item.quantity) <= Number(item.reorderLevel)).length
  const outOfStock = items.filter((item) => Number(item.quantity) <= 0).length
  const stockValue = items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitCost || 0), 0)
  return {
    success: true,
    message: dashboard.message,
    data: {
      totalItems: dashboard.data.stock.items,
      lowStock,
      outOfStock,
      stockValue,
      totalQuantity: Number(dashboard.data.stock.balance ?? totalQuantity),
    },
  }
}

export async function getStockCategories() {
  const response = await authenticatedApiRequest<BackendEnvelope<unknown>>(
    `${apiEndpoints.stock.categories}/getAllCategories?category_type=stock&limit=100`,
  )
  return {
    success: response.success,
    message: response.message,
    data: unwrapRows<BackendCategory>(response.data).map(mapCategory),
  }
}

export async function getStockCategory(id: string) {
  const response = await authenticatedApiRequest<BackendEnvelope<BackendCategory>>(
    `${apiEndpoints.stock.categories}/getCategoryById/${encodeURIComponent(id)}`,
  )
  return { ...response, data: mapCategory(response.data) }
}

export async function createStockCategory(input: StockCategoryInput) {
  const response = await authenticatedApiRequest<BackendEnvelope<BackendCategory>>(
    `${apiEndpoints.stock.categories}/createCategory`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: getActiveBranchId(),
        category_type: 'stock',
        name: input.name,
        description: input.description,
        image_url: input.imageUrl ?? null,
        sort_order: input.displayOrder ?? 0,
      }),
    },
  )
  return { ...response, data: mapCategory(response.data) }
}

export async function updateStockCategory(id: string, input: Partial<StockCategoryInput>) {
  const response = await authenticatedApiRequest<BackendEnvelope<BackendCategory>>(
    `${apiEndpoints.stock.categories}/updateCategory/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.imageUrl === undefined ? {} : { image_url: input.imageUrl }),
        ...(input.displayOrder === undefined ? {} : { sort_order: input.displayOrder }),
      }),
    },
  )
  return { ...response, data: mapCategory(response.data) }
}

export function deleteStockCategory(id: string) {
  return authenticatedApiRequest<BackendEnvelope<Record<string, never>>>(
    `${apiEndpoints.stock.categories}/deleteCategory/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

export async function getStockItems({
  q,
  status,
  page = 1,
  limit = 20,
}: {
  q: string
  status: 'active' | 'low' | 'out' | 'inactive'
  page?: number
  limit?: number
}) {
  const serverStatus = status === 'inactive' ? 'false' : 'true'
  const query = new URLSearchParams({
    page: String(status === 'low' || status === 'out' ? 1 : page),
    limit: String(status === 'low' || status === 'out' ? 100 : limit),
    is_active: serverStatus,
    branch_id: requireActiveBranchId(),
    ...(q ? { search: q } : {}),
  })
  const response = await authenticatedApiRequest<BackendEnvelope<BackendPage<BackendStockItem>>>(
    `${apiEndpoints.stock.items}/getAllItems?${query}`,
  )
  const [categoryResponse, unitResponse] = await Promise.all([
    authenticatedApiRequest<BackendEnvelope<BackendPage<BackendCategory>>>(
      `${apiEndpoints.stock.categories}/getAllCategories?category_type=stock&limit=100`,
    ),
    authenticatedApiRequest<BackendEnvelope<BackendUnit[]>>('/api/inventory/units'),
  ])
  const categories = new Map(
    unwrapRows<BackendCategory>(categoryResponse.data).map((category) => [String(category.id), category.name]),
  )
  const units = new Map(
    unitResponse.data.map((unit) => [String(unit.id), unit.code || unit.label]),
  )
  const rows = unwrapRows<BackendStockItem>(response.data)
    .map((item) => mapStockItem(item, categories, units))
  if (status === 'low' || status === 'out') {
    const filtered = rows.filter((item) => status === 'out'
      ? Number(item.quantity) <= 0
      : Number(item.quantity) > 0 && Number(item.quantity) <= Number(item.reorderLevel))
    const offset = (page - 1) * limit
    return {
      success: response.success,
      message: response.message,
      data: filtered.slice(offset, offset + limit),
      pagination: { page, limit, total: filtered.length, totalPages: Math.ceil(filtered.length / limit) },
    }
  }
  return {
    success: response.success,
    message: response.message,
    data: rows,
    pagination: pageInfo(response.data, page, limit, rows.length),
  }
}

export function getStockMovements(_page = 1, _limit = 20): Promise<ApiResponse<StockMovement[]>> {
  void _page
  void _limit
  return unsupportedApiRequest('The backend does not expose a stock-movement history endpoint.')
}

export function getStockTransferDestinationItems(
  _branchId: string,
  _q: string,
): Promise<ApiResponse<StockItem[]>> {
  void _branchId
  void _q
  return unsupportedApiRequest('Inter-branch stock transfer lookup is not implemented by the backend.')
}

export async function getNextStockSku(categoryId: string) {
  const response = await authenticatedApiRequest<BackendEnvelope<BackendStockSkuPreview>>(
    `${apiEndpoints.stock.items}/sku/preview/${encodeURIComponent(categoryId)}`,
  )
  return {
    nextSku: response.data.next_sku,
    requiresInitialSku: response.data.requires_initial_sku,
  }
}

export async function createStockItem(input: StockItemInput) {
  if (input.branchIds.length === 0) throw new Error('Select at least one active branch.')
  const currentBranchId = getActiveBranchId()
  const primaryBranchId = currentBranchId && input.branchIds.includes(currentBranchId)
    ? currentBranchId
    : input.branchIds[0]
  const baseUnitId = await getBaseUnitId(input.unit)
  const response = await authenticatedApiRequest<BackendEnvelope<BackendStockItem>>(
    `${apiEndpoints.stock.items}/createItem`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...stockPayload(input),
        branch_id: primaryBranchId,
        base_unit_id: baseUnitId,
      }),
    },
  )
  return { ...response, data: mapStockItem(response.data) }
}

export async function updateStockItem(id: string, input: Partial<StockItemInput>) {
  const branchId = requireActiveBranchId()
  const stateBranchId = input.branchIds && !input.branchIds.includes(branchId)
    ? input.branchIds[0]
    : branchId
  if (!stateBranchId) throw new Error('Select at least one branch for this stock item.')
  const body = stockPayload(input)
  delete body.sku
  body.branch_id = stateBranchId
  if (input.unit !== undefined) body.base_unit_id = await getBaseUnitId(input.unit)
  const response = await authenticatedApiRequest<BackendEnvelope<BackendStockItem>>(
    `${apiEndpoints.stock.items}/updateItem/${encodeURIComponent(id)}?branch_id=${encodeURIComponent(branchId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  )
  return { ...response, data: mapStockItem(response.data) }
}

export async function archiveStockItem(id: string) {
  const branchId = requireActiveBranchId()
  const response = await authenticatedApiRequest<BackendEnvelope<Record<string, never>>>(
    `${apiEndpoints.stock.items}/deleteItem/${encodeURIComponent(id)}?branch_id=${encodeURIComponent(branchId)}`,
    { method: 'DELETE' },
  )
  return response
}

export function restoreStockItem(_id: string) {
  void _id
  return unsupportedApiOperation('Restoring an archived stock item is not implemented by the backend.')
}

export function recordStockMovement(id: string, input: StockMovementInput) {
  const branchId = requireActiveBranchId()
  return authenticatedApiRequest<BackendEnvelope<unknown>>(
    `${apiEndpoints.stock.items}/items/${encodeURIComponent(id)}/movements`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        type: input.type,
        quantity: input.quantity,
        ...(input.type === 'in' ? { total_cost: input.totalCost } : {}),
        reason: input.reason,
      }),
    },
  )
}

export function transferStockItem(_id: string, _input: StockTransferInput) {
  void _id
  void _input
  return unsupportedApiOperation('Inter-branch stock transfers are not implemented by the backend.')
}

export type {
  StockCategory,
  StockCategoryInput,
  StockItem,
  StockItemInput,
  StockMovement,
  StockMovementInput,
  StockSummary,
  StockTransferInput,
  StockTransferResult,
}
