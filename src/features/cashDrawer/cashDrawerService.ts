import { unsupportedApiRequest } from '../../services/api/apiClient'
import type {
  CashDrawerAdjustment,
  CashDrawerApiResponse,
  CashDrawerCloseForm,
  CashDrawerHandover,
  CashDrawerHandoverForm,
  CashDrawerRecipient,
  CashDrawerReport,
  CashDrawerSession,
  CashDrawerSessionResponse,
  DenominationCount,
} from './cashDrawer.types'

export function getCashDrawerRecipients(): Promise<CashDrawerApiResponse<CashDrawerRecipient[]>> {
  return unsupportedApiRequest('The backend does not expose cash-drawer recipient lookup.')
}

export function getCashDrawerSession(_businessDate: string): Promise<CashDrawerApiResponse<CashDrawerSessionResponse>> {
  void _businessDate
  return unsupportedApiRequest('The backend does not expose cash-drawer sessions by business date.')
}

export function openCashDrawer(_input: {
  businessDate: string
  openingAmount: number
  receiverUserId: string
  denominations: DenominationCount[]
  notes?: string
}): Promise<CashDrawerApiResponse<CashDrawerSession>> {
  void _input
  return unsupportedApiRequest('The backend cash-drawer open endpoint requires a drawer code and does not support handover confirmation.')
}

export function issueAdditionalFloat(
  _input: CashDrawerHandoverForm & { businessDate: string },
): Promise<CashDrawerApiResponse<CashDrawerHandover>> {
  void _input
  return unsupportedApiRequest('Additional cash-drawer float handovers are not implemented by the backend.')
}

export function confirmCashDrawerHandover(_handoverId: string): Promise<CashDrawerApiResponse<CashDrawerSession>> {
  void _handoverId
  return unsupportedApiRequest('Cash-drawer handover confirmation is not implemented by the backend.')
}

export function submitCashDrawerClose(
  _drawerId: string,
  _input: CashDrawerCloseForm,
): Promise<CashDrawerApiResponse<CashDrawerSession>> {
  void _drawerId
  void _input
  return unsupportedApiRequest('Cash-drawer close and reconciliation are not implemented by the backend.')
}

export function requestCashDrawerAdjustment(
  _drawerId: string,
  _input: { direction: 'in' | 'out'; amount: number; reason: string },
): Promise<CashDrawerApiResponse<CashDrawerAdjustment>> {
  void _drawerId
  void _input
  return unsupportedApiRequest('Cash-drawer adjustments are not implemented by the backend.')
}

export function decideCashDrawerAdjustment(
  _adjustmentId: string,
  _decision: 'approve' | 'reject',
): Promise<CashDrawerApiResponse<CashDrawerAdjustment>> {
  void _adjustmentId
  void _decision
  return unsupportedApiRequest('Cash-drawer adjustment approvals are not implemented by the backend.')
}

export function verifyCashDrawer(_drawerId: string): Promise<CashDrawerApiResponse<CashDrawerSession>> {
  void _drawerId
  return unsupportedApiRequest('Cash-drawer verification is not implemented by the backend.')
}

export function getCashDrawerReport(
  _from: string,
  _to: string,
  _allBranches: boolean,
): Promise<CashDrawerApiResponse<CashDrawerReport>> {
  void _from
  void _to
  void _allBranches
  return unsupportedApiRequest('Cash-drawer reports are not implemented by the backend.')
}
