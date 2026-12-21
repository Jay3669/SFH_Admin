import { apiEndpoints } from '../../services/api/apiEndpoints'
import { authenticatedApiRequest, unsupportedApiRequest } from '../../services/api/apiClient'
import { getActiveBranchId } from '../branches/branchService'

export type StaffRole = 'manager' | 'cashier' | 'employee'
export type StaffMemberRole = StaffRole | 'admin'
export type StaffEmploymentStatus = 'active' | 'on_leave' | 'inactive'

export type StaffProfile = {
  id?: string
  address?: string | null
  department?: string | null
  designation?: string | null
  joiningDate?: string | null
  salary?: number | string | null
  employmentStatus?: StaffEmploymentStatus
  profileImage?: string | null
  employeeId?: string | null
  emergencyContact?: Record<string, string>
  gender?: string | null
  dateOfBirth?: string | null
  alternatePhone?: string | null
  employmentType?: string | null
}

export type StaffMember = {
  id: string
  firstName: string
  lastName: string
  email?: string | null
  phoneNumber?: string | null
  role: StaffMemberRole
  branchId?: string | null
  branchName?: string | null
  roles?: StaffRoleAssignment[]
  roleAssignments?: StaffRoleAssignment[]
  status: 'active' | 'inactive' | 'blocked'
  isActive: boolean
  createdAt: string
  updatedAt: string
  profile?: StaffProfile | null
}

export type StaffInput = {
  firstName: string
  lastName: string
  email?: string
  phoneNumber?: string
  employeeId?: string
  role: StaffRole
  address?: string
  department?: string
  designation?: string
  joiningDate?: string
  salary?: number
  employmentStatus?: StaffEmploymentStatus
  emergencyContact?: Record<string, string>
  gender?: string
  dateOfBirth?: string
  alternatePhone?: string
  employmentType?: string
  roles?: Array<{ roleId: StaffRole }>
}

export type StaffUpdateInput = {
  firstName?: string
  lastName?: string
  role?: StaffRole
  address?: string
  department?: string
  designation?: string
  joiningDate?: string
  salary?: number
  employmentStatus?: StaffEmploymentStatus
  profileImage?: string
  emergencyContact?: Record<string, string>
  gender?: string
  dateOfBirth?: string
  alternatePhone?: string
  employmentType?: string
}

export type StaffRoleAssignment = {
  id: string
  staffId: string
  roleId: string
  effectiveFrom: string
  effectiveTo?: string | null
  status: 'active' | 'inactive'
  role?: { id: string; name: string }
}

export type StaffJobRole = {
  id: string
  name: string
  assignedStaffCount?: number
}

export type StaffAttendanceStatus = 'present' | 'absent' | 'half_day' | 'leave'

export type StaffAttendanceEntry = {
  staffId: string
  firstName: string
  lastName: string
  role: StaffMemberRole
  employeeId: string | null
  attendanceStatus: StaffAttendanceStatus | null
  recordedBy: string | null
  updatedAt: string | null
}

export type StaffAttendanceReport = {
  staff: Array<Pick<StaffAttendanceEntry, 'staffId' | 'firstName' | 'lastName' | 'role' | 'employeeId'>>
  records: Array<{
    staffId: string
    attendanceDate: string
    status: StaffAttendanceStatus
  }>
}

export type StaffOnboardingDraftData = {
  form: {
    firstName: string
    lastName: string
    gender: string
    dob: string
    email: string
    phone: string
    alternatePhone: string
    employeeId: string
    joiningDate: string
    employmentType: string
    status: StaffEmploymentStatus
    door: string
    street: string
    city: string
    district: string
    state: string
    country: string
    pin: string
  }
  selected: Record<string, number | ''>
  step: number
  highestStep: number
  branchId: string
}

export type StaffOnboardingDraft = {
  id: string
  draft: StaffOnboardingDraftData
  createdAt: string
  updatedAt: string
}

type ApiResponse<T> = { success?: boolean; message?: string; data?: T }
type BackendUser = {
  id: string | number
  first_name: string
  last_name: string | null
  email: string | null
  phone_number: string | null
  role: string
  status: 'active' | 'inactive' | string
  employee_id?: string | null
  employee_profile?: StaffProfile | null
  branch_id?: string | number | null
  branch_name?: string | null
  roles?: StaffRoleAssignment[]
  created_at: string
  updated_at: string
}
type BackendAttendance = {
  id: string | number
  user_id: string | number
  attendance_date: string
  status: StaffAttendanceStatus
  updated_at: string
}

