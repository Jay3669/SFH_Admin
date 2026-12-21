import { unsupportedApiRequest } from '../../services/api/apiClient'

export type ExpenseApprovalStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'cancelled'
export type ExpensePaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'reversed'
export type ExpensePaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit'
export type ExpenseTenderMethod = Exclude<ExpensePaymentMethod, 'credit'>

export type ExpenseCategory = {
  id: string
  branchId: string | null
  name: string
  isDefault: boolean
  isActive: boolean
}

export type ExpenseVendor = {
  id: string
  branchId: string
  name: string
  contact: string | null
  isActive: boolean
}

export type ExpenseActor = {
  id: string
  firstName: string
  lastName: string
  role: string
}

export type ExpenseAttachment = {
  id: string
  fileName: string
  mimeType: string
  fileSize: number
  downloadUrl: string
  createdAt: string
}

export type ExpensePayment = {
  id: string
  amount: number | string
  paymentMethod: ExpenseTenderMethod
  referenceNumber: string | null
  paidAt: string
  status: 'completed' | 'reversed'
  reversalReason: string | null
  recorder?: ExpenseActor
}

export type ExpenseApproval = {
  id: string
  action: string
  reason: string | null
  createdAt: string
  actor?: ExpenseActor
}

export type Expense = {
  id: string
  expenseNumber: string
  branchId: string
  branch?: { id: string; name: string; code: string }
  expenseDate: string
  expenseTime: string | null
  expenseName: string
  category: string
  categoryId: string | null
  expenseCategory?: ExpenseCategory | null
  quantity: number | string | null
  unit: string | null
  unitPrice: number | string | null
  amount: number | string
  paymentMethod: ExpensePaymentMethod
  paymentStatus: ExpensePaymentStatus
  approvalStatus: ExpenseApprovalStatus
  paidTo: string | null
  vendorId: string | null
  vendor?: ExpenseVendor | null
  invoiceNumber: string | null
  description: string
  createdBy: string
  creator?: ExpenseActor
  approvedBy: string | null
  approver?: ExpenseActor | null
  submittedAt: string | null
  approvedAt: string | null
  rejectionReason: string | null
  paidAmount: number
  outstandingAmount: number
  payments?: ExpensePayment[]
  approvalHistory?: ExpenseApproval[]
  attachments?: ExpenseAttachment[]
  auditLogs?: Array<{ id: string; action: string; createdAt: string; changes: Record<string, unknown> }>
  createdAt: string
}

export type ExpenseSettings = {
  branchId: string
  perExpenseLimit: number | string
  dailyLimit: number | string
  receiptRequiredAbove: number | string | null
  branch?: { id: string; name: string; code: string }
}

export type ExpenseDashboard = {
  summary: {
    totalApprovedExpenses: number
    paidAmount: number
    unpaidAmount: number
    pendingApprovalAmount: number
    expenseEntries: number
    pendingApprovalEntries: number
  }
  categoryBreakdown: Array<{ name: string; amount: number }>
  dailyTrend: Array<{ date: string; amount: number }>
  branchComparison: Array<{ name: string; amount: number }>
  paymentMethodBreakdown: Array<{ paymentMethod: string; amount: number }>
}

export type ExpenseReport = {
  type: string
  summary: Record<string, number>
  rows: Array<Record<string, unknown>>
  groups: Array<{ label: string; count?: number; amount: number }>
}

type ApiResponse<T> = { data?: T; pagination?: { page: number; limit: number; total: number; totalPages: number } }
export type ExpenseListResponse = ApiResponse<Expense[]>

export type ExpenseQuery = {
  branchId?: string
  from?: string
  to?: string
  approvalStatus?: string
  paymentStatus?: string
  paymentMethod?: string
  categoryId?: string
  vendorId?: string
  employeeId?: string
  search?: string
  page?: number
  limit?: number
  sort?: string
  order?: string
}

function unavailable<T>(message: string): Promise<T> {
  return unsupportedApiRequest(message)
}

export function getExpenses(_query: ExpenseQuery): Promise<ExpenseListResponse> {
  void _query
  return unavailable('The backend expense list response is not compatible with the frontend expense workflow.')
}

export function getExpense(_id: string, _branchId: string): Promise<ApiResponse<Expense>> {
  void _id
  void _branchId
  return unavailable('The backend does not expose expense detail lookup.')
}

export function createExpense(_form: FormData, _idempotencyKey: string): Promise<ApiResponse<Expense>> {
  void _form
  void _idempotencyKey
  return unavailable('The backend expense create endpoint does not support the frontend multipart expense payload.')
}

export function updateExpense(_id: string, _form: FormData): Promise<ApiResponse<Expense>> {
  void _id
  void _form
  return unavailable('Expense updates are not implemented by the backend.')
}

