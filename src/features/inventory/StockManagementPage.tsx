import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Autocomplete, Checkbox, Chip, TextField, createFilterOptions } from '@mui/material'
import { AppTooltip } from '../../components/common/Tooltip/AppTooltip'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { Icon } from '../../components/common/Icon/Icon'
import { AdminLayout } from '../../layouts/AdminLayout'
import type { AuthUser } from '../../types/auth.types'
import {
  archiveStockItem,
  createStockCategory,
  createStockItem,
  deleteStockCategory,
  getStockCategories,
  getStockItems,
  getStockMovements,
  getNextStockSku,
  getStockSummary,
  recordStockMovement,
  restoreStockItem,
  getStockTransferDestinationItems,
  transferStockItem,
  updateStockCategory,
  updateStockItem,
} from './stockService'
import type {
  StockCategory,
  StockCategoryInput,
  StockItem,
  StockItemInput,
  StockMovement,
  StockMovementInput,
  StockSummary,
  StockTransferInput,
} from './stock.types'
import { capitalizeFirstLetter } from '../../utils/capitalizeFirstLetter'
import { AppTextField } from '../../components/common/AppTextField'
import { AppSelect } from '../../components/common/AppSelect'
import { AppAutocomplete } from '../../components/common/AppAutocomplete'
import { AppButton } from '../../components/common/AppButton'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { TablePagination } from '../../components/tables/TablePagination/TablePagination'
import { ArrowRightLeft, SlidersHorizontal } from 'lucide-react'
import './stock.css'
import { getActiveBranchId, getBranches, type Branch } from '../branches/branchService'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import noCategoryImage from '../../assets/images/no-category-image.png'

type Tab = 'items' | 'activity' | 'categories'
type ItemFilter = 'active' | 'low' | 'out' | 'inactive'
type DialogState =
  | { type: 'item'; item?: StockItem }
  | { type: 'movement'; item: StockItem }
  | { type: 'transfer'; item: StockItem }
  | { type: 'category'; category?: StockCategory; defaultDisplayOrder?: number }
  | null
type ConfirmationState = {
  title: string
  message: string
  confirmLabel: string
  icon: 'delete' | 'deactivate'
  onConfirm: () => void
} | null

const PAGE_SIZE = 10
const asNumber = (value: number | string) => Number(value)
const quantityText = (value: number | string, unit: string) =>
  `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(asNumber(value))} ${unit}`
