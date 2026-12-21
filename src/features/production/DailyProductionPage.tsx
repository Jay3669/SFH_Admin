import { useEffect, useMemo, useState } from 'react'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { AdminLayout } from '../../layouts/AdminLayout'
import type { AuthUser } from '../../types/auth.types'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import {
  closeDailyProduction,
  getAllMenuItems,
  getProductionAvailability,
  getRecipes,
  saveDailyMenu,
} from './productionService'
import type { MenuItem, ProductionAvailability } from './production.types'
import './productionOperations.css'

const asNumber = (value: number | string | null | undefined) => Number(value ?? 0)
const quantity = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(asNumber(value))
const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(asNumber(value))
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The daily production request could not be completed.'

export function DailyProductionPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const { getTodayDateKey } = useDateTimeFormat()
  const [businessDate, setBusinessDate] = useState(getTodayDateKey())
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [availability, setAvailability] = useState<ProductionAvailability | null>(null)
  const [selectedMenuItemIds, setSelectedMenuItemIds] = useState<string[]>([])
  const [unsoldQuantities, setUnsoldQuantities] = useState<Record<string, string>>({})
  const [loadedRequestKey, setLoadedRequestKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [closingSummary, setClosingSummary] = useState<{
    soldPlates: number
    unsoldPlates: number
    producedPlates: number
    productionCost: number
    wastageCost: number
  } | null>(null)
  const canManage = user.role === 'admin' || user.role === 'manager'
  const requestKey = `${businessDate}:${refreshKey}`
  const loading = loadedRequestKey !== requestKey

  const eligibleMenuItems = useMemo(() => {
    const recipeMenuIds = new Set(
      menuItems
        .filter((item) => item.isActive && item.fulfillmentType === 'prepared')
        .map((item) => item.id),
    )
    return menuItems.filter((item) => recipeMenuIds.has(item.id))
  }, [menuItems])

  useEffect(() => {
    let active = true
    Promise.all([
      getAllMenuItems(),
      getRecipes('active'),
      getProductionAvailability(businessDate),
    ])
      .then(([menus, recipesResponse, availabilityResponse]) => {
        if (!active) return
        const recipeMenuIds = new Set(
          (recipesResponse.data ?? [])
            .filter((recipe) => !recipe.isArchived && recipe.current)
            .map((recipe) => recipe.menuItem.id),
        )
        const eligible = menus.filter((item) =>
          item.isActive && item.fulfillmentType === 'prepared' && recipeMenuIds.has(item.id),
        )
        setMenuItems(eligible)
        const loadedAvailability = availabilityResponse.data ?? null
        setAvailability(loadedAvailability)
        const activeIds = loadedAvailability?.activeMenuItemIds ?? []
        setSelectedMenuItemIds(activeIds)
        setUnsoldQuantities(Object.fromEntries(
          (loadedAvailability?.items ?? []).map((item) => [
            item.menuItemId,
            String(item.unsoldPlates ?? 0),
          ]),
        ))
        setClosingSummary(loadedAvailability?.isClosed
          ? {
            soldPlates: asNumber(loadedAvailability.summary.soldPlates),
            unsoldPlates: asNumber(loadedAvailability.summary.unsoldPlates),
            producedPlates: asNumber(loadedAvailability.summary.producedPlates),
            productionCost: asNumber(loadedAvailability.summary.productionCost),
            wastageCost: asNumber(loadedAvailability.summary.wastageCost),
          }
          : null)
        setError('')
      })
      .catch((requestError: unknown) => {
        if (active) {
          setAvailability(null)
          setMenuItems([])
          setSelectedMenuItemIds([])
          setUnsoldQuantities({})
          setClosingSummary(null)
          setError(errorText(requestError))
        }
      })
      .finally(() => {
        if (active) setLoadedRequestKey(requestKey)
      })
    return () => { active = false }
  }, [businessDate, refreshKey, requestKey])

  function toggleMenuItem(menuItemId: string) {
    setSelectedMenuItemIds((current) => current.includes(menuItemId)
      ? current.filter((id) => id !== menuItemId)
      : [...current, menuItemId])
  }

  async function activateMenu() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await saveDailyMenu(businessDate, selectedMenuItemIds)
      setNotice('Today’s menu is active in POS.')
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function closeProductionDay() {
    if (!availability || availability.items.length === 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await closeDailyProduction(
        businessDate,
        availability.items.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: Number(unsoldQuantities[item.menuItemId] ?? 0),
        })),
      )
      if (!response.data) throw new Error('The server returned no production closing summary.')
      setClosingSummary(response.data.summary)
      setNotice('Daily production generated from POS sales and unsold plates; ingredient stock and costs are recorded.')
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(errorText(requestError))
    } finally {
      setSaving(false)
    }
  }

  const activeItems = availability?.items ?? []
  const unsoldPlates = activeItems.reduce(
    (sum, item) => sum + Number(unsoldQuantities[item.menuItemId] ?? 0),
    0,
  )

  return (
    <AdminLayout
      user={user}
      roleLabel={user.role === 'admin' ? 'Administrator' : user.role[0].toUpperCase() + user.role.slice(1)}
      sectionTitle="Daily Production"
      onLogout={onLogout}
    >
      <main className="operations-page operations-daily-page operations-daily-v2">
        <header className="operations-heading">
          <div>
            <p className="eyebrow">KITCHEN OPERATIONS</p>
            <h1>Daily Production</h1>
            <p>Activate today’s menu, bill active items in POS, then reconcile unsold plates to generate production and cost.</p>
          </div>
        </header>

        {error && <div className="operations-alert operations-alert-error" role="alert">{error}</div>}
        {notice && <div className="operations-alert operations-alert-success" role="status">{notice}</div>}

        <section className="operations-panel operations-toolbar operations-daily-toolbar" aria-label="Production date and status">
          <AppDatePicker label="Production date" value={businessDate} onChange={(value) => {
            setBusinessDate(value)
            setError('')
            setNotice('')
            setClosingSummary(null)
          }} />
          <div
            className={`operations-day-state${availability?.isClosed ? ' is-closed' : ''}`}
            aria-label={`Production day status: ${availability?.isClosed ? 'closed' : 'open'}`}
          >
            {availability?.isClosed ? 'Day closed' : 'Day open'}
          </div>
        </section>

        <section className="operations-daily-overview" aria-label="Daily production summary" aria-busy={loading}>
          <div className="operations-daily-overview-heading">
            <div>
              <span className="operations-daily-section-label">Production overview</span>
              <p>Today’s totals update as sales are recorded and the day is reconciled.</p>
            </div>
            <span className={`operations-daily-live-state${loading ? ' is-loading' : ''}`}>
              <span aria-hidden="true" />
              {loading ? 'Updating totals' : 'Daily summary'}
            </span>
          </div>
          <div className="operations-metrics operations-daily-metrics">
            <Metric label="Sold from POS" value={loading ? '—' : quantity(availability?.summary.soldPlates ?? 0)} />
            <Metric label="Unsold plates" value={loading ? '—' : quantity(closingSummary?.unsoldPlates ?? unsoldPlates)} />
            <Metric label="Total produced" value={loading ? '—' : quantity(closingSummary?.producedPlates ?? availability?.summary.producedPlates ?? 0)} />
            <Metric label="Production cost" value={loading ? '—' : money(closingSummary?.productionCost ?? availability?.summary.productionCost ?? 0)} />
            <Metric label="Wastage cost" value={loading ? '—' : money(closingSummary?.wastageCost ?? availability?.summary.wastageCost ?? 0)} />
          </div>
        </section>

        <div className="operations-daily-workflow">
          <section className="operations-panel operations-daily-step" aria-busy={loading}>
            <div className="operations-panel-heading">
              <div className="operations-daily-step-title">
                <span className="operations-daily-step-number" aria-hidden="true">01</span>
                <div>
                  <h2>Activate today’s menu</h2>
                  <p>Choose prepared items with active recipes to make them available in POS.</p>
                </div>
              </div>
              {!loading && (
                <span className="operations-daily-count">{eligibleMenuItems.length} available</span>
              )}
            </div>
            {loading
              ? <ApiLoadingIndicator label="Loading menu and recipes…" compact />
              : eligibleMenuItems.length === 0
                ? <div className="operations-daily-empty">
                  <strong>No prepared recipes available</strong>
                  <p>Create an active recipe for a prepared menu item before activating it here.</p>
                </div>
                : <div className="operations-daily-menu-options">
                  {eligibleMenuItems.map((item) => {
                    const selected = selectedMenuItemIds.includes(item.id)
                    return (
                      <label className={`operations-daily-menu-option${selected ? ' is-selected' : ''}`} key={item.id}>
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!canManage || saving || availability?.isClosed}
                          onChange={() => toggleMenuItem(item.id)}
                        />
                        <span className="operations-daily-menu-copy">
                          <strong>{item.name}</strong>
                          <small>{item.category ?? 'Menu item'}</small>
                        </span>
                        <strong className="operations-daily-menu-price">{money(item.price)}</strong>
                      </label>
                    )
                  })}
                </div>}
            <div className="operations-daily-step-footer">
              <span aria-live="polite">
                {selectedMenuItemIds.length} {selectedMenuItemIds.length === 1 ? 'item' : 'items'} selected
              </span>
              <button
                className="sfh-button"
                type="button"
                onClick={() => void activateMenu()}
                disabled={!canManage || saving || loading || availability?.isClosed || selectedMenuItemIds.length === 0}
              >
                {saving ? 'Saving…' : 'Activate menu for POS'}
              </button>
            </div>
          </section>

          <section className="operations-panel operations-daily-step operations-daily-sales" aria-busy={loading}>
            <div className="operations-panel-heading">
              <div className="operations-daily-step-title">
                <span className="operations-daily-step-number" aria-hidden="true">02</span>
                <div>
                  <h2>Review sales and unsold plates</h2>
                  <p>Enter remaining plates at close. POS sales plus unsold plates determine production.</p>
                </div>
              </div>
              {!loading && (
                <span className="operations-daily-count">{activeItems.length} menu {activeItems.length === 1 ? 'item' : 'items'}</span>
              )}
            </div>
            {loading
              ? <ApiLoadingIndicator label="Loading daily sales…" compact />
              : activeItems.length === 0
                ? <div className="operations-daily-empty">
                  <strong>Nothing to reconcile yet</strong>
                  <p>Activate a menu above to enable POS billing and end-of-day production.</p>
                </div>
                : <div className="operations-table-wrap operations-daily-table-wrap">
                  <table
                    className="sfh-table operations-daily-sales-table"
                    aria-label="Daily production sales and unsold plate quantities"
                  >
                    <thead>
                      <tr>
                        <th scope="col">Menu item</th>
                        <th scope="col">Sold in POS</th>
                        <th scope="col">Unsold at close</th>
                        <th scope="col">Total produced</th>
                      </tr>
                    </thead>
                    <tbody>{activeItems.map((item) => {
                      const unsold = Number(unsoldQuantities[item.menuItemId] ?? 0)
                      return <tr key={item.menuItemId}>
                        <td data-label="Menu item"><strong>{item.name}</strong></td>
                        <td data-label="Sold in POS">{quantity(item.soldPlates)}</td>
                        <td data-label="Unsold at close">
                          {availability?.isClosed
                            ? quantity(item.unsoldPlates)
                            : <input
                              type="number"
                              min="0"
                              step="1"
                              value={unsoldQuantities[item.menuItemId] ?? '0'}
                              disabled={!canManage || saving}
                              aria-label={`Unsold plates for ${item.name}`}
                              onChange={(event) => setUnsoldQuantities((current) => ({
                                ...current,
                                [item.menuItemId]: event.target.value,
                              }))}
                            />}
                        </td>
                        <td data-label="Total produced">
                          <strong>{quantity(asNumber(item.soldPlates) + (availability?.isClosed ? asNumber(item.unsoldPlates) : unsold))}</strong>
                        </td>
                      </tr>
                    })}</tbody>
                  </table>
                </div>}
            {!availability?.isClosed && activeItems.length > 0 && (
              <div className="operations-daily-close-action">
                <div>
                  <strong>Ready to close the day?</strong>
                  <span>{quantity(unsoldPlates)} unsold {unsoldPlates === 1 ? 'plate' : 'plates'} entered</span>
                </div>
                <button
                  className="sfh-button"
                  type="button"
                  onClick={() => void closeProductionDay()}
                  disabled={!canManage || saving || loading}
                >
                  {saving ? 'Generating production…' : 'Close day and generate production'}
                </button>
              </div>
            )}
            {closingSummary && <p className="operations-closing-note">
              Recipe quantities were scaled by produced plates ÷ expected recipe yield. Ingredient cost: {money(closingSummary.productionCost)}; wastage cost: {money(closingSummary.wastageCost)}.
            </p>}
          </section>
        </div>
      </main>
    </AdminLayout>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <article className="operations-metric"><span>{label}</span><strong>{value}</strong></article>
}
