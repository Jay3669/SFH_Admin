import { apiEndpoints } from '../../services/api/apiEndpoints'
import { authenticatedApiRequest, unsupportedApiRequest } from '../../services/api/apiClient'
import { getStockItems } from '../inventory/stockService'
import type { PaymentMethod, PaymentTender } from '../settings/settings.types'
import { getActiveBranchId } from '../branches/branchService'
import type {
  MenuItem,
  MenuCategory,
  FinancialReport,
  OperatingExpense,
  ProductionAvailability,
  ProductionApiResponse,
  ProductionPreview,
  ProductionRecord,
  ProductionReport,
  ProductionRequest,
  ProductionSale,
  ProductionSaleDetails,
  BillCorrection,
  BillCorrectionChanges,
  Recipe,
  RecipeVersionInput,
} from './production.types'

type ListResponse<T> = ProductionApiResponse<T[]> & {
  pagination?: { page: number; limit: number; total: number; totalPages: number }
}

export type MenuCategoryQuery = {
  page?: number
  limit?: number
  q?: string
  status?: 'all' | 'active' | 'inactive'
  sort?: 'displayOrder' | 'name' | 'createdAt'
  order?: 'asc' | 'desc'
}

type BackendCategory = {
  id: string | number
  category_type: string
  name: string
  description: string | null
  image_url?: string | null
  sort_order: number
  is_active: boolean
  created_at?: string
  updated_at?: string
}

function mapMenuCategory(category: BackendCategory): MenuCategory {
  return {
    id: String(category.id),
    name: category.name,
    description: category.description,
    imageUrl: category.image_url ?? null,
    displayOrder: category.sort_order,
    isActive: category.is_active,
  }
}

export async function getMenuCategories(query: MenuCategoryQuery = {}) {
  const params = new URLSearchParams()
  if (query.page !== undefined) params.set('page', String(query.page))
  if (query.limit !== undefined) params.set('limit', String(query.limit))
  if (query.q) params.set('search', query.q)
  if (query.status === 'active') params.set('is_active', 'true')
  if (query.status === 'inactive') params.set('is_active', 'false')
  const suffix = params.toString() ? `?${params}` : ''
  const response = await authenticatedApiRequest<ProductionApiResponse<{
    rows?: BackendCategory[]
    menu_category?: BackendCategory[]
    pagination?: { page: number; limit: number; total: number; pages: number }
  }>>(
    `${apiEndpoints.stock.categories}/getAllCategories${suffix}${suffix ? '&' : '?'}category_type=menu`,
  )
  const rows = response.data?.rows ?? response.data?.menu_category
  if (!Array.isArray(rows)) throw new Error('The server returned an invalid menu-category list.')
  const pagination = response.data?.pagination
  return {
    ...response,
    data: rows.map(mapMenuCategory),
    pagination: pagination && {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: pagination.pages,
    },
  }
}

export async function getMenuCategory(id: string) {
  const response = await authenticatedApiRequest<ProductionApiResponse<BackendCategory>>(
    `${apiEndpoints.stock.categories}/getCategoryById/${encodeURIComponent(id)}`,
  )
  if (!response.data) throw new Error('The server returned no menu category.')
  if (response.data.category_type !== 'menu') throw new Error('The requested category is not a menu category.')
  return { ...response, data: mapMenuCategory(response.data) }
}

export function createMenuCategory(input: {
  name: string
  description: string | null
  imageUrl: string | null
  displayOrder?: number
  isActive?: boolean
}): Promise<ProductionApiResponse<MenuCategory>> {
  return authenticatedApiRequest<ProductionApiResponse<BackendCategory>>(
    `${apiEndpoints.stock.categories}/createCategory`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: null,
        category_type: 'menu',
        name: input.name,
        description: input.description,
        image_url: input.imageUrl,
        sort_order: input.displayOrder ?? 0,
        is_active: input.isActive ?? true,
      }),
    },
  ).then((response) => {
    if (!response.data) throw new Error('The server returned no created menu category.')
    return { ...response, data: mapMenuCategory(response.data) }
  })
}

