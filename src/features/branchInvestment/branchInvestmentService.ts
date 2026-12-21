import { unsupportedApiRequest } from '../../services/api/apiClient'
import type {
  BranchInvestmentApiResponse,
  BranchInvestmentCollection,
  BranchInvestmentReport,
  BranchInvestmentSettings,
  BranchInvestmentSettingsInput,
} from './branchInvestment.types'

export function getBranchInvestmentSettings(): Promise<BranchInvestmentApiResponse<BranchInvestmentSettings>> {
  return unsupportedApiRequest('Branch investment settings are not implemented by the backend.')
}

export function updateBranchInvestmentSettings(
  _input: BranchInvestmentSettingsInput,
): Promise<BranchInvestmentApiResponse<BranchInvestmentSettings>> {
  void _input
  return unsupportedApiRequest('Branch investment settings are not implemented by the backend.')
}

export function getBranchInvestmentReport(
  _productionDate: string,
  _page = 1,
  _limit = 20,
): Promise<BranchInvestmentApiResponse<BranchInvestmentReport>> {
  void _productionDate
  void _page
  void _limit
  return unsupportedApiRequest('Branch investment reports are not implemented by the backend.')
}

export function confirmBranchInvestmentCollection(
  _productionDate: string,
): Promise<BranchInvestmentApiResponse<BranchInvestmentCollection>> {
  void _productionDate
  return unsupportedApiRequest('Branch investment collections are not implemented by the backend.')
}

export type {
  BranchInvestmentCollection,
  BranchInvestmentReport,
  BranchInvestmentSettings,
}
