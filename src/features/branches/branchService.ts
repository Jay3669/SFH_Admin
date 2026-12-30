import { apiEndpoints } from '../../services/api/apiEndpoints'
import { authenticatedApiRequest, unsupportedApiOperation } from '../../services/api/apiClient'
import { isValidEmail, isValidPhoneNumber } from '../../utils/validators'
export { getActiveBranchId, setActiveBranchId } from '../../services/storage/branchStorage'

export type Branch = {
  id: string
  name: string
  code: string
  address: string | null
  phone: string | null
  email: string | null
  latitude: number | null
  longitude: number | null
  deliveryEnabled: boolean
  deliveryRadiusKm: number
  deliveryPolygon: Array<{ latitude: number; longitude: number }> | null
  operatingHours: Record<string, { closed?: boolean; open?: string; close?: string } | null>
  temporarilyUnavailable: boolean
  temporaryUnavailableReason: string | null
  deliveryCharge: number
  freeDeliveryMinimum: number
  estimatedDeliveryMin: number
  estimatedDeliveryMax: number
  createdAt: string
  updatedAt: string
}

export type BranchInput = Pick<Branch,
  'name' | 'code' | 'address' | 'phone' | 'email' | 'latitude' | 'longitude' |
  'deliveryEnabled' | 'deliveryRadiusKm' | 'deliveryPolygon' | 'operatingHours' |
  'temporarilyUnavailable' | 'temporaryUnavailableReason' | 'deliveryCharge' |
  'freeDeliveryMinimum' | 'estimatedDeliveryMin' | 'estimatedDeliveryMax'
>

type BackendBranch = {
  id: string | number
  name: string
  code: string
  address: string | null
  phone: string | null
  email: string | null
  latitude: string | number | null
  longitude: string | number | null
  delivery_enabled: boolean
  delivery_radius_km: string | number
  delivery_polygon: Array<{ latitude: number; longitude: number }> | null
  operating_hours: Record<string, { closed?: boolean; open?: string; close?: string } | null>
  temporarily_unavailable: boolean
  temporary_unavailable_reason: string | null
  delivery_charge: string | number
  free_delivery_minimum: string | number
  estimated_delivery_min: number
  estimated_delivery_max: number
  created_at: string
  updated_at: string
}
type BackendResponse<T> = { success: boolean; message: string; data: T }

function mapBranch(branch: BackendBranch): Branch {
  return {
    id: String(branch.id),
    name: branch.name,
    code: branch.code,
    address: branch.address ?? null,
    phone: branch.phone ?? null,
    email: branch.email ?? null,
    latitude: branch.latitude == null ? null : Number(branch.latitude),
    longitude: branch.longitude == null ? null : Number(branch.longitude),
    deliveryEnabled: branch.delivery_enabled === true,
    deliveryRadiusKm: Number(branch.delivery_radius_km || 0),
    deliveryPolygon: branch.delivery_polygon ?? null,
    operatingHours: branch.operating_hours ?? {},
    temporarilyUnavailable: branch.temporarily_unavailable === true,
    temporaryUnavailableReason: branch.temporary_unavailable_reason ?? null,
    deliveryCharge: Number(branch.delivery_charge || 0),
    freeDeliveryMinimum: Number(branch.free_delivery_minimum || 0),
    estimatedDeliveryMin: Number(branch.estimated_delivery_min || 30),
    estimatedDeliveryMax: Number(branch.estimated_delivery_max || 45),
    createdAt: branch.created_at,
    updatedAt: branch.updated_at,
  }
}

function validateBranchContacts(input: BranchInput): BranchInput {
  const email = input.email?.trim() ?? ''
  if (email && !isValidEmail(email)) throw new Error('Enter a valid email address.')
  if (input.phone && !isValidPhoneNumber(input.phone)) {
    throw new Error('Enter a phone number with 7–15 digits.')
  }
  return {
    ...input,
    email: email ? email.toLowerCase() : null,
  }
}

export async function getBranches() {
  const response = await authenticatedApiRequest<BackendResponse<BackendBranch[]>>(apiEndpoints.branches)
  const branches = response.data.map(mapBranch)
  const branchIds = new Set(branches.map((branch) => branch.id))
  if (branchIds.size !== branches.length) {
    throw new Error('The server returned branches with duplicate IDs.')
  }
  return { ...response, data: branches }
}

export async function getNextBranchCode() {
  const response = await authenticatedApiRequest<BackendResponse<{ code: string }>>(
    `${apiEndpoints.branches}/next-code`,
  )
  return response.data.code
}

export async function createBranch(input: BranchInput) {
  const validatedInput = validateBranchContacts(input)
  const response = await authenticatedApiRequest<BackendResponse<BackendBranch>>(apiEndpoints.branches, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: validatedInput.name,
      code: validatedInput.code,
      address: validatedInput.address,
      phone: validatedInput.phone,
      email: validatedInput.email,
      latitude: validatedInput.latitude,
      longitude: validatedInput.longitude,
      deliveryEnabled: validatedInput.deliveryEnabled,
      deliveryRadiusKm: validatedInput.deliveryRadiusKm,
      deliveryPolygon: validatedInput.deliveryPolygon,
      operatingHours: validatedInput.operatingHours,
      temporarilyUnavailable: validatedInput.temporarilyUnavailable,
      temporaryUnavailableReason: validatedInput.temporaryUnavailableReason,
      deliveryCharge: validatedInput.deliveryCharge,
      freeDeliveryMinimum: validatedInput.freeDeliveryMinimum,
      estimatedDeliveryMin: validatedInput.estimatedDeliveryMin,
      estimatedDeliveryMax: validatedInput.estimatedDeliveryMax,
    }),
  })
  return { ...response, data: mapBranch(response.data) }
}

export async function updateBranch(id: string, input: BranchInput) {
  const validatedInput = validateBranchContacts(input)
  const response = await authenticatedApiRequest<BackendResponse<BackendBranch>>(
    `${apiEndpoints.branches}/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: validatedInput.name,
        address: validatedInput.address,
        phone: validatedInput.phone,
        email: validatedInput.email,
      }),
    },
  )
  return { ...response, data: mapBranch(response.data) }
}

export function deleteBranch(_id: string) {
  void _id
  return unsupportedApiOperation('Branch deletion is not implemented by the backend.')
}
