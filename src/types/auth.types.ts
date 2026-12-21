import { USER_ROLES } from '../utils/constants'

export type UserRole = typeof USER_ROLES[number]

export type AuthUser = {
  id: string
  name: string
  email: string
  phoneNumber?: string | null
  role: UserRole
  permissions: string[]
  isSubscribed: boolean
}

export type AuthResponse = {
  success?: boolean
  message?: string
  data?: {
    token?: unknown
    user?: unknown
  }
}

function isUserRole(role: unknown): role is UserRole {
  return USER_ROLES.some((userRole) => userRole === role)
}

export function toAuthUser(user: unknown): AuthUser | null {
  if (!user || typeof user !== 'object') return null
  const candidate = user as {
    id?: unknown
    name?: unknown
    firstName?: unknown
    lastName?: unknown
    first_name?: unknown
    last_name?: unknown
    email?: unknown
    phoneNumber?: unknown
    phone_number?: unknown
    role?: unknown
    permissions?: unknown
    isSubscribed?: unknown
    is_subscribed?: unknown
  }
  const role = typeof candidate.role === 'string' ? candidate.role.toLowerCase() : candidate.role
  const id = typeof candidate.id === 'number' || typeof candidate.id === 'bigint'
    ? String(candidate.id)
    : candidate.id
  if (
    typeof id !== 'string' ||
    typeof candidate.email !== 'string' ||
    !isUserRole(role)
  ) {
    return null
  }

  const name = typeof candidate.name === 'string'
    ? candidate.name
    : [candidate.firstName ?? candidate.first_name, candidate.lastName ?? candidate.last_name]
      .filter((part): part is string => typeof part === 'string')
      .join(' ')
      .trim()

  if (!name) return null

  return {
    id,
    name,
    email: candidate.email,
    phoneNumber: typeof (candidate.phoneNumber ?? candidate.phone_number) === 'string' || (candidate.phoneNumber ?? candidate.phone_number) === null
      ? candidate.phoneNumber as string | null ?? candidate.phone_number as string | null
      : undefined,
    role,
    permissions: Array.isArray(candidate.permissions)
      ? candidate.permissions.filter((permission): permission is string => typeof permission === 'string')
      : [],
    isSubscribed: typeof candidate.is_subscribed === 'boolean'
      ? candidate.is_subscribed
      : candidate.isSubscribed === true,
  }
}
