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
  createdAt: string
  updatedAt: string
}

export type BranchInput = Pick<Branch, 'name' | 'code' | 'address' | 'phone' | 'email'>

type BackendBranch = {
  id: string | number
  name: string
  code: string
  address: string | null
  phone: string | null
  email: string | null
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