const moneyText = (value: number | string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
    .format(asNumber(value))
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The stock request could not be completed.'
const nextDisplayOrder = (records: readonly { displayOrder?: number }[]) =>
  records.reduce(
    (next, record) => Number.isFinite(record.displayOrder)
      && record.displayOrder !== undefined
      ? Math.max(next, record.displayOrder + 1)
      : next,
    1,
  )

function StockItemName({ name }: { name: string }) {
  const shouldScroll = name.length > 15

  return (
    <span
      className={`stock-item-name${shouldScroll ? ' stock-item-name-scroll' : ''}`}
      title={name}
    >
      {shouldScroll ? (
        <span className="stock-item-name-track">
          <span className="stock-item-name-copy">{name}</span>
          <span className="stock-item-name-copy" aria-hidden="true">{name}</span>
        </span>
      ) : name}
    </span>
  )
}

function StockCategoryImage({ category }: { category: StockCategory }) {
  const [imageSource, setImageSource] = useState(category.imageUrl || noCategoryImage)
  const [isLoading, setIsLoading] = useState(true)

  return (
    <span className="stock-category-image-frame" aria-busy={isLoading}>
      {isLoading && <span className="stock-category-image-spinner" role="status" aria-label="Loading category image" />}
      <img
        className="stock-category-image"
        src={imageSource}
        alt={category.imageUrl ? `${category.name} category` : ''}
        loading="lazy"
        onLoad={() => setIsLoading(false)}
        onError={() => {
          if (imageSource !== noCategoryImage) setImageSource(noCategoryImage)
          else setIsLoading(false)
        }}
      />
    </span>
  )
}

export function StockManagementPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const [tab, setTab] = useState<Tab>('items')
  const [filter, setFilter] = useState<ItemFilter>('active')
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [items, setItems] = useState<StockItem[]>([])
  const [categories, setCategories] = useState<StockCategory[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [summary, setSummary] = useState<StockSummary | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<DialogState>(null)
  const [confirmation, setConfirmation] = useState<ConfirmationState>(null)

  function beginLoad() {
    setError('')
    setIsLoading(true)
  }

  function refreshData() {
    beginLoad()
    setRefreshKey((key) => key + 1)
  }

  useEffect(() => {
    let active = true
    const listRequest = tab === 'items'
      ? getStockItems({ q: search, status: filter, page, limit: PAGE_SIZE })
      : tab === 'activity'
        ? getStockMovements(page, PAGE_SIZE)
        : Promise.resolve(undefined)
    const categoriesRequest = tab === 'activity' ? Promise.resolve(undefined) : getStockCategories()

    Promise.all([getStockSummary(), listRequest, categoriesRequest])
      .then(([summaryResponse, listResponse, categoriesResponse]) => {
        if (!active) return
        setSummary(summaryResponse.data ?? null)
        if (categoriesResponse) {
          setCategories(Array.isArray(categoriesResponse.data) ? categoriesResponse.data : [])
        }
        if (tab === 'items' && listResponse) {
          setItems(Array.isArray(listResponse.data) ? listResponse.data as StockItem[] : [])
        } else if (tab === 'activity' && listResponse) {
          setMovements(Array.isArray(listResponse.data) ? listResponse.data as StockMovement[] : [])
        }
        setTotalPages(Math.max(1, listResponse?.pagination?.totalPages ?? 1))
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorText(requestError))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => { active = false }
  }, [filter, page, refreshKey, search, tab])

  async function saveItem(input: StockItemInput, item?: StockItem) {
    if (item) {
      const currentBranchIds = item.branchIds ?? []
      const assignmentsUnchanged = input.branchIds.length === currentBranchIds.length
        && input.branchIds.every((branchId) => currentBranchIds.includes(branchId))
      const { branchIds, ...itemFields } = input
      await updateStockItem(item.id, assignmentsUnchanged ? itemFields : { ...itemFields, branchIds })
    } else {
      await createStockItem(input)
    }
    setDialog(null)
    setNotice(item ? 'Stock item updated.' : 'Stock item created.')
    refreshData()
  }

  async function saveTransfer(item: StockItem, input: StockTransferInput) {
    await transferStockItem(item.id, input)
    setDialog(null)
    setNotice(`${item.name} transferred to the destination branch.`)
    refreshData()
  }

  async function openAddStockItemDialog() {
    setDialog({ type: 'item' })
  }

  async function saveCategory(input: StockCategoryInput, category?: StockCategory) {
    if (category) await updateStockCategory(category.id, input)
    else await createStockCategory(input)
    setDialog(null)
    setNotice(category ? 'Stock category updated.' : 'Stock category created.')
    refreshData()
  }

  async function saveMovement(item: StockItem, input: StockMovementInput) {
    await recordStockMovement(item.id, input)
    setDialog(null)
    setNotice('Stock movement recorded.')
    refreshData()
  }

  function handleArchive(item: StockItem) {
    setConfirmation({
      title: 'Archive stock item?',
      message: `Archive ${item.name}? Its movement history will be retained.`,
      confirmLabel: 'Archive item',
      icon: 'deactivate',
      onConfirm: () => {
        setConfirmation(null)
        void archiveItem(item)
      },
    })
  }

  async function archiveItem(item: StockItem) {
    beginLoad()
    try {
      await archiveStockItem(item.id)
      setNotice(`${item.name} archived.`)
      refreshData()
    } catch (requestError) {
      setError(errorText(requestError))
      setIsLoading(false)
    }
  }

  async function handleRestore(item: StockItem) {
    beginLoad()
    try {
      await restoreStockItem(item.id)
      setNotice(`${item.name} restored.`)
      refreshData()
    } catch (requestError) {
      setError(errorText(requestError))
      setIsLoading(false)
    }
  }

  function handleDeleteCategory(category: StockCategory) {
    setConfirmation({
      title: 'Delete stock category?',
      message: `Delete ${category.name}? Categories with assigned items cannot be deleted.`,
      confirmLabel: 'Delete category',
      icon: 'delete',
      onConfirm: () => {
        setConfirmation(null)
        void deleteCategory(category)
      },
    })
  }

  async function deleteCategory(category: StockCategory) {
    beginLoad()
    try {
      await deleteStockCategory(category.id)
      setNotice(`${category.name} deleted.`)
      refreshData()
    } catch (requestError) {
      setError(errorText(requestError))
      setIsLoading(false)
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setSearch(searchText.trim())
    refreshData()
  }

  function resetItemFilters() {
    setSearchText('')
    setSearch('')
    setFilter('active')
    setPage(1)
    refreshData()
  }

  return (
    <AdminLayout
      user={user}
      roleLabel="Administrator"
      sectionTitle="Stock management"
      onLogout={onLogout}
    >
      <main className="stock-page">
        <div className="stock-page-heading">
          <div>
            <p className="eyebrow">INVENTORY CONTROL</p>
            <h1>Stock management</h1>
            <p className="stock-subtitle">Track ingredients and supplies, record every movement, and stay ahead of low stock.</p>
          </div>
          {tab === 'categories' ? (
            <button
              className="sfh-button"
              type="button"
              onClick={() => setDialog({ type: 'category', defaultDisplayOrder: nextDisplayOrder(categories) })}
            >
              <Icon name="add" size={16} /> Add category
            </button>
          ) : tab === 'items' ? (
            <button className="sfh-button" type="button" onClick={() => void openAddStockItemDialog()}>
              <Icon name="add" size={16} /> Add stock item
            </button>
          ) : null}
        </div>

        <section className="stock-metrics" aria-label="Stock summary">
          <MetricCard label="Total items" value={summary?.totalItems ?? '—'} icon="▦" tone="gold" />
          <MetricCard label="Low stock" value={summary?.lowStock ?? '—'} icon="↘" tone="orange" />
          <MetricCard label="Out of stock" value={summary?.outOfStock ?? '—'} icon="!" tone="red" />
          <MetricCard label="Used today" value={summary?.dailyUsedItems ?? '—'} icon="↗" tone="blue" />
          <MetricCard label="Stock value" value={summary ? moneyText(summary.stockValue) : '—'} icon="₹" tone="green" />
        </section>
        {summary && (summary.dailyUsage?.length ?? 0) > 0 && (
          <section className="stock-daily-usage" aria-label="Today's stock usage">
            <div>
              <strong>Today's usage</strong>
              <span>Distinct items issued today</span>
            </div>
            <ul>
              {summary.dailyUsage?.map((usage) => (
                <li key={usage.itemId}>
                  <span>{usage.name}</span>
                  <strong>{quantityText(usage.quantity, usage.unit)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}

        {notice && <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}>
          <div className="stock-notice" role="status">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" size={16} /></button>
          </div>
        </AutoDismissMessage>}
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}>
          <div className="stock-error" role="alert">
            <span>{error}</span>
            <button className="sfh-button sfh-button-secondary" type="button" onClick={refreshData}>
              Retry
            </button>
          </div>
        </AutoDismissMessage>}

        <section className="stock-panel">
          <div className="stock-panel-top">
            <div className="sfh-tabs" role="tablist" aria-label="Stock views">
              <button
                className="sfh-tab"
                type="button"
                role="tab"
                aria-selected={tab === 'items'}
                onClick={() => { setTab('items'); setPage(1); refreshData() }}
              >
                Items
              </button>
              <button
                className="sfh-tab"
                type="button"
                role="tab"
                aria-selected={tab === 'activity'}
                onClick={() => { setTab('activity'); setPage(1); refreshData() }}
              >
                Movement history
              </button>
              <button
                className="sfh-tab"
                type="button"
                role="tab"
                aria-selected={tab === 'categories'}
                onClick={() => { setTab('categories'); setPage(1); refreshData() }}
              >
                Categories
              </button>
            </div>
            {tab === 'items' && (
              <form className="stock-filters" onSubmit={submitSearch}>
                <AppTextField
                  aria-label="Search stock items"
                  placeholder="Search stock item name"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  slotProps={{ input: { startAdornment: <span aria-hidden="true" style={{ paddingRight: 8, color: '#77766F' }}>⌕</span> } }}
                />
                <AppSelect
                  aria-label="Filter stock items"
                  value={filter}
                  onChange={(event) => {
                    beginLoad()
                    setFilter(event.target.value as ItemFilter)
                    setPage(1)
                  }}
                  options={[
                    { value: 'active', label: 'All active' },
                    { value: 'low', label: 'Low stock' },
                    { value: 'out', label: 'Out of stock' },
                    { value: 'inactive', label: 'Archived' },
                  ]}
                />
                <AppButton variant="contained" type="submit">Search</AppButton>
                <AppTooltip title="Reset filters">
                  <AppButton
                    variant="outlined"
                    type="button"
                    aria-label="Reset filters"
                    onClick={resetItemFilters}
                  >
                    <Icon name="reset" size={14} />
                  </AppButton>
                </AppTooltip>
              </form>
            )}
          </div>

          {isLoading ? (
            <div className="stock-empty"><ApiLoadingIndicator label="Loading stock data…" compact /></div>
          ) : tab === 'items' ? (
            <ItemsTable
              items={items}
              archived={filter === 'inactive'}
              canTransfer={user.role === 'admin'}
              onEdit={(item) => setDialog({ type: 'item', item })}
              onMovement={(item) => setDialog({ type: 'movement', item })}
              onTransfer={(item) => setDialog({ type: 'transfer', item })}
              onArchive={handleArchive}
              onRestore={handleRestore}
            />
          ) : tab === 'activity' ? (
            <MovementTable movements={movements} />
          ) : (
            <CategoriesTable
              categories={categories}
              onEdit={(category) => setDialog({ type: 'category', category })}
              onDelete={handleDeleteCategory}
            />
          )}

          {!isLoading && tab !== 'categories' && (tab === 'items' ? items.length : movements.length) > 0 && (
            <TablePagination
              page={page}
              pageCount={totalPages}
              alwaysShow
              onPageChange={(nextPage) => {
                beginLoad()
                setPage(nextPage)
              }}
            />
          )}
        </section>
      </main>

      {dialog?.type === 'item' && (
        <ItemDialog
          item={dialog.item}
          categories={categories}
          onClose={() => setDialog(null)}
          onSave={saveItem}
        />
      )}
      {dialog?.type === 'movement' && (
        <MovementDialog
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSave={saveMovement}
        />
      )}
      {dialog?.type === 'transfer' && (
        <TransferDialog
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSave={saveTransfer}
        />
      )}
      {dialog?.type === 'category' && (
        <CategoryDialog
          category={dialog.category}
          defaultDisplayOrder={dialog.defaultDisplayOrder ?? 1}
          onClose={() => setDialog(null)}
          onSave={saveCategory}
        />
      )}
      {confirmation && <ConfirmDialog
        title={confirmation.title}
        message={confirmation.message}
        confirmLabel={confirmation.confirmLabel}
        icon={confirmation.icon}
        onCancel={() => setConfirmation(null)}
        onConfirm={confirmation.onConfirm}
      />}
    </AdminLayout>
  )
}

function MetricCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: string | number
  icon: string
  tone: string
}) {
  return (
    <article className={`stock-metric stock-metric-card-${tone}`}>
      <span className={`stock-metric-icon stock-metric-${tone}`} aria-hidden="true">{icon}</span>
      <div className="stock-metric-copy">
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  )
}

function ItemsTable({
  items,
  archived,
  canTransfer,
  onEdit,
  onMovement,
  onTransfer,
  onArchive,
  onRestore,
}: {
  items: StockItem[]
  archived: boolean
  canTransfer: boolean
  onEdit: (item: StockItem) => void
  onMovement: (item: StockItem) => void
  onTransfer: (item: StockItem) => void
  onArchive: (item: StockItem) => void
  onRestore: (item: StockItem) => void
}) {
  if (items.length === 0) {
    return (
      <div className="stock-empty">
        <span className="stock-empty-icon">◈</span>
        <strong>No stock items found</strong>
        <span>{archived ? 'Archived items will appear here.' : 'Add an item or adjust the search and filters.'}</span>
      </div>
    )
  }

  return (
    <div className="sfh-table-wrap stock-table-wrap">
      <table className="sfh-table stock-table">
        <thead>
          <tr>
            <th>Stock item</th>
            <th>Category</th>
            <th>On hand</th>
            <th>Reorder at</th>
            <th>Weighted avg cost / unit</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const quantity = asNumber(item.quantity)
            const reorderLevel = asNumber(item.reorderLevel)
            const status = quantity <= 0
              ? 'out'
              : reorderLevel > 0 && quantity <= reorderLevel
                ? 'low'
                : 'healthy'
            return (
              <tr key={item.id}>
                <td>
                  <StockItemName name={item.name} />
                  <small className="stock-item-sku">{item.sku || 'No SKU'} · {item.unit}</small>
                </td>
                <td>{item.category}</td>
                <td className="stock-quantity">{quantityText(item.quantity, item.unit)}</td>
                <td>{quantityText(item.reorderLevel, item.unit)}</td>
                <td>{moneyText(item.unitCost)} / {item.unit}</td>
                <td><span className={`stock-status stock-status-${status}`}>{status === 'healthy' ? 'In stock' : status === 'low' ? 'Low stock' : 'Out of stock'}</span></td>
                <td>
                  <div className="stock-row-actions">
                    {archived ? (
                      <AppTooltip title={`Restore ${item.name}`}>
                        <button type="button" onClick={() => onRestore(item)}>
                          <Icon name="activate" size={14} />
                        </button>
                      </AppTooltip>
                    ) : (
                      <>
                        <AppTooltip title={`Adjust ${item.name}`}>
                          <button
                            type="button"
                            aria-label={`Adjust ${item.name}`}
                            onClick={() => onMovement(item)}
                          >
                            <SlidersHorizontal size={14} />
                          </button>
                        </AppTooltip>
                        <AppTooltip title={`Edit ${item.name}`}>
                          <button type="button" onClick={() => onEdit(item)}>
                            <Icon name="edit" size={14} />
                          </button>
                        </AppTooltip>
                        {canTransfer && (
                          <AppTooltip title={quantity > 0 ? `Transfer ${item.name} to another branch` : 'No stock available to transfer'}>
                            <button
                              type="button"
                              aria-label={`Transfer ${item.name} to another branch`}
                              disabled={quantity <= 0}
                              onClick={() => onTransfer(item)}
                            >
                              <ArrowRightLeft size={14} />
                            </button>
                          </AppTooltip>
                        )}
                        <AppTooltip title={`Archive ${item.name}`}>
                          <button className="stock-archive-action" type="button" onClick={() => onArchive(item)}>
                            <Icon name="deactivate" size={14} />
                          </button>
                        </AppTooltip>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function MovementTable({ movements }: { movements: StockMovement[] }) {
  const { formatTimestamp } = useDateTimeFormat()
  if (movements.length === 0) {
    return (
      <div className="stock-empty">
        <span className="stock-empty-icon">↔</span>
        <strong>No movement history yet</strong>
        <span>Receiving, issuing, and counting stock will appear here.</span>
      </div>
    )
  }
  return (
    <div className="sfh-table-wrap stock-table-wrap">
      <table className="sfh-table stock-table">
        <thead>
          <tr><th>Date</th><th>Item</th><th>Movement</th><th>Change</th><th>Unit cost</th><th>Balance</th><th>Reason</th></tr>
        </thead>
        <tbody>
          {movements.map((movement) => {
            const change = asNumber(movement.change)
            const direction = movement.type === 'count' ? 'Count' : movement.type === 'in' ? 'Received' : 'Issued'
            return (
              <tr key={movement.id}>
                <td>{formatTimestamp(movement.createdAt)}</td>
                <td>
                  <StockItemName name={movement.item?.name || 'Archived item'} />
                  <small className="stock-item-sku">{movement.item?.sku || movement.unit}</small>
                </td>
                <td><span className={`stock-status stock-status-${movement.type}`}>{direction}</span></td>
                <td className={change < 0 ? 'stock-change-negative' : 'stock-change-positive'}>
                  {change > 0 ? '+' : ''}{quantityText(change, movement.unit)}
                </td>
                <td>{movement.unitCost === null ? '—' : `${moneyText(movement.unitCost)} / ${movement.unit}`}</td>
                <td>{quantityText(movement.afterQuantity, movement.unit)}</td>
                <td>{movement.reason}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function CategoriesTable({
  categories,
  onEdit,
  onDelete,
}: {
  categories: StockCategory[]
  onEdit: (category: StockCategory) => void
  onDelete: (category: StockCategory) => void
}) {
  if (categories.length === 0) {
    return (
      <div className="stock-empty">
        <span className="stock-empty-icon">◈</span>
        <strong>No stock categories yet</strong>
        <span>Create a category before adding stock items.</span>
      </div>
    )
  }
  return (
    <div className="sfh-table-wrap stock-table-wrap">
      <table className="sfh-table stock-table">
        <thead><tr><th>Order</th><th>Image</th><th>Category</th><th>Description</th><th>Actions</th></tr></thead>
        <tbody>
          {categories.map((category) => (
            <tr key={category.id}>
              <td>{category.displayOrder}</td>
              <td>
                <StockCategoryImage key={category.imageUrl || noCategoryImage} category={category} />
              </td>
              <td><span className="stock-item-name">{category.name}</span></td>
              <td>
                {category.description ? (
                  <AppTooltip title={category.description}>
                    <span>
                      {category.description.length > 50
                        ? `${category.description.slice(0, 50)}....`
                        : category.description}
                    </span>
                  </AppTooltip>
                ) : '—'}
              </td>
              <td>
                <div className="stock-row-actions">
                  <AppTooltip title={`Edit ${category.name}`}>
                    <button type="button" onClick={() => onEdit(category)}>
                      <Icon name="edit" size={14} />
                    </button>
                  </AppTooltip>
                  <AppTooltip title={`Delete ${category.name}`}>
                    <button className="stock-archive-action" type="button" onClick={() => onDelete(category)}>
                      <Icon name="delete" size={14} />
                    </button>
                  </AppTooltip>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Modal({
  title,
  description,
  onClose,
  children,
}: {
  title: string
  description: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className="stock-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="stock-modal" role="dialog" aria-modal="true" aria-labelledby="stock-modal-title">
        <div className="stock-modal-heading">
          <div>
            <h2 id="stock-modal-title">{title}</h2>
            <p>{description}</p>
          </div>
          <button type="button" className="stock-modal-close" aria-label="Close dialog" onClick={onClose}><Icon name="close" size={17} /></button>
        </div>
        {children}
      </section>
    </div>
  )
}

type BranchSelectorOption = {
  id: string
  label: string
  selectAll?: boolean
}

const filterBranchOptions = createFilterOptions<BranchSelectorOption>({
  stringify: (option) => option.label,
})

function BranchMultiSelect({
  branches,
  selectedBranchIds,
  onChange,
  disabled,
  error,
}: {
  branches: Branch[]
  selectedBranchIds: string[]
  onChange: (branchIds: string[]) => void
  disabled: boolean
  error?: string
}) {
  const branchOptions: BranchSelectorOption[] = branches.map((branch) => ({
    id: branch.id,
    label: `${branch.name} (${branch.code})`,
  }))
  const allSelected = branchOptions.length > 0 && selectedBranchIds.length === branchOptions.length
  const selectAllOption: BranchSelectorOption = {
    id: '__select_all_branches__',
    label: allSelected ? 'Deselect all branches' : 'Select all branches',
    selectAll: true,
  }
  const selectedOptions = branchOptions.filter((option) => selectedBranchIds.includes(option.id))

  return (
    <Autocomplete<BranchSelectorOption, true, false, false>
      multiple
      disableCloseOnSelect
      disabled={disabled}
      options={[selectAllOption, ...branchOptions]}
      value={selectedOptions}
      filterOptions={(options, state) => [
        selectAllOption,
        ...filterBranchOptions(options.filter((option) => !option.selectAll), state),
      ]}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      onChange={(_event, selected) => {
        if (selected.some((option) => option.selectAll)) {
          onChange(allSelected ? [] : branchOptions.map((option) => option.id))
          return
        }
        onChange(selected.map((option) => option.id))
      }}
      renderOption={(props, option, { selected }) => {
        const { key, ...optionProps } = props
        const isSelected = option.selectAll ? allSelected : selected
        const isIndeterminate = Boolean(
          option.selectAll &&
          selectedBranchIds.length > 0 &&
          !allSelected,
        )
        return (
          <li key={key} {...optionProps}>
            <Checkbox
              checked={isSelected}
              indeterminate={isIndeterminate}
              size="small"
              disableRipple
              sx={{ mr: 1, p: 0.5 }}
            />
            {option.label}
          </li>
        )
      }}
      renderValue={(value, getItemProps) => value.map((option, index) => {
        const { key, ...itemProps } = getItemProps({ index })
        return <Chip key={key} label={option.label} size="small" {...itemProps} />
      })}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder="Search branches"
          required={selectedBranchIds.length === 0}
          error={Boolean(error)}
          helperText={error}
        />
      )}
    />
  )
}

function ItemDialog({
  item,
  categories,
  onClose,
  onSave,
}: {
  item?: StockItem
  categories: StockCategory[]
  onClose: () => void
  onSave: (input: StockItemInput, item?: StockItem) => Promise<void>
}) {
  const [name, setName] = useState(capitalizeFirstLetter(item?.name ?? ''))
  const [sku, setSku] = useState(item?.sku ?? '')
  const [skuPreview, setSkuPreview] = useState<{
    categoryId: string
    nextSku: string | null
    requiresInitialSku: boolean
  } | null>(null)
  const [isLoadingSkuPreview, setIsLoadingSkuPreview] = useState(false)
  const [skuPreviewError, setSkuPreviewError] = useState('')
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? '')
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? categories.find((category) => category.name === item?.category)?.id ?? '',
  )
  const [unit, setUnit] = useState(item?.unit ?? 'kg')
  const [reorderLevel, setReorderLevel] = useState(item ? String(item.reorderLevel) : '0')
  const [branches, setBranches] = useState<Branch[]>([])
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>(() => item?.branchIds ?? [])
  const [isLoadingBranches, setIsLoadingBranches] = useState(true)
  const [branchLoadError, setBranchLoadError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getBranches()
      .then((response) => {
        if (!Array.isArray(response.data)) throw new Error('The server did not return a branch list.')
        if (!active) return
        const availableBranches = response.data
        setBranches(availableBranches)
        const availableIds = new Set(availableBranches.map((branch) => branch.id))
        if (item) {
          setSelectedBranchIds((item.branchIds ?? []).filter((id) => availableIds.has(id)))
        } else {
          const activeBranchId = getActiveBranchId()
          setSelectedBranchIds(activeBranchId && availableIds.has(activeBranchId) ? [activeBranchId] : [])
        }
        if (availableBranches.length === 0) {
          setBranchLoadError('No active branches are available to assign.')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setBranchLoadError(errorText(requestError))
      })
      .finally(() => {
        if (active) setIsLoadingBranches(false)
      })
    return () => { active = false }
  }, [item])

  useEffect(() => {
    let active = true
    if (item || !categoryId) return () => { active = false }
    getNextStockSku(categoryId)
      .then((preview) => {
        if (!active) return
        setSkuPreview({ ...preview, categoryId })
      })
      .catch((requestError: unknown) => {
        if (active) setSkuPreviewError(errorText(requestError))
      })
      .finally(() => {
        if (active) setIsLoadingSkuPreview(false)
      })
    return () => { active = false }
  }, [categoryId, item])

  const currentSkuPreview = skuPreview?.categoryId === categoryId ? skuPreview : null
  const displayedSku = item?.sku ?? currentSkuPreview?.nextSku ?? sku

  function changeCategory(nextCategoryId: string) {
    setCategoryId(nextCategoryId)
    if (!item) {
      setSku('')
      setSkuPreview(null)
      setSkuPreviewError('')
      setIsLoadingSkuPreview(Boolean(nextCategoryId))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (isLoadingBranches) {
      setError('Wait for the branch list to finish loading.')
      return
    }
    if (branchLoadError) {
      setError(branchLoadError)
      return
    }
    if (selectedBranchIds.length === 0) {
      setError('Select at least one branch.')
      return
    }
    if (!categoryId) {
      setError('Select a stock category.')
      return
    }
    if (isLoadingSkuPreview) {
      setError('Wait for the category SKU sequence to finish loading.')
      return
    }
    if (skuPreviewError) {
      setError(skuPreviewError)
      return
    }
    if (!item && !displayedSku.trim()) {
      setError('Enter an initial SKU to configure this category sequence.')
      return
    }
    setIsSaving(true)
    try {
      await onSave({
        branchIds: selectedBranchIds,
        name: name.trim(),
        sku: displayedSku.trim() || null,
        imageUrl: imageUrl.trim() || null,
        categoryId,
        unit: unit.trim(),
        reorderLevel: Number(reorderLevel),
      }, item)
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      title={item ? 'Edit stock item' : 'Add stock item'}
      description="Set the stock item details and low-stock threshold. New SKUs follow the category sequence."
      onClose={onClose}
    >
      <form className="stock-form sfh-dialog-form" onSubmit={submit}>
        <div className="stock-form-grid">
          <FormField label="Item name">
            <AppTextField placeholder="Item name" required value={name} onChange={(event) => setName(capitalizeFirstLetter(event.target.value))} slotProps={{ htmlInput: { maxLength: 120 } }} />
          </FormField>
          <FormField label="SKU">
            <AppTextField
              placeholder={item ? 'Existing SKU' : 'Select a category first'}
              required={!item}
              value={displayedSku}
              onChange={(event) => setSku(event.target.value.toUpperCase())}
              error={Boolean(skuPreviewError)}
              helperText={skuPreviewError || (
                item
                  ? 'Existing SKUs cannot be changed.'
                  : isLoadingSkuPreview
                    ? 'Loading the category SKU sequence…'
                    : currentSkuPreview?.nextSku
                      ? 'Generated automatically from the category sequence.'
                      : currentSkuPreview?.requiresInitialSku
                        ? 'Enter the first SKU for this category; it must end in digits.'
                        : 'Select a category to load its SKU sequence.'
              )}
              slotProps={{ htmlInput: {
                maxLength: 64,
                pattern: '[A-Z0-9._/-]*',
                title: 'Use letters, numbers, dot, underscore, slash, or hyphen. The initial SKU must end in digits.',
                readOnly: Boolean(item) || !categoryId || isLoadingSkuPreview || Boolean(currentSkuPreview?.nextSku) || Boolean(skuPreviewError),
              } }}
            />
          </FormField>
          <FormField label="Image URL">
            <AppTextField
              placeholder="Optional image URL"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 2048 } }}
            />
          </FormField>
          <FormField label="Category">
            {item ? (
              <AppSelect
                placeholder="Category"
                displayEmpty
                required
                value={categoryId}
                onChange={(event) => changeCategory(event.target.value)}
                options={[
                  { value: '', label: 'Select a category', disabled: true },
                  ...categories.map((category) => ({ value: category.id, label: category.name })),
                ]}
              />
            ) : (
              <AppAutocomplete
                openOnFocus
                noOptionsText="No categories found"
                value={categories
                  .map((category) => ({ value: category.id, label: category.name }))
                  .find((category) => category.value === categoryId) ?? null}
                onChange={(_event, selectedCategory) => {
                  changeCategory(selectedCategory?.value ?? '')
                }}
                options={categories.map((category) => ({ value: category.id, label: category.name }))}
                textFieldProps={{
                  placeholder: 'Search or select a category',
                  required: true,
                }}
              />
            )}
          </FormField>
          <FormField label="Branches">
            <BranchMultiSelect
              branches={branches}
              selectedBranchIds={selectedBranchIds}
              onChange={setSelectedBranchIds}
              disabled={isLoadingBranches || Boolean(branchLoadError) || branches.length === 0}
              error={branchLoadError || (error === 'Select at least one branch.' ? error : '')}
            />
          </FormField>
          <FormField label="Unit">
            <AppTextField placeholder="Unit" required value={unit} onChange={(event) => setUnit(event.target.value)} slotProps={{ htmlInput: { maxLength: 24 } }} />
          </FormField>
          <FormField label="Low-stock threshold">
            <AppTextField className="stock-threshold-input" placeholder="Low-stock threshold" type="number" slotProps={{ htmlInput: { min: 0, step: 0.001 } }} required value={reorderLevel} onChange={(event) => setReorderLevel(event.target.value)} />
          </FormField>
        </div>
        {categories.length === 0 && (
          <p className="stock-form-error">Create a category before adding stock items.</p>
        )}
        {isLoadingBranches && <p className="stock-form-hint">Loading available branches…</p>}
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><p className="stock-form-error" role="alert">{error}</p></AutoDismissMessage>}
        <div className="stock-modal-actions">
          <button className="sfh-button sfh-button-secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="sfh-button" type="submit" disabled={isSaving || isLoadingBranches || Boolean(branchLoadError) || branches.length === 0 || categories.length === 0 || isLoadingSkuPreview || Boolean(skuPreviewError)}>
            {isSaving ? 'Saving…' : item ? 'Save changes' : 'Create item'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function TransferDialog({
  item,
  onClose,
  onSave,
}: {
  item: StockItem
  onClose: () => void
  onSave: (item: StockItem, input: StockTransferInput) => Promise<void>
}) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [sourceBranchId, setSourceBranchId] = useState(getActiveBranchId() ?? '')
  const [destinationBranchId, setDestinationBranchId] = useState('')
  const [destinationItems, setDestinationItems] = useState<StockItem[]>([])
  const [destinationStockItemId, setDestinationStockItemId] = useState('')
  const [destinationSearch, setDestinationSearch] = useState(item.sku || item.name)
  const [quantity, setQuantity] = useState('')
  const [isLoadingBranches, setIsLoadingBranches] = useState(true)
  const [isLoadingItems, setIsLoadingItems] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getBranches()
      .then((response) => {
        if (!Array.isArray(response.data)) throw new Error('The server did not return a branch list.')
        if (!active) return
        const selectedBranchId = getActiveBranchId()
          || response.data.find((branch) => branch.code === 'MAIN')?.id
          || response.data[0]?.id
          || ''
        setBranches(response.data)
        setSourceBranchId(selectedBranchId)
        const firstDestination = response.data.find((branch) => branch.id !== selectedBranchId)
        if (firstDestination) setDestinationBranchId(firstDestination.id)
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorText(requestError))
      })
      .finally(() => {
        if (active) setIsLoadingBranches(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!destinationBranchId) return

    let active = true
    const timer = window.setTimeout(() => {
      setIsLoadingItems(true)
      getStockTransferDestinationItems(destinationBranchId, destinationSearch.trim())
        .then((response) => {
          if (!Array.isArray(response.data)) throw new Error('The server did not return destination stock items.')
          if (!active) return
          setError('')
          setDestinationItems(response.data)
          const normalizedUnit = item.unit.trim().toLowerCase()
          const compatibleItems = response.data.filter(
            (destinationItem) => destinationItem.unit.trim().toLowerCase() === normalizedUnit,
          )
          const matchingItem = compatibleItems.find(
            (destinationItem) => item.sku && destinationItem.sku?.toLowerCase() === item.sku.toLowerCase(),
          ) ?? compatibleItems.find(
            (destinationItem) => destinationItem.name.trim().toLowerCase() === item.name.trim().toLowerCase(),
          )
          setDestinationStockItemId((current) => (
            compatibleItems.some((destinationItem) => destinationItem.id === current)
              ? current
              : matchingItem?.id ?? ''
          ))
        })
        .catch((requestError: unknown) => {
          if (active) setError(errorText(requestError))
        })
        .finally(() => {
          if (active) setIsLoadingItems(false)
        })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [destinationBranchId, destinationSearch, item])

  const destinationBranches = branches.filter((branch) => branch.id !== sourceBranchId)
  const compatibleItems = destinationItems.filter(
    (destinationItem) => destinationItem.unit.trim().toLowerCase() === item.unit.trim().toLowerCase(),
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      await onSave(item, {
        destinationBranchId,
        destinationStockItemId,
        quantity: Number(quantity),
      })
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  const currentBranchName = branches.find((branch) => branch.id === sourceBranchId)?.name
  const hasAvailableStock = Number(item.quantity) > 0
  return (
    <Modal
      title={`Transfer ${item.name}`}
      description={`From ${currentBranchName || 'the selected branch'} · ${quantityText(item.quantity, item.unit)} available. Transfers update both branches immediately and are recorded in each branch's movement history.`}
      onClose={onClose}
    >
      <form className="stock-form sfh-dialog-form" onSubmit={submit}>
        <FormField label="Destination branch">
          <AppSelect
            displayEmpty
            required
            value={destinationBranchId}
            disabled={isLoadingBranches || destinationBranches.length === 0}
            onChange={(event) => {
              setDestinationBranchId(event.target.value)
              setDestinationStockItemId('')
              setDestinationItems([])
              setIsLoadingItems(false)
              setError('')
            }}
            options={[
              { value: '', label: 'Select a destination branch', disabled: true },
              ...destinationBranches.map((branch) => ({
                value: branch.id,
                label: `${branch.name} (${branch.code})`,
              })),
            ]}
          />
        </FormField>
        <FormField label="Find destination stock item">
          <AppTextField
            placeholder="Search name or SKU"
            value={destinationSearch}
            onChange={(event) => setDestinationSearch(event.target.value)}
            disabled={!destinationBranchId}
          />
        </FormField>
        <FormField label={`Destination item (${item.unit})`}>
          <AppSelect
            displayEmpty
            required
            value={destinationStockItemId}
            disabled={!destinationBranchId || isLoadingItems || compatibleItems.length === 0}
            onChange={(event) => setDestinationStockItemId(event.target.value)}
            options={[
              { value: '', label: isLoadingItems ? 'Loading stock items…' : 'Select a destination item', disabled: true },
              ...compatibleItems.map((destinationItem) => ({
                value: destinationItem.id,
                label: `${destinationItem.name} · ${quantityText(destinationItem.quantity, destinationItem.unit)} on hand`,
              })),
            ]}
          />
        </FormField>
        {destinationBranchId && !isLoadingItems && compatibleItems.length === 0 && (
          <p className="stock-form-hint">
            No matching item with the same unit was found. Create the item in the destination branch or change the search.
          </p>
        )}
        <FormField label={`Quantity to transfer (${item.unit})`}>
          <AppTextField
            placeholder="Quantity"
            type="number"
            slotProps={{ htmlInput: { min: 0.001, max: Number(item.quantity), step: 0.001 } }}
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            disabled={!hasAvailableStock}
          />
        </FormField>
        {isLoadingBranches && <p className="stock-form-hint">Loading branches…</p>}
        {!isLoadingBranches && destinationBranches.length === 0 && (
          <p className="stock-form-hint">Create another branch before transferring stock.</p>
        )}
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><p className="stock-form-error" role="alert">{error}</p></AutoDismissMessage>}
        <div className="stock-modal-actions">
          <button className="sfh-button sfh-button-secondary" type="button" onClick={onClose}>Cancel</button>
          <button
            className="sfh-button"
            type="submit"
            disabled={isSaving || isLoadingBranches || isLoadingItems || !hasAvailableStock || !destinationStockItemId}
          >
            {isSaving ? 'Transferring…' : 'Transfer stock'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function MovementDialog({
  item,
  onClose,
  onSave,
}: {
  item: StockItem
  onClose: () => void
  onSave: (item: StockItem, input: StockMovementInput) => Promise<void>
}) {
  const [type, setType] = useState<StockMovementInput['type']>('in')
  const [quantity, setQuantity] = useState('')
  const [totalCost, setTotalCost] = useState('')
  const [reason, setReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      const input: StockMovementInput = type === 'in'
        ? { type, quantity: Number(quantity), totalCost: Number(totalCost), reason: reason.trim() }
        : { type, quantity: Number(quantity), reason: reason.trim() }
      await onSave(item, input)
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  const currentQuantity = quantityText(item.quantity, item.unit)
  const quantityLabel = type === 'count' ? `Counted quantity (${item.unit})` : `Quantity (${item.unit})`
  return (
    <Modal
      title={`Adjust ${item.name}`}
      description={`Current available stock: ${currentQuantity}`}
      onClose={onClose}
    >
      <form className="stock-form sfh-dialog-form" onSubmit={submit}>
        <FormField label="Movement type">
          <AppSelect
            placeholder="Movement type"
            value={type}
            onChange={(event) => setType(event.target.value as StockMovementInput['type'])}
            options={[
              { value: 'in', label: 'Receive stock' },
              { value: 'out', label: 'Issue stock' },
              { value: 'count', label: 'Set counted balance' },
            ]}
          />
        </FormField>
        <FormField label={quantityLabel}>
          <AppTextField
            placeholder={quantityLabel}
            type="number"
            slotProps={{ htmlInput: { min: type === 'count' ? 0 : 0.001, step: 0.001 } }}
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </FormField>
        {type === 'in' && (
          <FormField label="Total purchase cost (₹)">
            <AppTextField
              placeholder="Total cost of the received quantity"
              type="number"
              slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
              required
              value={totalCost}
              onChange={(event) => setTotalCost(event.target.value)}
            />
          </FormField>
        )}
        <FormField label="Reason / reference">
          <AppTextField
            multiline
            minRows={4}
            maxRows={4}
            required
            value={reason}
            onChange={(event) => setReason(capitalizeFirstLetter(event.target.value))}
            placeholder="e.g. Supplier delivery, kitchen issue, or physical count"
            slotProps={{ htmlInput: { maxLength: 255 } }}
          />
        </FormField>
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><p className="stock-form-error" role="alert">{error}</p></AutoDismissMessage>}
        <div className="stock-modal-actions">
          <button className="sfh-button sfh-button-secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="sfh-button" type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Record movement'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CategoryDialog({
  category,
  defaultDisplayOrder,
  onClose,
  onSave,
}: {
  category?: StockCategory
  defaultDisplayOrder: number
  onClose: () => void
  onSave: (input: StockCategoryInput, category?: StockCategory) => Promise<void>
}) {
  const [name, setName] = useState(capitalizeFirstLetter(category?.name ?? ''))
  const [description, setDescription] = useState(capitalizeFirstLetter(category?.description ?? ''))
  const [imageUrl, setImageUrl] = useState(category?.imageUrl ?? '')
  const [displayOrder, setDisplayOrder] = useState<number | ''>(category?.displayOrder ?? defaultDisplayOrder)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    try {
      await onSave({
        name: name.trim(),
        description: description.trim() || null,
        imageUrl: imageUrl.trim() || null,
        ...(displayOrder === '' ? {} : { displayOrder }),
      }, category)
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      title={category ? 'Edit stock category' : 'Add stock category'}
      description="Categories help organize stock items and are shared across inventory."
      onClose={onClose}
    >
      <form className="stock-form sfh-dialog-form" onSubmit={submit}>
        <FormField label="Category name">
          <input maxLength={80} required value={name} onChange={(event) => setName(capitalizeFirstLetter(event.target.value))} />
        </FormField>
        <FormField label="Description (optional)">
          <textarea maxLength={255} rows={3} value={description} onChange={(event) => setDescription(capitalizeFirstLetter(event.target.value))} />
        </FormField>
        <FormField label="Image URL (optional)">
          <input type="url" maxLength={2048} value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} />
        </FormField>
        {imageUrl.trim() && (
          <img
            className="stock-category-image-preview"
            src={imageUrl}
            alt="Category image preview"
            onError={(event) => { event.currentTarget.src = noCategoryImage }}
          />
        )}
        <FormField label="Display order (optional)">
          <input type="number" min={1} max={100000} step={1} value={displayOrder} onChange={(event) => setDisplayOrder(event.target.value === '' ? '' : Number(event.target.value))} />
        </FormField>
        {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><p className="stock-form-error" role="alert">{error}</p></AutoDismissMessage>}
        <div className="stock-modal-actions">
          <button className="sfh-button sfh-button-secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="sfh-button" type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : category ? 'Save changes' : 'Create category'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="stock-form-field">
      <span>{label}</span>
      {children}
    </label>
  )
}