export function updateMenuCategory(
  id: string,
  input: Partial<Pick<MenuCategory, 'name' | 'description' | 'imageUrl' | 'displayOrder' | 'isActive'>>,
) {
  return authenticatedApiRequest<ProductionApiResponse<BackendCategory>>(
    `${apiEndpoints.stock.categories}/updateCategory/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.imageUrl === undefined ? {} : { image_url: input.imageUrl }),
        ...(input.displayOrder === undefined ? {} : { sort_order: input.displayOrder }),
        ...(input.isActive === undefined ? {} : { is_active: input.isActive }),
      }),
    },
  ).then((response) => {
    if (!response.data) throw new Error('The server returned no updated menu category.')
    return { ...response, data: mapMenuCategory(response.data) }
  })
}

export function deleteMenuCategory(id: string) {
  return authenticatedApiRequest<ProductionApiResponse<Record<string, never>>>(
    `${apiEndpoints.production.menuCategories}/deleteMenuCategory/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

type BackendMenuItem = {
  id: string | number
  branch_id: string | number | null
  category_id: string | number | null
  parent_id?: string | number | null
  name: string
  description: string | null
  sku: string | null
  price: string | number
  is_active: boolean
  category?: string | null
  metadata?: {
    recordType?: string
    variantName?: string
    category?: string
    fulfillmentType?: 'prepared' | 'stock'
    stockItemId?: string | null
    displayOrder?: number
    isVegetarian?: boolean
    imageUrl?: string | null
    group?: {
      id: string | number
      name: string
      categoryId: string | number
      category?: string
      displayOrder?: number
      isVegetarian?: boolean
      description: string | null
      imageUrl: string | null
    }
  } | null
}

function mapMenuItem(item: BackendMenuItem): MenuItem | null {
  const metadata = item.metadata ?? {}
  if (metadata.recordType === 'group') return null

  const parentId = item.parent_id == null ? null : String(item.parent_id)
  const groupId = metadata.group?.id == null ? parentId ?? String(item.id) : String(metadata.group.id)
  const groupName = metadata.group?.name ?? (
    parentId ? item.name.split(' - ')[0] : item.name
  )
  const variantName = metadata.recordType === 'item'
    ? ''
    : metadata.variantName ?? (
      parentId ? item.name.slice(groupName.length).replace(/^\s*-\s*/, '') || 'Standard' : 'Standard'
    )

  return {
    id: String(item.id),
    itemCode: item.sku ?? undefined,
    name: groupName,
    groupId,
    variantName,
    fulfillmentType: metadata.fulfillmentType ?? 'prepared',
    stockItemId: metadata.stockItemId ?? null,
    ...(metadata.group || parentId ? {
      group: {
        id: groupId,
        name: groupName,
        category: metadata.group?.category ?? metadata.category ?? item.category ?? undefined,
        categoryId: String(metadata.group?.categoryId ?? item.category_id ?? ''),
        displayOrder: metadata.group?.displayOrder ?? metadata.displayOrder ?? 0,
        isVegetarian: metadata.group?.isVegetarian ?? metadata.isVegetarian,
        description: metadata.group?.description ?? item.description,
        imageUrl: metadata.group?.imageUrl ?? null,
      },
    } : {}),
    categoryId: item.category_id == null ? '' : String(item.category_id),
    category: metadata.group?.category ?? item.category ?? undefined,
    displayOrder: metadata.group?.displayOrder ?? metadata.displayOrder ?? 0,
    isVegetarian: metadata.group?.isVegetarian ?? metadata.isVegetarian,
    price: item.price,
    description: metadata.group?.description ?? item.description,
    imageUrl: metadata.imageUrl ?? metadata.group?.imageUrl ?? null,
    isActive: item.is_active,
  }
}

function mapMenuItems(items: BackendMenuItem[]) {
  return items.flatMap((item) => {
    const mapped = mapMenuItem(item)
    return mapped ? [mapped] : []
  })
}

type BackendRecipe = {
  id: string | number
  name: string
  current_version: number
  is_archived: boolean
  menu_item: BackendMenuItem
  versions: Array<{
    id: string | number
    version: number
    base_quantity: string | number
    base_unit_code: string
    expected_yield: string | number
    serving_unit_code: string | null
    wastage_percent: string | number
    instructions: string | null
    cooking_time_minutes: number | null
    ingredients: Array<{
      id: string | number
      stock_item_id: string | number
      quantity_base: string | number
      unit_code: string
      wastage_percent: string | number
      preparation_notes: string | null
      stock_item: {
        id: string | number
        branch_id?: string | number | null
        branch_ids?: Array<string | number>
        name: string
        sku: string | null
        image_url: string | null
        category_id: string | number | null
        category: string | null
        base_unit_code: string
        available_balance: string | number
        reorder_level: string | number
        average_unit_cost: string | number
        is_active: boolean
        created_at: string
        updated_at: string
      }
    }>
  }>
}

function mapRecipe(recipe: BackendRecipe): Recipe {
  const menuItem = mapMenuItem(recipe.menu_item)
  if (!menuItem) throw new Error(`Recipe ${recipe.id} does not reference a menu-item variant.`)
  const versions = recipe.versions.map((version) => ({
    id: String(version.id),
    version: version.version,
    baseProductionQuantity: version.base_quantity,
    baseProductionUnit: version.base_unit_code,
    expectedPlateCount: version.expected_yield,
    servingSize: null,
    servingUnit: version.serving_unit_code,
    preparationInstructions: version.instructions,
    cookingTimeMinutes: version.cooking_time_minutes,
    wastagePercentage: version.wastage_percent,
    ingredients: version.ingredients.map((ingredient) => ({
      id: String(ingredient.id),
      stockItemId: String(ingredient.stock_item_id),
      quantity: ingredient.quantity_base,
      unit: ingredient.unit_code,
      preparationNotes: ingredient.preparation_notes,
      wastagePercentage: ingredient.wastage_percent,
      stockItem: {
        id: String(ingredient.stock_item.id),
        branchIds: ingredient.stock_item.branch_ids?.map(String)
          ?? (ingredient.stock_item.branch_id == null ? [] : [String(ingredient.stock_item.branch_id)]),
        name: ingredient.stock_item.name,
        sku: ingredient.stock_item.sku,
        imageUrl: ingredient.stock_item.image_url,
        categoryId: ingredient.stock_item.category_id == null ? '' : String(ingredient.stock_item.category_id),
        category: ingredient.stock_item.category ?? '',
        unit: ingredient.stock_item.base_unit_code,
        quantity: ingredient.stock_item.available_balance,
        reorderLevel: ingredient.stock_item.reorder_level,
        unitCost: ingredient.stock_item.average_unit_cost,
        isActive: ingredient.stock_item.is_active,
        createdAt: ingredient.stock_item.created_at,
        updatedAt: ingredient.stock_item.updated_at,
      },
    })),
  }))

  return {
    id: String(recipe.id),
    name: recipe.name,
    currentVersion: recipe.current_version,
    isArchived: recipe.is_archived,
    menuItem,
    current: versions.find((version) => version.version === recipe.current_version) ?? null,
    versions,
  }
}

export async function getMenuItems(page = 1, limit = 100) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const response = await authenticatedApiRequest<ProductionApiResponse<{
    rows?: BackendMenuItem[]
    menu_item?: BackendMenuItem[]
    pagination?: { page: number; limit: number; total: number; pages: number }
  }>>(
    `${apiEndpoints.production.menuItems}/getAllMenuItems?${query}`,
  )
  const pagination = response.data?.pagination
  return {
    ...response,
    data: mapMenuItems(response.data?.rows ?? response.data?.menu_item ?? []),
    pagination: pagination && {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: pagination.pages,
    },
  }
}

export async function getAllMenuItems() {
  const limit = 100
  const firstPage = await getMenuItems(1, limit)
  if (!Array.isArray(firstPage.data)) {
    throw new Error('The menu item list response did not include a data list.')
  }

  const items = [...firstPage.data]
  const totalPages = firstPage.pagination?.totalPages ??
    (firstPage.pagination?.total !== undefined
      ? Math.ceil(firstPage.pagination.total / limit)
      : undefined)

  let page = 2
  let hasMore = firstPage.data.length === limit
  while (totalPages !== undefined ? page <= totalPages : hasMore) {
    const response = await getMenuItems(page, limit)
    if (!Array.isArray(response.data)) {
      throw new Error(`The menu item list response for page ${page} did not include a data list.`)
    }
    items.push(...response.data)
    hasMore = response.data.length === limit
    page += 1
  }

  return items
}

export async function createMenuItem(input: {
  name: string
  categoryId: string
  displayOrder: number
  isVegetarian: boolean
  description: string | null
  imageUrl: string | null
  price?: number
  fulfillmentType?: 'prepared' | 'stock'
  stockItemId?: string | null
  variants: Array<{
    name: string
    price: number
    imageUrl: string | null
    fulfillmentType: 'prepared' | 'stock'
    stockItemId: string | null
  }>
}): Promise<ProductionApiResponse<MenuItem[]>> {
  const response = await authenticatedApiRequest<ProductionApiResponse<{
    group: BackendMenuItem | null
    variants: BackendMenuItem[]
  }>>(
    `${apiEndpoints.production.menuItems}/createMenuItem`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: getActiveBranchId(),
        category_id: input.categoryId,
        name: input.name,
        description: input.description,
        image_url: input.imageUrl,
        display_order: input.displayOrder,
        is_vegetarian: input.isVegetarian,
        ...(input.variants.length === 0 ? {
          price: input.price,
          fulfillment_type: input.fulfillmentType,
          stock_item_id: input.stockItemId ?? null,
        } : {}),
        variants: input.variants.map((variant) => ({
          name: variant.name,
          price: variant.price,
          image_url: variant.imageUrl,
          fulfillment_type: variant.fulfillmentType,
          stock_item_id: variant.stockItemId,
        })),
      }),
    },
  )
  if (!Array.isArray(response.data?.variants)) {
    throw new Error('The server did not return the created menu variants.')
  }
  return { ...response, data: mapMenuItems(response.data.variants) }
}