function mapStaff(user: BackendUser): StaffMember {
  return {
    id: String(user.id),
    firstName: user.first_name,
    lastName: user.last_name ?? '',
    email: user.email,
    phoneNumber: user.phone_number,
    role: mapStaffRole(user.role),
    branchId: user.branch_id == null ? null : String(user.branch_id),
    branchName: user.branch_name ?? null,
    roles: user.roles ?? [],
    status: user.status === 'active' ? 'active' : 'inactive',
    isActive: user.status === 'active',
    createdAt: user.created_at,
    updatedAt: user.updated_at,
    profile: user.employee_profile
      ? { ...user.employee_profile, employeeId: user.employee_id ?? user.employee_profile.employeeId ?? null }
      : user.employee_id ? { employeeId: user.employee_id } : null,
  }
}

function mapStaffRole(value: string): StaffMemberRole {
  switch (value.toLowerCase()) {
    case 'admin': return 'admin'
    case 'manager': return 'manager'
    case 'cashier': return 'cashier'
    case 'employee': return 'employee'
    default: throw new Error(`The backend returned unsupported staff role "${value}".`)
  }
}

function mapAttendance(record: BackendAttendance, staff?: StaffMember): StaffAttendanceEntry {
  return {
    staffId: String(record.user_id),
    firstName: staff?.firstName ?? '',
    lastName: staff?.lastName ?? '',
    role: staff?.role ?? 'employee',
    employeeId: staff?.profile?.employeeId ?? null,
    attendanceStatus: record.status,
    recordedBy: null,
    updatedAt: record.updated_at,
  }
}

function backendRole(role: StaffRole) {
  return role === 'manager' ? 'Manager' : role === 'cashier' ? 'Cashier' : 'Employee'
}

export async function getStaff() {
  const response = await authenticatedApiRequest<ApiResponse<BackendUser[]>>(apiEndpoints.staff)
  if (!Array.isArray(response.data)) throw new Error('The server returned an invalid staff list.')
  return {
    ...response,
    data: response.data
      .filter((user) => user.role.toLowerCase() !== 'customer')
      .map(mapStaff),
  }
}

export function getNextStaffEmployeeId(branchId: string): Promise<ApiResponse<{ employeeId: string }>> {
  const query = new URLSearchParams({ branch_id: branchId })
  return authenticatedApiRequest<ApiResponse<{ employeeId: string }>>(
    `${apiEndpoints.staff}/next-employee-id?${query}`,
  )
}

export async function getStaffOnboardingDrafts() {
  const response = await authenticatedApiRequest<ApiResponse<StaffOnboardingDraft[]>>(
    apiEndpoints.staffDrafts,
    { suppressNotification: true },
  )
  if (!Array.isArray(response.data)) throw new Error('The server returned an invalid onboarding-draft list.')
  return response.data
}

export async function saveStaffOnboardingDraft(
  draft: StaffOnboardingDraftData,
  draftId?: string,
): Promise<StaffOnboardingDraft> {
  const response = await authenticatedApiRequest<ApiResponse<StaffOnboardingDraft>>(
    draftId ? `${apiEndpoints.staffDrafts}/${encodeURIComponent(draftId)}` : apiEndpoints.staffDrafts,
    {
      method: draftId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draft }),
      suppressNotification: true,
    },
  )
  if (!response.data?.id) throw new Error('The server did not return the saved onboarding draft.')
  return response.data
}

export function deleteStaffOnboardingDraft(draftId: string) {
  return authenticatedApiRequest<ApiResponse<{ id: string }>>(
    `${apiEndpoints.staffDrafts}/${encodeURIComponent(draftId)}`,
    { method: 'DELETE', suppressNotification: true },
  )
}

export async function updateStaffPassword(id: string, password: string) {
  const response = await authenticatedApiRequest<ApiResponse<{ id: string }>>(
    `${apiEndpoints.staff}/${encodeURIComponent(id)}/password`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    },
  )
  if (!response.data?.id) throw new Error('The server did not confirm the password update.')
  return response
}

export async function createStaff(input: StaffInput, branchId: string): Promise<ApiResponse<{
  staff: StaffMember
  temporaryPassword: string
}>> {
  const response = await authenticatedApiRequest<ApiResponse<{
    staff: BackendUser
    temporaryPassword: string
  }>>(apiEndpoints.staff, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email ?? null,
      phone_number: input.phoneNumber ?? null,
      role: input.role,
      roles: input.roles?.map(({ roleId }) => roleId) ?? [input.role],
      branch_id: branchId,
      profile: {
        joiningDate: input.joiningDate,
        employmentStatus: input.employmentStatus,
        employmentType: input.employmentType,
        address: input.address,
        gender: input.gender,
        dateOfBirth: input.dateOfBirth,
        alternatePhone: input.alternatePhone,
      },
    }),
  })
  if (!response.data?.staff || !response.data.temporaryPassword) {
    throw new Error('The server did not return the new staff member and temporary password.')
  }
  return {
    ...response,
    data: {
      staff: mapStaff(response.data.staff),
      temporaryPassword: response.data.temporaryPassword,
    },
  }
}

