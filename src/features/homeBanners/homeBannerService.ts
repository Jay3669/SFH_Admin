import {
  authenticatedApiBlobRequest,
  authenticatedApiRequest,
} from '../../services/api/apiClient'
import { apiEndpoints } from '../../services/api/apiEndpoints'

export type HomeBannerCampaignType =
  | 'festival'
  | 'offer'
  | 'weekend'
  | 'combo'
  | 'new_offers'
  | 'user_offers'
  | 'custom'

export type HomeBannerCampaign = {
  id: string
  title: string
  campaignType: HomeBannerCampaignType
  customTypeLabel: string | null
  altText: string | null
  startsAt: string | null
  endsAt: string | null
  displayOrder: number
  isActive: boolean
  isDefault: boolean
  contentType: string | null
  mobileContentType: string | null
  hasMobileImage: boolean
  createdAt: string
  updatedAt: string
}

type ApiResponse<T> = {
  success: boolean
  message: string
  data: T
}

export type HomeBannerCampaignInput = {
  title: string
  campaignType: HomeBannerCampaignType
  customTypeLabel?: string | null
  altText: string
  startsAt: string | null
  endsAt: string | null
  displayOrder: number
  isActive: boolean
  contentType?: string
  imageBase64?: string
  mobileContentType?: string
  mobileImageBase64?: string
  removeMobileImage?: boolean
}

export async function getHomeBannerCampaigns() {
  const response = await authenticatedApiRequest<ApiResponse<HomeBannerCampaign[]>>(
    `${apiEndpoints.homeBanners}/list`,
    { suppressNotification: true },
  )
  return response.data
}

export async function getHomeBannerImage(id: string, variant: 'desktop' | 'mobile' = 'desktop') {
  const query = variant === 'mobile' ? '?variant=mobile' : ''
  return authenticatedApiBlobRequest(`${apiEndpoints.homeBanners}/${encodeURIComponent(id)}/image${query}`)
}

export async function createHomeBannerCampaign(input: HomeBannerCampaignInput) {
  return authenticatedApiRequest<ApiResponse<HomeBannerCampaign>>(
    apiEndpoints.homeBanners,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      suppressNotification: true,
    },
  )
}

export async function updateHomeBannerCampaign(id: string, input: HomeBannerCampaignInput) {
  return authenticatedApiRequest<ApiResponse<HomeBannerCampaign>>(
    `${apiEndpoints.homeBanners}/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      suppressNotification: true,
    },
  )
}

export async function setDefaultHomeBannerEnabled(isActive: boolean) {
  return authenticatedApiRequest<ApiResponse<{ isActive: boolean }>>(
    `${apiEndpoints.homeBanners}/default`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
      suppressNotification: true,
    },
  )
}

export async function deleteHomeBannerCampaign(id: string) {
  return authenticatedApiRequest<ApiResponse<{ id: string }>>(
    `${apiEndpoints.homeBanners}/${encodeURIComponent(id)}`,
    { method: 'DELETE', suppressNotification: true },
  )
}
