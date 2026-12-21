import type { AlertColor } from '@mui/material'

export type SnackbarStatusConfig = {
  severity: AlertColor
  backgroundColor: string
  textColor: string
  borderColor: string
}

const statusCategoryConfig: Record<'success' | 'info' | 'warning' | 'error', SnackbarStatusConfig> = {
  success: {
    severity: 'success',
    backgroundColor: '#e8f5e9',
    textColor: '#1b5e20',
    borderColor: '#81c784',
  },
  info: {
    severity: 'info',
    backgroundColor: '#e3f2fd',
    textColor: '#0d47a1',
    borderColor: '#64b5f6',
  },
  warning: {
    severity: 'warning',
    backgroundColor: '#fff3e0',
    textColor: '#8a4b08',
    borderColor: '#ffb74d',
  },
  error: {
    severity: 'error',
    backgroundColor: '#ffebee',
    textColor: '#7f1d1d',
    borderColor: '#e57373',
  },
}

export function getSnackbarStatusConfig(statusCode: number): SnackbarStatusConfig {
  if (statusCode >= 200 && statusCode < 300) return statusCategoryConfig.success
  if (statusCode >= 300 && statusCode < 400) return statusCategoryConfig.info
  if (statusCode >= 400 && statusCode < 500) return statusCategoryConfig.warning
  if (statusCode >= 500 && statusCode < 600) return statusCategoryConfig.error
  return statusCategoryConfig.info
}