export function updateStaff(id: string, input: StaffUpdateInput): Promise<ApiResponse<unknown>> {
  const supportedFields: Array<keyof StaffUpdateInput> = ['firstName', 'lastName', 'role']
  const unsupportedFields = Object.keys(input).filter((key) => !supportedFields.includes(key as keyof StaffUpdateInput))
  if (unsupportedFields.length > 0) {
    return unsupportedApiRequest(`The backend user endpoint does not support staff profile fields: ${unsupportedFields.join(', ')}.`)
  }
  const body: Record<string, unknown> = {}
  if (input.firstName !== undefined) body.first_name = input.firstName
  if (input.lastName !== undefined) body.last_name = input.lastName
  if (input.role !== undefined) body.role = backendRole(input.role)
  return authenticatedApiRequest<ApiResponse<unknown>>(
    `${apiEndpoints.users.replace('/getAllUsers', `/updateUser/${encodeURIComponent(id)}`)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  )
}

export function deactivateStaff(id: string) {
  return authenticatedApiRequest<ApiResponse<unknown>>(
    `${apiEndpoints.users.replace('/getAllUsers', `/updateUser/${encodeURIComponent(id)}`)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'inactive' }),
    },
  )
}

export async function getStaffRoles() {
  const response = await authenticatedApiRequest<ApiResponse<Array<{ id: string | number; name: string }>>>(apiEndpoints.staffRoles)
  if (!Array.isArray(response.data)) throw new Error('The server returned an invalid staff-role list.')
  return {
    ...response,
    data: response.data.map((role) => ({ id: role.name.toLowerCase(), name: role.name })),
  }
}

export function getStaffRoleAssignments(staffId: string): Promise<ApiResponse<StaffRoleAssignment[]>> {
  void staffId
  return unsupportedApiRequest('The backend does not expose staff role assignments.')
}

export function assignStaffRole(
  staffId: string,
  input: { roleId: string; effectiveFrom: string },
): Promise<ApiResponse<StaffRoleAssignment>> {
  void staffId
  void input
  return unsupportedApiRequest('The backend does not expose staff role assignment operations.')
}

export function updateStaffRole(
  staffId: string,
  assignmentId: string,
  input: { effectiveFrom?: string; effectiveTo?: string | null; status?: 'active' | 'inactive' },
): Promise<ApiResponse<StaffRoleAssignment>> {
  void staffId
  void assignmentId
  void input
  return unsupportedApiRequest('The backend does not expose staff role assignment operations.')
}

export function removeStaffRole(staffId: string, assignmentId: string): Promise<ApiResponse<unknown>> {
  void staffId
  void assignmentId
  return unsupportedApiRequest('The backend does not expose staff role assignment operations.')
}

export async function getStaffAttendance(date: string) {
  const branchId = getActiveBranchId()
  const query = new URLSearchParams({ attendance_date: date })
  if (branchId) query.set('branch_id', branchId)
  const [attendance, staff] = await Promise.all([
    authenticatedApiRequest<ApiResponse<BackendAttendance[]>>(`${apiEndpoints.staff}/attendance?${query}`),
    getStaff(),
  ])
  if (!Array.isArray(attendance.data)) throw new Error('The server returned an invalid attendance list.')
  const staffById = new Map((staff.data ?? []).map((member) => [member.id, member]))
  return {
    ...attendance,
    data: attendance.data.map((entry) => mapAttendance(entry, staffById.get(String(entry.user_id)))),
  }
}

export function getStaffAttendanceReport(
  startDate: string,
  endDate: string,
): Promise<ApiResponse<StaffAttendanceReport>> {
  void startDate
  void endDate
  return unsupportedApiRequest('The backend does not expose attendance reporting.')
}

export async function updateStaffAttendance(
  attendanceDate: string,
  records: Array<{ staffId: string; status: StaffAttendanceStatus }>,
) {
  const branchId = getActiveBranchId()
  if (!branchId) throw new Error('Select an active branch before recording staff attendance.')
  const responses = await Promise.all(records.map((record) =>
    authenticatedApiRequest<ApiResponse<BackendAttendance>>(`${apiEndpoints.staff}/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: branchId,
        user_id: record.staffId,
        attendance_date: attendanceDate,
        status: record.status,
      }),
    }),
  ))
  return {
    success: true,
    message: 'Attendance recorded.',
    data: responses.flatMap((response) => response.data ? [mapAttendance(response.data)] : []),
  }
}
