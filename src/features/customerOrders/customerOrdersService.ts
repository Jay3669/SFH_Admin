import {
  authenticatedApiBlobRequest,
  authenticatedApiRequest,
} from '../../services/api/apiClient'
import { apiEndpoints } from '../../services/api/apiEndpoints'

export type CustomerOrder = {
  id: string | number
  branch_id: string | number
  branch_name: string
  order_number: string
  status: string
  fulfillment_type: 'pickup' | 'delivery'
  payment_status: string
  payment_method: string
  customer_user_id: string | number
  first_name: string
  last_name: string | null
  phone_number: string | null
  subtotal: string | number
  discount_amount: string | number
  tax_amount: string | number
  delivery_charge: string | number
  total_amount: string | number
  amount_due: string | number
  delivery_address_snapshot: Record<string, unknown>
  created_at: string
  payment_proof_id: string | number | null
  transaction_reference: string | null
  proof_status: string | null
  audit_history: Array<{
    action: string
    changes: Record<string, unknown>
    created_at: string
    actor_name: string | null
  }>
  items: Array<{
    name: string
    quantity: string | number
    unitPrice: string | number
    lineTotal: string | number
  }>
}

type ApiResponse<T> = {
  success: boolean
  message: string
  data: T
}

export async function getCustomerOrders() {
  const response = await authenticatedApiRequest<ApiResponse<{ orders: CustomerOrder[] }>>(
    apiEndpoints.customerOrders,
    { suppressNotification: true },
  )
  return response.data.orders
}

export async function getCustomerPaymentProof(id: string | number) {
  return authenticatedApiBlobRequest(`${apiEndpoints.customerOrders}/${encodeURIComponent(String(id))}/payment-proof`)
}

export async function updateCustomerOrder(
  id: string | number,
  update: { status?: string; paymentStatus?: string; verificationNote?: string | null },
) {
  return authenticatedApiRequest<ApiResponse<{ order: { id: string; orderStatus: string; paymentStatus: string } }>>(
    `${apiEndpoints.customerOrders}/${encodeURIComponent(String(id))}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    },
  )
}
