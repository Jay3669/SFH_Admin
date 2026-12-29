import { authenticatedApiRequest } from '../../services/api/apiClient'

const endpoint = '/api/promotions/admin'

export type CampaignType = 'weekly' | 'monthly' | 'preorder' | 'customer' | 'festival' | 'birthday'
export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'inactive'

export type PromotionalCampaign = {
  id: string
  name: string
  description: string
  code: string
  campaign_type: CampaignType
  status: CampaignStatus
  starts_at: string
  ends_at: string
  timezone: string
  pause_reason: string | null
  reactivate_at?: string | null
  configuration: Record<string, unknown>
  redemptions: number
  discount_given: number
}

export type CampaignInput = {
  name: string
  description: string
  code: string
  campaignType: CampaignType
  status: 'draft' | 'scheduled' | 'active' | 'inactive'
  startsAt: string
  endsAt: string
  timezone: string
  configuration: Record<string, unknown>
}

export type CampaignMetric = {
  campaign_id: string
  name: string
  code: string
  campaign_type: CampaignType
  collections: number
  redemptions: number
  discount_given: number
  average_order_value: number
  revenue_generated: number
}

export type MembershipTier = {
  id: string
  name: string
  minimum_monthly_orders: number
  minimum_monthly_spend: number
  benefits: Record<string, unknown>
  is_active: boolean
}

export type CampaignRedemption = {
  id: string
  status: 'reserved' | 'redeemed' | 'released'
  discount_amount: number
  order_id: string | null
  reserved_at: string
  redeemed_at: string | null
  first_name: string
  last_name: string | null
  email: string | null
  phone_number: string | null
}

type ApiResponse<T> = { success: boolean; message: string; data: T }

export async function getPromotionalCampaigns() {
  const result = await authenticatedApiRequest<ApiResponse<{ campaigns: PromotionalCampaign[] }>>(
    endpoint,
    { suppressNotification: true },
  )
  return result.data.campaigns
}

export async function createPromotionalCampaign(input: CampaignInput) {
  return authenticatedApiRequest<ApiResponse<{ campaign: PromotionalCampaign }>>(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      suppressNotification: true,
    },
  )
}

export async function updatePromotionalCampaign(id: string, input: CampaignInput) {
  return authenticatedApiRequest<ApiResponse<{ campaign: PromotionalCampaign }>>(
    `${endpoint}/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      suppressNotification: true,
    },
  )
}

export async function setPromotionalCampaignStatus(
  id: string,
  status: CampaignStatus,
  reason?: string,
  reactivateAt?: string | null,
) {
  return authenticatedApiRequest<ApiResponse<{ campaign: PromotionalCampaign }>>(
    `${endpoint}/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        ...(reason ? { reason } : {}),
        ...(reactivateAt ? { reactivateAt } : {}),
      }),
      suppressNotification: true,
    },
  )
}

export async function setPromotionalCampaignsStatus(
  campaignIds: string[],
  status: 'active' | 'inactive' | 'paused',
  reason?: string,
) {
  return authenticatedApiRequest<ApiResponse<{ campaigns: PromotionalCampaign[] }>>(
    `${endpoint}/bulk-status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignIds, status, ...(reason ? { reason } : {}) }),
      suppressNotification: true,
    },
  )
}

export async function clonePromotionalCampaign(id: string) {
  return authenticatedApiRequest<ApiResponse<{ campaign: PromotionalCampaign }>>(
    `${endpoint}/${encodeURIComponent(id)}/clone`,
    { method: 'POST', suppressNotification: true },
  )
}

export async function getPromotionalCampaignMetrics() {
  const result = await authenticatedApiRequest<ApiResponse<{ metrics: CampaignMetric[] }>>(
    `${endpoint}/analytics`,
    { suppressNotification: true },
  )
  return result.data.metrics
}

export async function getPromotionalCampaignRedemptions(id: string) {
  const result = await authenticatedApiRequest<ApiResponse<{ redemptions: CampaignRedemption[] }>>(
    `${endpoint}/${encodeURIComponent(id)}/redemptions`,
    { suppressNotification: true },
  )
  return result.data.redemptions
}

export async function getMembershipTiers() {
  const result = await authenticatedApiRequest<ApiResponse<{ tiers: MembershipTier[] }>>(
    `${endpoint}/membership-tiers`,
    { suppressNotification: true },
  )
  return result.data.tiers
}

export async function saveMembershipTiers(tiers: Array<{
  name: string
  minimumMonthlyOrders: number
  minimumMonthlySpend: number
  benefits: Record<string, unknown>
  isActive: boolean
}>) {
  return authenticatedApiRequest<ApiResponse<{ tiers: MembershipTier[] }>>(
    `${endpoint}/membership-tiers`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tiers }),
      suppressNotification: true,
    },
  )
}