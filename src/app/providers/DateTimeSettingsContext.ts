import { createContext } from 'react'
import type { RegionalFormat } from '../../utils/dateFormatting'

export type DateTimeSettingsContextValue = {
  regional: RegionalFormat
  setRegional: (regional: RegionalFormat) => void
  formatDateOnly: (date: string | null | undefined) => string
  formatDateFromTimestamp: (date: string | null | undefined) => string
  formatTimeOnly: (time: string | null | undefined) => string
  formatTimeFromTimestamp: (timestamp: string | null | undefined) => string
  formatTimestamp: (timestamp: string | null | undefined) => string
  getTodayDateKey: () => string
  getDateKeyInTimeZone: (date: Date | string) => string
  getCurrentTimeInputValue: () => string
  getCurrentDateTimeInputValue: () => string
  dateTimeInputToTimestamp: (value: string) => string
}

export const DateTimeSettingsContext =
  createContext<DateTimeSettingsContextValue | null>(null)