export function updateMenuItem(id: string, _input: {
  name?: string
  categoryId?: string
  displayOrder?: number
  isVegetarian?: boolean
  description?: string | null
  imageUrl?: string | null
  variantImageUrl?: string | null
  variantName?: string
  price?: number
  fulfillmentType?: 'prepared' | 'stock'
  stockItemId?: string | null
  variants?: Array<{
    name: string
    price: number
    imageUrl: string | null
    fulfillmentType: 'prepared' | 'stock'
    stockItemId: string | null
  }>
  isActive?: boolean
}): Promise<ProductionApiResponse<MenuItem>> {
  void _input
  return unsupportedApiRequest(`The backend menu-item model does not support variant editing (${id}).`)
}

export function deleteMenuItem(id: string) {
  return authenticatedApiRequest<ProductionApiResponse<{ deleted: boolean }>>(
    `${apiEndpoints.production.menuItems}/deleteMenuItem/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

export async function getRecipes(status: 'active' | 'archived' | 'all' = 'active') {
  const response = await authenticatedApiRequest<ListResponse<BackendRecipe>>(
    `${apiEndpoints.production.recipes}?status=${encodeURIComponent(status)}`,
  )
  if (!Array.isArray(response.data)) throw new Error('The server returned an invalid recipe list.')
  return { ...response, data: response.data.map(mapRecipe) }
}

export async function createRecipe(input: RecipeVersionInput & { menuItemId: string; name: string }): Promise<ProductionApiResponse<{
  id: string
  name: string
  currentVersion: number
}>> {
  const response = await authenticatedApiRequest<ProductionApiResponse<{
    id: string | number
    name: string
    current_version: number
  }>>(
    apiEndpoints.production.recipes,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: getActiveBranchId(),
        menu_item_id: input.menuItemId,
        name: input.name,
        base_quantity: input.baseProductionQuantity,
        base_unit: input.baseProductionUnit,
        expected_yield: input.expectedPlateCount,
        wastage_percent: input.wastagePercentage,
        cooking_time_minutes: input.cookingTimeMinutes ?? null,
        instructions: input.preparationInstructions ?? null,
        ingredients: input.ingredients.map((ingredient) => ({
          stock_item_id: ingredient.stockItemId,
          quantity: ingredient.quantity,
          unit: ingredient.unit,
          preparation_notes: ingredient.preparationNotes ?? null,
          wastage_percent: ingredient.wastagePercentage,
        })),
      }),
    },
  )
  if (!response.data?.id) throw new Error('The server returned no created recipe.')
  return {
    ...response,
    data: {
      id: String(response.data.id),
      name: response.data.name,
      currentVersion: response.data.current_version,
    },
  }
}

export function createRecipeVersion(id: string, _input: RecipeVersionInput): Promise<ProductionApiResponse<Recipe>> {
  void _input
  return unsupportedApiRequest(`Recipe version management is not implemented by the backend (${id}).`)
}

export function setRecipeArchived(id: string, _isArchived: boolean): Promise<ProductionApiResponse<Recipe>> {
  void _isArchived
  return unsupportedApiRequest(`Recipe archive operations are not implemented by the backend (${id}).`)
}

export function previewProduction(input: ProductionRequest): Promise<ProductionApiResponse<ProductionPreview>> {
  return unsupportedApiRequest(`Production preview is not implemented by the backend (${input.recipeId}).`)
}

export function confirmProduction(input: ProductionRequest & { idempotencyKey: string }): Promise<ProductionApiResponse<ProductionRecord>> {
  return unsupportedApiRequest(`The backend production record requires a production-day and recipe-version ID (${input.recipeId}).`)
}

export function getProductionRecords(query: { from?: string; to?: string; limit?: number } = {}): Promise<ListResponse<ProductionRecord>> {
  return unsupportedApiRequest(`The backend does not expose production-record listing (${query.from ?? ''}–${query.to ?? ''}).`)
}

export function getProductionRecord(id: string): Promise<ProductionApiResponse<ProductionRecord>> {
  return unsupportedApiRequest(`The backend does not expose production-record details (${id}).`)
}

export function updateProductionYield(id: string, actualPlateCount: number): Promise<ProductionApiResponse<ProductionRecord>> {
  return unsupportedApiRequest(`Production yield updates are not implemented by the backend (${id}, ${actualPlateCount}).`)
}

export function cancelProduction(
  id: string,
  input: {
    reason: string
    notes?: string
  },
): Promise<ProductionApiResponse<ProductionRecord>> {
  return unsupportedApiRequest(`Production cancellation is not implemented by the backend (${id}, ${input.reason}).`)
}

export function getProductionReport(from: string, to: string): Promise<ProductionApiResponse<ProductionReport>> {
  return unsupportedApiRequest(`Production reports are not implemented by the backend (${from}–${to}).`)
}

export function getProductionAvailability(productionDate: string): Promise<ProductionApiResponse<ProductionAvailability>> {
  const branchId = getActiveBranchId()
  if (!branchId) return unsupportedApiRequest('Select an active branch before loading daily production.')
  const query = new URLSearchParams({ branch_id: branchId, business_date: productionDate })
  return authenticatedApiRequest<ProductionApiResponse<ProductionAvailability>>(
    `${apiEndpoints.production.days}/availability?${query}`,
  )
}

export function completeProductionSale(input: {
  productionDate: string
  idempotencyKey: string
  settingsUpdatedAt?: string
  paymentMethod: PaymentMethod
  orderType: 'dine_in' | 'takeaway'
  packingCharge: number
  paymentBreakdown?: Partial<Record<PaymentTender, number>>
  cashReceived?: number
  discountAmount: number
  items: Array<{ menuItemId: string; quantity: number }>
}): Promise<ProductionApiResponse<ProductionSale>> {
  const branchId = getActiveBranchId()
  if (!branchId) return unsupportedApiRequest('Select an active branch before completing a bill.')
  return authenticatedApiRequest<ProductionApiResponse<ProductionSale>>(
    `${apiEndpoints.production.days}/sales`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        business_date: input.productionDate,
        idempotency_key: input.idempotencyKey,
        settings_updated_at: input.settingsUpdatedAt,
        payment_method: input.paymentMethod,
        order_type: input.orderType,
        packing_charge: input.packingCharge,
        payment_breakdown: input.paymentBreakdown,
        cash_received: input.cashReceived,
        discount_amount: input.discountAmount,
        items: input.items.map((item) => ({
          menu_item_id: item.menuItemId,
          quantity: item.quantity,
        })),
      }),
    },
  )
}

export function saveDailyMenu(
  businessDate: string,
  activeMenuItemIds: string[],
): Promise<ProductionApiResponse<Record<string, unknown>>> {
  const branchId = getActiveBranchId()
  if (!branchId) return unsupportedApiRequest<ProductionApiResponse<Record<string, unknown>>>('Select an active branch before activating today’s menu.')
  return authenticatedApiRequest<ProductionApiResponse<Record<string, unknown>>>(
    apiEndpoints.production.days,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        business_date: businessDate,
        active_menu_item_ids: activeMenuItemIds,
      }),
    },
  )
}

type DailyProductionClosing = {
  businessDate: string
  items: Array<{
    menuItemId: string
    soldPlates: number
    unsoldPlates: number
    producedPlates: number
    productionCost: number
    wastageCost: number
  }>
  summary: {
    soldPlates: number
    unsoldPlates: number
    producedPlates: number
    productionCost: number
    wastageCost: number
  }
}

export function closeDailyProduction(
  businessDate: string,
  unsoldItems: Array<{ menuItemId: string; quantity: number }>,
): Promise<ProductionApiResponse<DailyProductionClosing>> {
  const branchId = getActiveBranchId()
  if (!branchId) return unsupportedApiRequest<ProductionApiResponse<DailyProductionClosing>>('Select an active branch before closing daily production.')
  return authenticatedApiRequest<ProductionApiResponse<DailyProductionClosing>>(
    `${apiEndpoints.production.days}/close`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        business_date: businessDate,
        unsold_items: unsoldItems.map((item) => ({
          menu_item_id: item.menuItemId,
          quantity: item.quantity,
        })),
      }),
    },
  )
}

export function listProductionSales(query: {
  branchId?: string
  from: string
  to: string
  page?: number
  limit?: number
  search?: string
  paymentStatus?: 'completed' | 'cancelled' | 'all'
}): Promise<ListResponse<ProductionSale>> {
  const branchId = query.branchId || getActiveBranchId()
  if (!branchId) return unsupportedApiRequest('Select an active branch before loading bill history.')
  const params = new URLSearchParams({
    branch_id: branchId,
    from: query.from,
    to: query.to,
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 25),
    payment_status: query.paymentStatus ?? 'all',
  })
  if (query.search?.trim()) params.set('search', query.search.trim())
  return authenticatedApiRequest<ProductionApiResponse<{
    rows: ProductionSale[]
    pagination?: { page: number; limit: number; total: number; pages: number }
  }>>(`${apiEndpoints.production.days}/sales?${params}`)
    .then((response) => {
      const payload = response.data
      if (!payload || !Array.isArray(payload.rows)) throw new Error('The server returned an invalid bill history response.')
      const rows = payload.rows
      const pagination = payload.pagination
      return {
        ...response,
        data: rows,
        pagination: pagination && {
          ...pagination,
          totalPages: pagination.pages,
        },
      }
    })
}

export function getProductionSaleDetails(saleId: string): Promise<ProductionApiResponse<ProductionSaleDetails>> {
  const branchId = getActiveBranchId()
  if (!branchId) return unsupportedApiRequest('Select an active branch before loading bill details.')
  const params = new URLSearchParams({ branch_id: branchId })
  return authenticatedApiRequest<ProductionApiResponse<ProductionSaleDetails>>(
    `${apiEndpoints.production.days}/sales/${encodeURIComponent(saleId)}?${params}`,
  )
}

export function listBillCorrections(status: 'pending' | 'approved' | 'declined' | 'all' = 'pending'): Promise<ProductionApiResponse<BillCorrection[]>> {
  return unsupportedApiRequest(`Bill corrections are not implemented by the backend (${status}).`)
}

export function createBillCorrectionRequest(
  saleId: string,
  input: { reason: string; changes: BillCorrectionChanges },
): Promise<ProductionApiResponse<BillCorrection>> {
  return unsupportedApiRequest(`Bill corrections are not implemented by the backend (${saleId}, ${input.reason}).`)
}

export function applyAdminBillCorrection(
  saleId: string,
  input: { reason: string; changes: BillCorrectionChanges },
): Promise<ProductionApiResponse<{ bill: ProductionSaleDetails; correction: BillCorrection }>> {
  return unsupportedApiRequest(`Direct bill corrections are not implemented by the backend (${saleId}, ${input.reason}).`)
}

export function decideBillCorrection(
  correctionId: string,
  input: { decision: 'approve' | 'decline'; note?: string; changes?: BillCorrectionChanges },
): Promise<ProductionApiResponse<BillCorrection>> {
  return unsupportedApiRequest(`Bill correction decisions are not implemented by the backend (${correctionId}, ${input.decision}).`)
}

export function settleBillCorrection(
  correctionId: string,
  input: { settlementDate: string; note: string },
): Promise<ProductionApiResponse<BillCorrection>> {
  return unsupportedApiRequest(`Bill correction settlement is not implemented by the backend (${correctionId}, ${input.settlementDate}).`)
}

export function getFinancialReport(
  from: string,
  to: string,
  filters: {
    categoryId?: string
    menuItemId?: string
    paymentMethod?: PaymentMethod | 'all'
    paymentStatus?: 'completed' | 'failed' | 'cancelled' | 'all'
  } = {},
): Promise<ProductionApiResponse<FinancialReport>> {
  return unsupportedApiRequest(`Financial sales reports are not implemented by the backend (${from}–${to}, ${JSON.stringify(filters)}).`)
}

export async function getOperatingExpenses(from: string, to: string) {
  const branchId = getActiveBranchId()
  if (!branchId) throw new Error('Select an active branch before loading expenses.')
  const query = new URLSearchParams({ branch_id: branchId })
  const response = await authenticatedApiRequest<ProductionApiResponse<Array<{
    id: string | number
    expense_date: string
    category_id: string | number | null
    description: string
    amount: string | number
  }>>>(`${apiEndpoints.production.expenses}?${query}`)
  const rows = Array.isArray(response.data) ? response.data : []
  return {
    ...response,
    data: rows
      .filter((expense) => expense.expense_date >= from && expense.expense_date <= to)
      .map((expense) => ({
        id: String(expense.id),
        expenseDate: expense.expense_date,
        category: expense.category_id == null ? '' : String(expense.category_id),
        description: expense.description,
        amount: expense.amount,
      })),
  }
}

export async function createOperatingExpense(input: {
  expenseDate: string
  category: string
  description: string
  amount: number
}) {
  const branchId = getActiveBranchId()
  if (!branchId) throw new Error('Select an active branch before creating an expense.')
  return authenticatedApiRequest<ProductionApiResponse<OperatingExpense>>(
    apiEndpoints.production.expenses,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        expense_date: input.expenseDate,
        description: input.description,
        amount: input.amount,
      }),
    },
  )
}

export function getActiveStockItems() {
  return getStockItems({ q: '', status: 'active', page: 1, limit: 100 })
}

