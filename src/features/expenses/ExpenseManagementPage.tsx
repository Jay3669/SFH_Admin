import { useMemo, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { AppTimePicker } from '../../components/common/AppTimePicker'
import { AppDateTimePicker } from '../../components/common/AppDateTimePicker'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { getBranches } from '../branches/branchService'
import type { Branch } from '../branches/branchService'
import { getActiveBranchId } from '../../services/storage/branchStorage'
import type { AuthUser } from '../../types/auth.types'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import {
  cancelExpenseRequest,
  createExpense,
  createExpenseCategory,
  createExpenseVendor,
  decideExpense,
  deleteExpenseCategory,
  downloadExpenseAttachment,
  getExpense,
  getExpenseCategories,
  getExpenseDashboard,
  getExpenseReport,
  getExpenses,
  getExpenseSettings,
  getExpenseVendors,
  overrideExpense,
  recordExpensePayment,
  reverseExpensePayment,
  submitExpense,
  updateExpense,
  updateExpenseCategory,
  updateExpenseSettings,
  updateExpenseVendor,
  type Expense,
  type ExpenseApprovalStatus,
  type ExpenseCategory,
  type ExpensePayment,
  type ExpensePaymentMethod,
  type ExpenseReport,
  type ExpenseSettings,
  type ExpenseTenderMethod,
  type ExpenseVendor,
} from './expenseService'
import './expenseManagement.css'

type Tab = 'dashboard' | 'expenses' | 'add' | 'approvals' | 'reports' | 'categories' | 'vendors' | 'settings'
type FormFields = {
  expenseDate: string
  expenseTime: string
  categoryId: string
  expenseName: string
  quantity: string
  unit: string
  unitPrice: string
  amount: string
  paymentMethod: ExpensePaymentMethod
  paidTo: string
  vendorId: string
  invoiceNumber: string
  description: string
}
type SettingsFormFields = {
  perExpenseLimit: string
  dailyLimit: string
  receiptRequiredAbove: string
}

const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'The expense request could not be completed.'
const actorName = (actor?: { firstName: string; lastName: string }) =>
  actor ? `${actor.firstName} ${actor.lastName}`.trim() : '—'
const roleLabel = (role: string) => role === 'admin' ? 'Administrator' : `${role[0]?.toUpperCase() ?? ''}${role.slice(1)}`
const formatReportDateValue = (
  value: unknown,
  formatDateOnly: (date: string | null | undefined) => string,
  formatTimestamp: (timestamp: string | null | undefined) => string,
) => {
  if (typeof value !== 'string' || !value) return '—'
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDateOnly(value) : formatTimestamp(value)
}

const initialForm = (today: string, time: string): FormFields => ({
  expenseDate: today,
  expenseTime: time,
  categoryId: '',
  expenseName: '',
  quantity: '',
  unit: '',
  unitPrice: '',
  amount: '',
  paymentMethod: 'cash',
  paidTo: '',
  vendorId: '',
  invoiceNumber: '',
  description: '',
})

const approvalLabels: Record<ExpenseApprovalStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

const reportTypes = [
  ['daily', 'Daily'],
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['quarterly', 'Quarterly'],
  ['half_yearly', 'Half-yearly'],
  ['yearly', 'Yearly'],
  ['category', 'Category-wise'],
  ['employee', 'Employee-wise'],
  ['vendor', 'Vendor-wise'],
  ['payment_method', 'Payment method'],
  ['pending', 'Pending approval'],
  ['unpaid', 'Unpaid / credit'],
  ['audit', 'Audit history'],
] as const

function excelCell(value: unknown) {
  const text = String(value ?? '')
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
  const numeric = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
  return `<Cell><Data ss:Type="${numeric ? 'Number' : 'String'}">${safe}</Data></Cell>`
}

function saveExcelReport(report: ExpenseReport, from: string, to: string) {
  const columns = ['Date / time', 'Expense number', 'Branch', 'Expense', 'Category', 'Amount', 'Approval', 'Payment', 'Paid to']
  const rows = report.rows.map((record) => {
    const row = record as Record<string, unknown>
    const expense = (row.expense && typeof row.expense === 'object' ? row.expense : {}) as Record<string, unknown>
    const branch = (row.branch && typeof row.branch === 'object' ? row.branch : expense.branch) as Record<string, unknown> | undefined
    const creator = row.actor && typeof row.actor === 'object' ? row.actor as Record<string, unknown> : undefined
    return [
      row.expenseDate ?? row.paidAt ?? row.createdAt ?? '',
      row.expenseNumber ?? expense.expenseNumber ?? '',
      branch?.name ?? '',
      row.expenseName ?? expense.expenseName ?? row.action ?? '',
      row.category ?? expense.category ?? '',
      row.amount ?? '',
      row.approvalStatus ?? expense.approvalStatus ?? creator?.role ?? '',
      row.paymentStatus ?? expense.paymentStatus ?? row.paymentMethod ?? '',
      row.paidTo ?? expense.paidTo ?? '',
    ]
  })
  const xml = `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Expenses"><Table>
<Row>${columns.map(excelCell).join('')}</Row>
${rows.map((row) => `<Row>${row.map(excelCell).join('')}</Row>`).join('\n')}
</Table></Worksheet></Workbook>`
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' }))
  link.href = url
  link.download = `branch-expenses-${from}-${to}.xls`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ExpenseManagementPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const {
    dateTimeInputToTimestamp,
    formatDateOnly,
    formatTimeOnly,
    formatTimestamp,
    getCurrentDateTimeInputValue,
    getCurrentTimeInputValue,
    getTodayDateKey,
  } = useDateTimeFormat()
  const today = getTodayDateKey()
  const queryClient = useQueryClient()
  const isAdmin = user.role === 'admin'
  const canApprove = user.role === 'admin' || user.role === 'manager'
  const canPay = canApprove
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const activeBranchId = getActiveBranchId() ?? ''
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const [approvalFilter, setApprovalFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [reportType, setReportType] = useState<string>('daily')
  const [selectedExpenseId, setSelectedExpenseId] = useState('')
  const [form, setForm] = useState<FormFields>(() => initialForm(today, getCurrentTimeInputValue()))
  const [receipt, setReceipt] = useState<File | null>(null)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionReason, setActionReason] = useState('')
  const [overrideDecision, setOverrideDecision] = useState<'approved' | 'rejected'>('approved')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<ExpenseTenderMethod>('cash')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentDate, setPaymentDate] = useState(getCurrentDateTimeInputValue)
  const [categoryName, setCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<{ id: string; name: string } | null>(null)
  const [vendorName, setVendorName] = useState('')
  const [vendorContact, setVendorContact] = useState('')
  const [settingsFormOverride, setSettingsFormOverride] = useState<{
    branchId: string
    values: SettingsFormFields
  } | null>(null)

  const branchesQuery = useQuery({
    queryKey: ['expense-branches'],
    queryFn: async () => (await getBranches()).data ?? [],
  })
  const branches: Branch[] = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data])
  const branchFilter = activeBranchId
  const formBranchId = activeBranchId
  const settingsBranchId = activeBranchId
  const vendorBranchId = activeBranchId

  const listQuery = useQuery({
    queryKey: ['expense-list', branchFilter, from, to, activeTab, approvalFilter, paymentFilter, search, page],
    queryFn: async () => getExpenses({
      branchId: branchFilter,
      from,
      to,
      approvalStatus: activeTab === 'approvals' ? 'pending_approval' : approvalFilter,
      paymentStatus: paymentFilter,
      search: search.trim() || undefined,
      page,
      limit: 20,
      sort: 'expenseDate',
      order: 'desc',
    }),
    enabled: Boolean(branchFilter),
  })
  const categoriesQuery = useQuery({
    queryKey: ['expense-categories', branchFilter, isAdmin],
    queryFn: async () => (await getExpenseCategories(branchFilter || 'all', isAdmin)).data ?? [],
    enabled: Boolean(branchFilter),
  })
  const formCategoriesQuery = useQuery({
    queryKey: ['expense-categories-form', formBranchId],
    queryFn: async () => (await getExpenseCategories(formBranchId)).data ?? [],
    enabled: Boolean(formBranchId),
  })
  const vendorsQuery = useQuery({
    queryKey: ['expense-vendors', branchFilter, isAdmin],
    queryFn: async () => (await getExpenseVendors(branchFilter || 'all', isAdmin)).data ?? [],
    enabled: Boolean(branchFilter),
  })
  const formVendorsQuery = useQuery({
    queryKey: ['expense-vendors-form', formBranchId],
    queryFn: async () => (await getExpenseVendors(formBranchId)).data ?? [],
    enabled: Boolean(formBranchId),
  })
  const dashboardQuery = useQuery({
    queryKey: ['expense-dashboard', branchFilter, from, to],
    queryFn: async () => (await getExpenseDashboard({ branchId: branchFilter, from, to })).data ?? null,
    enabled: Boolean(branchFilter),
  })
  const reportQuery = useQuery({
    queryKey: ['expense-report', branchFilter, from, to, reportType],
    queryFn: async () => (await getExpenseReport({
      branchId: branchFilter,
      from,
      to,
      type: reportType,
    })).data ?? null,
    enabled: Boolean(branchFilter) && activeTab === 'reports',
  })
  const detailQuery = useQuery({
    queryKey: ['expense-detail', selectedExpenseId, branchFilter],
    queryFn: async () => {
      if (!selectedExpenseId) return null
      return (await getExpense(selectedExpenseId, branchFilter)).data ?? null
    },
    enabled: Boolean(selectedExpenseId && branchFilter),
  })
  const settingsQuery = useQuery({
    queryKey: ['expense-settings', settingsBranchId],
    queryFn: async () => (await getExpenseSettings(settingsBranchId)).data ?? null,
    enabled: isAdmin && Boolean(settingsBranchId) && activeTab === 'settings',
  })

  const loadedSettings = settingsQuery.data as ExpenseSettings | null
  const settingsForm = settingsFormOverride && settingsFormOverride.branchId === settingsBranchId
    ? settingsFormOverride.values
    : {
      perExpenseLimit: String(loadedSettings?.perExpenseLimit ?? 0),
      dailyLimit: String(loadedSettings?.dailyLimit ?? 0),
      receiptRequiredAbove: loadedSettings?.receiptRequiredAbove == null
        ? ''
        : String(loadedSettings.receiptRequiredAbove),
    }

  function updateSettingsForm(field: keyof SettingsFormFields, value: string) {
    setSettingsFormOverride((current) => ({
      branchId: settingsBranchId,
      values: {
        ...(current && current.branchId === settingsBranchId ? current.values : settingsForm),
        [field]: value,
      },
    }))
  }

  const allCategories: ExpenseCategory[] = categoriesQuery.data ?? []
  const formCategories = useMemo(() => (formCategoriesQuery.data ?? []).filter((category) =>
    category.isActive && (category.branchId === null || category.branchId === formBranchId)), [
    formBranchId,
    formCategoriesQuery.data,
  ])
  const formVendors: ExpenseVendor[] = formVendorsQuery.data ?? []
  const expenses = listQuery.data?.data ?? []
  const pagination = listQuery.data?.pagination
  const dashboard = dashboardQuery.data
  const report = reportQuery.data
  const selectedExpense = detailQuery.data
  const activeBranchName = branches.find((branch) => branch.id === branchFilter)?.name ?? ''

  async function refreshExpenseQueries(expenseId?: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expense-list'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-report'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-categories-form'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-vendors'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-vendors-form'] }),
      queryClient.invalidateQueries({ queryKey: ['expense-settings'] }),
      ...(expenseId ? [queryClient.invalidateQueries({ queryKey: ['expense-detail', expenseId] })] : []),
    ])
  }

  async function perform(action: () => Promise<unknown>, successMessage: string, expenseId?: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(successMessage)
      await refreshExpenseQueries(expenseId)
      return true
    } catch (actionError) {
      setError(errorText(actionError))
      return false
    } finally {
      setBusy(false)
    }
  }

  function editDraft(expense: Expense) {
    setEditingExpense(expense)
    setForm({
      expenseDate: expense.expenseDate,
      expenseTime: expense.expenseTime || '',
      categoryId: expense.categoryId || '',
      expenseName: expense.expenseName || expense.description,
      quantity: expense.quantity === null ? '' : String(expense.quantity),
      unit: expense.unit || '',
      unitPrice: expense.unitPrice === null ? '' : String(expense.unitPrice),
      amount: String(expense.amount),
      paymentMethod: expense.paymentMethod,
      paidTo: expense.paidTo || '',
      vendorId: expense.vendorId || '',
      invoiceNumber: expense.invoiceNumber || '',
      description: expense.description || '',
    })
    setReceipt(null)
    setSelectedExpenseId('')
    setActiveTab('add')
  }

  function updateForm(field: keyof FormFields, value: string) {
    setForm((current) => {
      const next = { ...current, [field]: value }
      if (field === 'quantity' || field === 'unitPrice') {
        const quantityValue = field === 'quantity' ? value : current.quantity
        const unitPriceValue = field === 'unitPrice' ? value : current.unitPrice
        const quantity = Number(quantityValue)
        const unitPrice = Number(unitPriceValue)
        if (quantityValue !== '' && unitPriceValue !== '' && quantity > 0 && unitPrice >= 0) {
          next.amount = (quantity * unitPrice).toFixed(2)
        }
      }
      if (field === 'vendorId') {
        const vendor = formVendors.find((entry) => entry.id === value)
        if (vendor) next.paidTo = vendor.name
      }
      return next
    })
  }

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const intent = submitter?.value === 'draft' ? 'draft' : 'submit'
    if (!formBranchId) {
      setError('Choose a branch before recording an expense.')
      return
    }
    const payload = new FormData()
    payload.append('branchId', formBranchId)
    Object.entries(form).forEach(([key, value]) => payload.append(key, value))
    payload.append('intent', intent)
    if (receipt) payload.append('receipt', receipt)
    const success = await perform(async () => {
      if (editingExpense) {
        await updateExpense(editingExpense.id, payload)
        if (intent === 'submit') await submitExpense(editingExpense.id, formBranchId)
      } else {
        await createExpense(payload, crypto.randomUUID())
      }
    }, intent === 'draft' ? 'Expense draft saved.' : 'Expense submitted for Manager approval.')
    if (success) {
      setForm(initialForm(getTodayDateKey(), getCurrentTimeInputValue()))
      setReceipt(null)
      setEditingExpense(null)
      setActiveTab('expenses')
      setPage(1)
    }
  }

  async function actOnExpense(action: () => Promise<unknown>, message: string) {
    if (!selectedExpense) return
    const success = await perform(action, message, selectedExpense.id)
    if (success) {
      setActionReason('')
      setSelectedExpenseId(selectedExpense.id)
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedExpense) return
    const success = await perform(() => recordExpensePayment(
      selectedExpense.id,
      selectedExpense.branchId,
      {
        amount: Number(paymentAmount),
        paymentMethod,
        paidAt: dateTimeInputToTimestamp(paymentDate),
        referenceNumber: paymentReference || undefined,
      },
      crypto.randomUUID(),
    ), 'Expense payment recorded.', selectedExpense.id)
    if (success) {
      setPaymentAmount('')
      setPaymentReference('')
    }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const success = await perform(() => createExpenseCategory({
      name: categoryName.trim(),
      branchId: activeBranchId || null,
    }), 'Expense category created.')
    if (success) setCategoryName('')
  }

  async function saveVendor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!vendorBranchId) {
      setError('Choose a branch for this vendor.')
      return
    }
    const success = await perform(() => createExpenseVendor({
      name: vendorName.trim(),
      contact: vendorContact.trim() || undefined,
      branchId: vendorBranchId,
    }), 'Expense vendor created.')
    if (success) {
      setVendorName('')
      setVendorContact('')
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const success = await perform(() => updateExpenseSettings(settingsBranchId, {
      perExpenseLimit: Number(settingsForm.perExpenseLimit || 0),
      dailyLimit: Number(settingsForm.dailyLimit || 0),
      receiptRequiredAbove: settingsForm.receiptRequiredAbove === ''
        ? null
        : Number(settingsForm.receiptRequiredAbove),
    }), 'Branch expense settings saved.')
    if (success) {
      setSettingsFormOverride(null)
      await settingsQuery.refetch()
    }
  }

  async function downloadReceipt(file: NonNullable<Expense['attachments']>[number]) {
    if (!selectedExpense) return
    try {
      const blob = await downloadExpenseAttachment(file.downloadUrl, selectedExpense.branchId)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (downloadError) {
      setError(errorText(downloadError))
    }
  }

  const navTabs: Array<{ id: Tab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'expenses', label: 'All expenses' },
    { id: 'add', label: editingExpense ? 'Edit draft' : 'Add expense' },
    ...(canApprove ? [{ id: 'approvals' as const, label: 'Pending approvals' }] : []),
    { id: 'reports', label: 'Reports' },
    ...(isAdmin ? [{ id: 'categories' as const, label: 'Categories' }] : []),
    ...(canApprove ? [{ id: 'vendors' as const, label: 'Vendors' }] : []),
    ...(isAdmin ? [{ id: 'settings' as const, label: 'Expense settings' }] : []),
  ]

  const expenseError = branchesQuery.error || listQuery.error || dashboardQuery.error || categoriesQuery.error || vendorsQuery.error
    || (activeTab === 'reports' ? reportQuery.error : null)
    || (selectedExpenseId ? detailQuery.error : null)
  const displayedError = error || (expenseError ? errorText(expenseError) : '')

  return (
    <AdminLayout user={user} roleLabel={roleLabel(user.role)} sectionTitle="Daily Expenses" onLogout={onLogout}>
      <main className="expense-page operations-page">
        <header className="operations-heading expense-heading">
          <div>
            <p className="eyebrow">BRANCH FINANCE</p>
            <h1>Daily Expenses</h1>
            <p>Record branch expenses, route them to a Manager for approval, and track payments and reports.</p>
          </div>
          <span className="expense-branch-control">Active branch: {activeBranchName || 'Loading…'}</span>
        </header>

        {displayedError && (
          <AutoDismissMessage message={displayedError} onDismiss={() => setError('')}>
            <div className="operations-alert operations-alert-error" role="alert">{displayedError}</div>
          </AutoDismissMessage>
        )}
        {notice && (
          <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}>
            <div className="operations-alert operations-alert-success" role="status">{notice}</div>
          </AutoDismissMessage>
        )}

        <nav className="expense-tabs" aria-label="Expense management sections">
          {navTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={activeTab === tab.id ? 'active' : ''}
              onClick={() => {
                if (tab.id !== 'add' && editingExpense) setEditingExpense(null)
                setActiveTab(tab.id)
              }}
            >
              {tab.label}
              {tab.id === 'approvals' && dashboard?.summary.pendingApprovalEntries
                ? <span className="expense-tab-count">{dashboard.summary.pendingApprovalEntries}</span>
                : null}
            </button>
          ))}
        </nav>

        {branchesQuery.isLoading && <ApiLoadingIndicator label="Loading branch access…" />}
        {!branchesQuery.isLoading && !branchFilter && (
          <section className="operations-panel"><p>This account does not have an assigned branch.</p></section>
        )}

        {activeTab === 'dashboard' && dashboard && (
          <>
            <section className="expense-filter-row operations-panel">
              <AppDatePicker label="From" value={from} onChange={setFrom} />
              <AppDatePicker label="To" value={to} onChange={setTo} />
              <span className="expense-muted">{activeBranchName}</span>
              {dashboardQuery.isFetching && <ApiLoadingIndicator label="Refreshing…" compact />}
            </section>
            <section className="operations-metrics operations-metrics-wide expense-metrics">
              {[
                ['Approved expenses', money(dashboard.summary.totalApprovedExpenses)],
                ['Paid amount', money(dashboard.summary.paidAmount)],
                ['Outstanding', money(dashboard.summary.unpaidAmount)],
                ['Pending approval', money(dashboard.summary.pendingApprovalAmount)],
                ['Expense entries', dashboard.summary.expenseEntries],
                ['Pending entries', dashboard.summary.pendingApprovalEntries],
              ].map(([label, value]) => (
                <article className="operations-metric" key={label}>
                  <span>{label}</span><strong>{value}</strong>
                </article>
              ))}
            </section>
            <section className="expense-chart-grid">
              <article className="operations-panel">
                <div className="expense-section-heading"><h2>Category-wise expenses</h2><span>Approved only</span></div>
                {dashboard.categoryBreakdown.length ? dashboard.categoryBreakdown.map((item, index) => {
                  const max = Math.max(...dashboard.categoryBreakdown.map((row) => row.amount), 1)
                  return (
                    <div className="expense-bar-row" key={`${item.name}:${item.amount}:${index}`}>
                      <span>{item.name}</span>
                      <div><i style={{ width: `${Math.max(3, (item.amount / max) * 100)}%` }} /></div>
                      <strong>{money(item.amount)}</strong>
                    </div>
                  )
                }) : <p className="expense-empty">No approved expenses in this period.</p>}
              </article>
              <article className="operations-panel">
                <div className="expense-section-heading"><h2>Daily trend</h2><span>{formatDateOnly(from)} – {formatDateOnly(to)}</span></div>
                {dashboard.dailyTrend.length ? dashboard.dailyTrend.map((item, index) => {
                  const max = Math.max(...dashboard.dailyTrend.map((row) => row.amount), 1)
                  return (
                    <div className="expense-bar-row" key={`${item.date}:${item.amount}:${index}`}>
                      <span>{formatDateOnly(item.date)}</span>
                      <div><i style={{ width: `${Math.max(3, (item.amount / max) * 100)}%` }} /></div>
                      <strong>{money(item.amount)}</strong>
                    </div>
                  )
                }) : <p className="expense-empty">No approved expenses in this period.</p>}
              </article>
            </section>
          </>
        )}

        {(activeTab === 'expenses' || activeTab === 'approvals') && (
          <section className="operations-panel expense-list-panel">
            <form className="expense-filter-row" onSubmit={(event) => { event.preventDefault(); setPage(1); void listQuery.refetch() }}>
              <AppDatePicker label="From" value={from} onChange={setFrom} />
              <AppDatePicker label="To" value={to} onChange={setTo} />
              <label>Status
                <select value={activeTab === 'approvals' ? 'pending_approval' : approvalFilter} onChange={(event) => setApprovalFilter(event.target.value)} disabled={activeTab === 'approvals'}>
                  <option value="all">All statuses</option>
                  {Object.entries(approvalLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>Payment
                <select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
                  <option value="all">All</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="partially_paid">Partially paid</option>
                  <option value="paid">Paid</option>
                  <option value="reversed">Reversed</option>
                </select>
              </label>
              <label className="expense-search-field">Search
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Expense, vendor, invoice…" />
              </label>
              <button className="button button-primary expense-filter-submit" type="submit">Apply filters</button>
            </form>
            {listQuery.isFetching && <ApiLoadingIndicator label="Loading expenses…" compact />}
            <div className="expense-table-wrap">
              <table className="expense-table">
                <thead><tr>
                  <th>Expense</th><th>Date</th><th>Category</th><th>Amount</th><th>Approval</th><th>Payment</th><th />
                </tr></thead>
                <tbody>
                  {(activeTab === 'approvals' ? expenses.filter((item) => item.approvalStatus === 'pending_approval') : expenses).map((expense) => (
                    <tr key={expense.id}>
                      <td><strong>{expense.expenseName || expense.description}</strong><small>{expense.expenseNumber}</small></td>
                      <td>{formatDateOnly(expense.expenseDate)}{expense.expenseTime ? <small>{formatTimeOnly(expense.expenseTime)}</small> : null}</td>
                      <td>{expense.expenseCategory?.name ?? expense.category}</td>
                      <td><strong>{money(expense.amount)}</strong><small>Due {money(expense.outstandingAmount)}</small></td>
                      <td><span className={`expense-status expense-status-${expense.approvalStatus}`}>{approvalLabels[expense.approvalStatus]}</span></td>
                      <td><span className={`expense-status expense-payment-${expense.paymentStatus}`}>{expense.paymentStatus.replace('_', ' ')}</span></td>
                      <td><button className="expense-link-button" type="button" onClick={() => setSelectedExpenseId(expense.id)}>View details</button></td>
                    </tr>
                  ))}
                  {!expenses.length && !listQuery.isFetching && <tr><td colSpan={7} className="expense-empty">No expenses match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
            {pagination && pagination.totalPages > 1 && (
              <div className="expense-pagination">
                <span>{pagination.total} records · page {pagination.page} of {pagination.totalPages}</span>
                <div>
                  <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
                  <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'add' && (
          <section className="operations-panel expense-form-panel">
            <div className="expense-section-heading">
              <div><p className="eyebrow">{editingExpense ? 'EDIT DRAFT' : 'NEW ENTRY'}</p><h2>{editingExpense ? 'Edit expense draft' : 'Add daily expense'}</h2></div>
              <span>Expenses must be approved before they affect finalized reports.</span>
            </div>
            <form className="expense-form-grid" onSubmit={(event) => void saveExpense(event)}>
              <span className="expense-field-wide">Branch: {activeBranchName || 'No active branch selected'}</span>
              <AppDatePicker label="Expense date *" value={form.expenseDate} onChange={(value) => updateForm('expenseDate', value)} required />
              <AppTimePicker label="Expense time" value={form.expenseTime} onChange={(value) => updateForm('expenseTime', value)} />
              <label>Category *
                <select value={form.categoryId} onChange={(event) => updateForm('categoryId', event.target.value)} required>
                  <option value="">Select category</option>
                  {formCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="expense-field-wide">Expense name *
                <input value={form.expenseName} onChange={(event) => updateForm('expenseName', event.target.value)} maxLength={160} required />
              </label>
              <label>Quantity
                <input type="number" min="0.001" step="0.001" value={form.quantity} onChange={(event) => updateForm('quantity', event.target.value)} />
              </label>
              <label>Unit
                <input value={form.unit} onChange={(event) => updateForm('unit', event.target.value)} maxLength={24} placeholder="kg, litre, item…" />
              </label>
              <label>Unit price (₹)
                <input type="number" min="0" step="0.01" value={form.unitPrice} onChange={(event) => updateForm('unitPrice', event.target.value)} />
              </label>
              <label>Total amount (₹) *
                <input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => updateForm('amount', event.target.value)} required />
              </label>
              <label>Payment method *
                <select value={form.paymentMethod} onChange={(event) => updateForm('paymentMethod', event.target.value as ExpensePaymentMethod)} required>
                  <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
                  <option value="bank_transfer">Bank transfer</option><option value="credit">Credit / pay later</option>
                </select>
              </label>
              <label>Vendor
                <select value={form.vendorId} onChange={(event) => updateForm('vendorId', event.target.value)}>
                  <option value="">Select vendor (optional)</option>
                  {formVendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                </select>
              </label>
              <label>Paid to / vendor name
                <input value={form.paidTo} onChange={(event) => updateForm('paidTo', event.target.value)} maxLength={160} />
              </label>
              <label>Invoice number
                <input value={form.invoiceNumber} onChange={(event) => updateForm('invoiceNumber', event.target.value)} maxLength={80} />
              </label>
              <label className="expense-field-wide">Receipt / bill
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setReceipt(event.target.files?.[0] ?? null)} />
                <small>Optional unless required by the branch expense settings. Maximum 8 MB.</small>
              </label>
              <label className="expense-field-wide">Description / notes
                <textarea rows={3} value={form.description} onChange={(event) => updateForm('description', event.target.value)} maxLength={1000} />
              </label>
              {form.quantity && form.unitPrice && (
                <p className="expense-form-hint expense-field-wide">
                  Quantity × unit price = {money(Number(form.quantity) * Number(form.unitPrice))}.
                  The entered amount must match this calculation.
                </p>
              )}
              <div className="expense-form-actions expense-field-wide">
                <button className="button button-secondary" type="submit" value="draft" disabled={busy}>Save draft</button>
                <button className="button button-primary" type="submit" value="submit" disabled={busy}>
                  {busy ? 'Saving…' : 'Submit for approval'}
                </button>
                {editingExpense && <button className="button button-secondary" type="button" onClick={() => { setEditingExpense(null); setForm(initialForm(getTodayDateKey(), getCurrentTimeInputValue())); setActiveTab('expenses') }}>Cancel edit</button>}
              </div>
            </form>
          </section>
        )}

        {activeTab === 'reports' && (
          <section className="operations-panel expense-report-panel">
            <div className="expense-filter-row">
              <label>Report
                <select value={reportType} onChange={(event) => setReportType(event.target.value)}>
                  {reportTypes.filter(([value]) => isAdmin || !['branch_comparison', 'consolidated'].includes(value)).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <AppDatePicker label="From" value={from} onChange={setFrom} />
              <AppDatePicker label="To" value={to} onChange={setTo} />
              <div className="expense-report-actions">
                <button className="button button-secondary" type="button" disabled={!report} onClick={() => report && saveExcelReport(report, from, to)}>Export Excel</button>
                <button className="button button-secondary" type="button" onClick={() => window.print()}>Print / Save PDF</button>
              </div>
            </div>
            {reportQuery.isFetching && <ApiLoadingIndicator label="Generating expense report…" compact />}
            {report && (
              <>
                <div className="expense-report-summary">
                  <span>{report.summary.entries ?? report.summary.paymentCount ?? 0} records</span>
                  <strong>Approved expenses: {money(report.summary.approvedAmount ?? report.summary.paidAmount ?? 0)}</strong>
                  <span>Outstanding: {money(report.summary.outstandingAmount ?? 0)}</span>
                  <span>Pending approval: {money(report.summary.pendingApprovalAmount ?? 0)}</span>
                </div>
                {report.groups.length > 0 && <div className="expense-report-groups">
                  {report.groups.map((group, index) => (
                    <article key={`${group.label}:${group.amount}:${index}`}><span>{group.label}</span><strong>{money(group.amount)}</strong>{group.count !== undefined && <small>{group.count} entries</small>}</article>
                  ))}
                </div>}
                <div className="expense-table-wrap">
                  <table className="expense-table">
                    <thead><tr><th>Date</th><th>Expense</th><th>Branch</th><th>Category / action</th><th>Amount</th><th>Status</th></tr></thead>
                    <tbody>
                      {report.rows.slice(0, 500).map((record, index) => {
                        const row = record as Record<string, unknown>
                        const expense = (row.expense && typeof row.expense === 'object' ? row.expense : {}) as Record<string, unknown>
                        const branch = (row.branch && typeof row.branch === 'object' ? row.branch : expense.branch) as Record<string, unknown> | undefined
                        return (
                          <tr key={row.id == null ? `report-row:${index}` : `report-id:${String(row.id)}`}>
                            <td>{formatReportDateValue(row.expenseDate ?? row.paidAt ?? row.createdAt, formatDateOnly, formatTimestamp)}</td>
                            <td>{String(row.expenseName ?? expense.expenseName ?? expense.expenseNumber ?? row.action ?? '—')}</td>
                            <td>{String(branch?.name ?? '—')}</td>
                            <td>{String(row.category ?? expense.category ?? row.action ?? '—')}</td>
                            <td>{money(row.amount as number | string | undefined)}</td>
                            <td>{String(row.approvalStatus ?? expense.approvalStatus ?? row.status ?? '—')}</td>
                          </tr>
                        )
                      })}
                      {!report.rows.length && <tr><td colSpan={6} className="expense-empty">No report rows for this period.</td></tr>}
                    </tbody>
                  </table>
                  {report.rows.length > 500 && <p className="expense-muted">Showing the first 500 rows on screen. Excel export contains all report rows.</p>}
                </div>
              </>
            )}
          </section>
        )}

        {activeTab === 'categories' && isAdmin && (
          <section className="expense-admin-grid">
            <form className="operations-panel expense-admin-form" onSubmit={(event) => void saveCategory(event)}>
              <h2>Create custom category</h2>
              <label>Category name <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required maxLength={80} /></label>
              <span>Branch: {activeBranchName || 'No active branch selected'}</span>
              <button className="button button-primary" disabled={busy}>Create category</button>
            </form>
            <section className="operations-panel expense-admin-list">
              <h2>Expense categories</h2>
              {allCategories.map((category) => (
                <div className="expense-admin-row" key={category.id}>
                  {editingCategory?.id === category.id ? (
                    <input value={editingCategory.name} onChange={(event) => setEditingCategory({ ...editingCategory, name: event.target.value })} />
                  ) : <span>{category.name}{category.isDefault && <small>Default</small>}</span>}
                  {!category.isDefault && (
                    <div className="expense-row-actions">
                      {editingCategory?.id === category.id ? (
                        <button type="button" onClick={() => void perform(
                          () => updateExpenseCategory(category.id, { name: editingCategory.name }),
                          'Expense category updated.',
                        ).then((success) => success && setEditingCategory(null))}>Save</button>
                      ) : <button type="button" onClick={() => setEditingCategory({ id: category.id, name: category.name })}>Edit</button>}
                      <button type="button" onClick={() => void perform(
                        () => updateExpenseCategory(category.id, { isActive: !category.isActive }),
                        category.isActive ? 'Category deactivated.' : 'Category activated.',
                      )}>{category.isActive ? 'Deactivate' : 'Activate'}</button>
                      <button type="button" className="danger" onClick={() => {
                        if (window.confirm(`Delete unused category "${category.name}"?`)) {
                          void perform(() => deleteExpenseCategory(category.id), 'Expense category deleted.')
                        }
                      }}>Delete</button>
                    </div>
                  )}
                  {category.isDefault && <span className={`expense-status ${category.isActive ? 'expense-status-approved' : 'expense-status-cancelled'}`}>{category.isActive ? 'Active' : 'Inactive'}</span>}
                </div>
              ))}
            </section>
          </section>
        )}

        {activeTab === 'vendors' && canApprove && (
          <section className="expense-admin-grid">
            <form className="operations-panel expense-admin-form" onSubmit={(event) => void saveVendor(event)}>
              <h2>Add branch vendor</h2>
              <span>Branch: {activeBranchName || 'No active branch selected'}</span>
              <label>Vendor name <input value={vendorName} onChange={(event) => setVendorName(event.target.value)} maxLength={160} required /></label>
              <label>Contact <input value={vendorContact} onChange={(event) => setVendorContact(event.target.value)} maxLength={80} /></label>
              <button className="button button-primary" disabled={busy}>Save vendor</button>
            </form>
            <section className="operations-panel expense-admin-list">
              <h2>Branch vendors</h2>
              {(vendorsQuery.data ?? []).map((vendor) => (
                <div className="expense-admin-row" key={vendor.id}>
                  <span>{vendor.name}<small>{vendor.contact || vendor.branchId}</small></span>
                  <div className="expense-row-actions">
                    <span className={`expense-status ${vendor.isActive ? 'expense-status-approved' : 'expense-status-cancelled'}`}>{vendor.isActive ? 'Active' : 'Inactive'}</span>
                    <button type="button" onClick={() => void perform(
                      () => updateExpenseVendor(vendor.id, { isActive: !vendor.isActive }),
                      vendor.isActive ? 'Vendor deactivated.' : 'Vendor activated.',
                    )}>{vendor.isActive ? 'Deactivate' : 'Activate'}</button>
                  </div>
                </div>
              ))}
            </section>
          </section>
        )}

        {activeTab === 'settings' && isAdmin && (
          <section className="operations-panel expense-settings-panel">
            <div className="expense-section-heading"><div><p className="eyebrow">BRANCH CONTROLS</p><h2>Expense limits and receipts</h2></div></div>
            <form className="expense-form-grid" onSubmit={(event) => void saveSettings(event)}>
              <span className="expense-field-wide">Branch: {activeBranchName || 'No active branch selected'}</span>
              <label>Per-expense limit (₹)
                <input type="number" min="0" step="0.01" value={settingsForm.perExpenseLimit} onChange={(event) => updateSettingsForm('perExpenseLimit', event.target.value)} />
              </label>
              <label>Daily branch limit (₹)
                <input type="number" min="0" step="0.01" value={settingsForm.dailyLimit} onChange={(event) => updateSettingsForm('dailyLimit', event.target.value)} />
              </label>
              <label>Require receipt at / above (₹)
                <input type="number" min="0" step="0.01" value={settingsForm.receiptRequiredAbove} onChange={(event) => updateSettingsForm('receiptRequiredAbove', event.target.value)} placeholder="Disabled" />
              </label>
              <p className="expense-form-hint expense-field-wide">
                Enter 0 for no spending cap. Expenses still require Manager approval; recurring costs are recorded as separate manual expenses.
              </p>
              <div className="expense-form-actions expense-field-wide"><button className="button button-primary" disabled={busy || settingsQuery.isFetching}>Save branch settings</button></div>
            </form>
          </section>
        )}
      </main>

      <Dialog open={Boolean(selectedExpenseId)} onClose={() => setSelectedExpenseId('')} maxWidth="md" fullWidth>
        <DialogTitle>Expense details</DialogTitle>
        <DialogContent dividers>
          {detailQuery.isFetching && <ApiLoadingIndicator label="Loading expense details…" compact />}
          {selectedExpense && (
            <div className="expense-detail">
              <div className="expense-detail-header">
                <div><p className="eyebrow">{selectedExpense.expenseNumber}</p><h2>{selectedExpense.expenseName}</h2><span>{selectedExpense.branch?.name ?? selectedExpense.branchId} · {formatDateOnly(selectedExpense.expenseDate)}</span></div>
                <strong>{money(selectedExpense.amount)}</strong>
              </div>
              <div className="expense-detail-grid">
                <p><span>Category</span><strong>{selectedExpense.expenseCategory?.name ?? selectedExpense.category}</strong></p>
                <p><span>Approval</span><strong>{approvalLabels[selectedExpense.approvalStatus]}</strong></p>
                <p><span>Payment status</span><strong>{selectedExpense.paymentStatus.replace('_', ' ')}</strong></p>
                <p><span>Paid / outstanding</span><strong>{money(selectedExpense.paidAmount)} / {money(selectedExpense.outstandingAmount)}</strong></p>
                <p><span>Created by</span><strong>{actorName(selectedExpense.creator)}</strong></p>
                <p><span>Paid to</span><strong>{selectedExpense.paidTo || selectedExpense.vendor?.name || '—'}</strong></p>
                <p><span>Payment method</span><strong>{selectedExpense.paymentMethod.replace('_', ' ')}</strong></p>
                <p><span>Invoice</span><strong>{selectedExpense.invoiceNumber || '—'}</strong></p>
              </div>
              {selectedExpense.description && <p className="expense-detail-notes">{selectedExpense.description}</p>}
              {selectedExpense.rejectionReason && <p className="expense-rejection-reason"><strong>Rejection reason:</strong> {selectedExpense.rejectionReason}</p>}

              {selectedExpense.approvalStatus === 'draft' && (
                <div className="expense-action-panel">
                  <button className="button button-secondary" type="button" onClick={() => editDraft(selectedExpense)}>Edit draft</button>
                  <button className="button button-primary" type="button" disabled={busy} onClick={() => void actOnExpense(
                    () => submitExpense(selectedExpense.id, selectedExpense.branchId),
                    'Expense submitted for approval.',
                  )}>Submit for approval</button>
                </div>
              )}

              {selectedExpense.approvalStatus === 'pending_approval' && user.role === 'manager' && selectedExpense.createdBy !== user.id && (
                <div className="expense-action-panel">
                  <button className="button button-primary" type="button" disabled={busy} onClick={() => void actOnExpense(
                    () => decideExpense(selectedExpense.id, selectedExpense.branchId, 'approve'),
                    'Expense approved.',
                  )}>Approve</button>
                  <label>Rejection reason <input value={actionReason} onChange={(event) => setActionReason(event.target.value)} maxLength={1000} /></label>
                  <button className="button button-danger" type="button" disabled={busy || !actionReason.trim()} onClick={() => void actOnExpense(
                    () => decideExpense(selectedExpense.id, selectedExpense.branchId, 'reject', actionReason.trim()),
                    'Expense rejected.',
                  )}>Reject</button>
                </div>
              )}

              {selectedExpense.approvalStatus !== 'draft' && selectedExpense.approvalStatus !== 'cancelled' && isAdmin && (
                <div className="expense-action-panel expense-override-panel">
                  <label>Admin override
                    <select value={overrideDecision} onChange={(event) => setOverrideDecision(event.target.value as 'approved' | 'rejected')}>
                      <option value="approved">Approve</option><option value="rejected">Reject</option>
                    </select>
                  </label>
                  <label>Mandatory override reason
                    <input value={actionReason} onChange={(event) => setActionReason(event.target.value)} maxLength={1000} />
                  </label>
                  <button className="button button-secondary" type="button" disabled={busy || !actionReason.trim()} onClick={() => void actOnExpense(
                    () => overrideExpense(selectedExpense.id, overrideDecision, actionReason.trim()),
                    'Admin override recorded in the approval history.',
                  )}>Record override</button>
                </div>
              )}

              {canPay && selectedExpense.approvalStatus === 'approved' && selectedExpense.outstandingAmount > 0 && (
                <form className="expense-payment-form" onSubmit={(event) => void recordPayment(event)}>
                  <h3>Record payment</h3>
                  <label>Amount (₹)<input type="number" min="0.01" max={selectedExpense.outstandingAmount} step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required /></label>
                  <label>Method
                    <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as ExpenseTenderMethod)}>
                      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option>
                    </select>
                  </label>
                  <AppDateTimePicker label="Payment date" value={paymentDate} onChange={setPaymentDate} required />
                  <label>Reference <input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} maxLength={100} /></label>
                  <button className="button button-primary" disabled={busy}>Record payment</button>
                </form>
              )}

              {canApprove && selectedExpense.approvalStatus !== 'cancelled' && (
                <div className="expense-action-panel">
                  <label>Cancellation reason <input value={actionReason} onChange={(event) => setActionReason(event.target.value)} maxLength={1000} /></label>
                  <button className="button button-danger" type="button" disabled={busy || !actionReason.trim()} onClick={() => {
                    if (window.confirm('Cancel this expense? Completed payments will be marked reversed.')) {
                      void actOnExpense(
                        () => cancelExpenseRequest(selectedExpense.id, selectedExpense.branchId, actionReason.trim()),
                        'Expense cancelled and payments reversed.',
                      )
                    }
                  }}>Cancel expense</button>
                </div>
              )}

              <section className="expense-detail-section">
                <h3>Receipts</h3>
                {(selectedExpense.attachments ?? []).map((file) => (
                  <button className="expense-link-button" type="button" key={file.id} onClick={() => void downloadReceipt(file)}>
                    {file.fileName} · {(file.fileSize / 1024).toFixed(0)} KB · Download
                  </button>
                ))}
                {!selectedExpense.attachments?.length && <p className="expense-muted">No receipt attached.</p>}
              </section>
              <section className="expense-detail-section">
                <h3>Payment history</h3>
                {(selectedExpense.payments ?? []).map((payment: ExpensePayment) => (
                  <div className="expense-history-row" key={payment.id}>
                    <span>{money(payment.amount)} · {payment.paymentMethod.toUpperCase()} · {formatTimestamp(payment.paidAt)}</span>
                    <strong>{payment.status}</strong>
                    {canPay && payment.status === 'completed' && (
                      <button type="button" className="expense-link-button danger" onClick={() => {
                        const reason = window.prompt('Reason for reversing this payment:')
                        if (reason?.trim()) void actOnExpense(
                          () => reverseExpensePayment(selectedExpense.id, payment.id, selectedExpense.branchId, reason.trim()),
                          'Payment reversed.',
                        )
                      }}>Reverse</button>
                    )}
                  </div>
                ))}
                {!selectedExpense.payments?.length && <p className="expense-muted">No payments recorded.</p>}
              </section>
              <section className="expense-detail-section">
                <h3>Approval and audit history</h3>
                {(selectedExpense.approvalHistory ?? []).map((entry) => (
                  <div className="expense-history-row" key={entry.id}>
                    <span>{entry.action.replaceAll('_', ' ')} · {entry.actor ? actorName(entry.actor) : 'User'} · {formatTimestamp(entry.createdAt)}</span>
                    {entry.reason && <small>{entry.reason}</small>}
                  </div>
                ))}
                {(selectedExpense.auditLogs ?? []).slice(0, 10).map((entry, index) => (
                  <div className="expense-history-row" key={entry.id == null ? `audit-row:${index}` : `audit-id:${String(entry.id)}`}>
                    <span>{String(entry.action ?? 'change')} · {formatTimestamp(String(entry.createdAt))}</span>
                  </div>
                ))}
              </section>
            </div>
          )}
        </DialogContent>
        <DialogActions><button className="button button-secondary" type="button" onClick={() => setSelectedExpenseId('')}>Close</button></DialogActions>
      </Dialog>
    </AdminLayout>
  )
}