export function submitExpense(_id: string, _branchId: string): Promise<ApiResponse<Expense>> {
  void _id
  void _branchId
  return unavailable('Expense submission and approval are not implemented by the backend.')
}

export function decideExpense(_id: string, _branchId: string, _decision: 'approve' | 'reject', _reason = ''): Promise<ApiResponse<Expense>> {
  void _id
  void _branchId
  void _decision
  void _reason
  return unavailable('Expense approval decisions are not implemented by the backend.')
}

export function overrideExpense(_id: string, _decision: 'approved' | 'rejected', _reason: string): Promise<ApiResponse<Expense>> {
  void _id
  void _decision
  void _reason
  return unavailable('Expense overrides are not implemented by the backend.')
}

export function cancelExpenseRequest(_id: string, _branchId: string, _reason: string): Promise<ApiResponse<Expense>> {
  void _id
  void _branchId
  void _reason
  return unavailable('Expense cancellation is not implemented by the backend.')
}

export function recordExpensePayment(
  _id: string,
  _branchId: string,
  _value: { amount: number; paymentMethod: ExpenseTenderMethod; paidAt: string; referenceNumber?: string },
  _idempotencyKey: string,
): Promise<ApiResponse<Expense>> {
  void _id
  void _branchId
  void _value
  void _idempotencyKey
  return unavailable('Expense payments are not implemented by the backend.')
}

export function reverseExpensePayment(_id: string, _paymentId: string, _branchId: string, _reason: string): Promise<ApiResponse<Expense>> {
  void _id
  void _paymentId
  void _branchId
  void _reason
  return unavailable('Expense payment reversals are not implemented by the backend.')
}

export function getExpenseCategories(_branchId: string, _includeInactive = false): Promise<ApiResponse<ExpenseCategory[]>> {
  void _branchId
  void _includeInactive
  return unavailable('Expense categories are not implemented by the backend.')
}

export function createExpenseCategory(_value: { name: string; branchId: string | null }): Promise<ApiResponse<ExpenseCategory>> {
  void _value
  return unavailable('Expense categories are not implemented by the backend.')
}

export function updateExpenseCategory(_id: string, _value: { name?: string; isActive?: boolean }): Promise<ApiResponse<ExpenseCategory>> {
  void _id
  void _value
  return unavailable('Expense categories are not implemented by the backend.')
}

export function deleteExpenseCategory(_id: string): Promise<ApiResponse<{ id: string; deleted: boolean }>> {
  void _id
  return unavailable('Expense categories are not implemented by the backend.')
}

export function getExpenseVendors(_branchId: string, _includeInactive = false): Promise<ApiResponse<ExpenseVendor[]>> {
  void _branchId
  void _includeInactive
  return unavailable('Expense vendors are not implemented by the backend.')
}

export function createExpenseVendor(_value: { name: string; contact?: string; branchId: string }): Promise<ApiResponse<ExpenseVendor>> {
  void _value
  return unavailable('Expense vendors are not implemented by the backend.')
}

export function updateExpenseVendor(_id: string, _value: { name?: string; contact?: string; isActive?: boolean }): Promise<ApiResponse<ExpenseVendor>> {
  void _id
  void _value
  return unavailable('Expense vendors are not implemented by the backend.')
}

export function getExpenseDashboard(_query: Pick<ExpenseQuery, 'branchId' | 'from' | 'to'>): Promise<ApiResponse<ExpenseDashboard>> {
  void _query
  return unavailable('Expense dashboard statistics are not implemented by the backend.')
}

export function getExpenseReport(_query: ExpenseQuery & { type: string }): Promise<ApiResponse<ExpenseReport>> {
  void _query
  return unavailable('Expense reports are not implemented by the backend.')
}

export function getExpenseSettings(_branchId: string): Promise<ApiResponse<ExpenseSettings>> {
  void _branchId
  return unavailable('Expense settings are not implemented by the backend.')
}

export function updateExpenseSettings(
  _branchId: string,
  _value: { perExpenseLimit: number; dailyLimit: number; receiptRequiredAbove: number | null },
): Promise<ApiResponse<ExpenseSettings>> {
  void _branchId
  void _value
  return unavailable('Expense settings are not implemented by the backend.')
}

export function getExpenseAudit(_id: string, _branchId: string): Promise<ApiResponse<Array<Record<string, unknown>>>> {
  void _id
  void _branchId
  return unavailable('Expense audit history is not implemented by the backend.')
}

export function downloadExpenseAttachment(_url: string, _branchId: string): Promise<Blob> {
  void _url
  void _branchId
  return unavailable('Expense attachment downloads are not implemented by the backend.')
}
