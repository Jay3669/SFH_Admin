import { useContext } from 'react'
import { DateTimeSettingsContext } from '../app/providers/DateTimeSettingsContext'

export function useDateTimeFormat() {
  const context = useContext(DateTimeSettingsContext)
  if (!context) {
    throw new Error('useDateTimeFormat must be used within DateTimeSettingsProvider.')
  }
  return context
}
