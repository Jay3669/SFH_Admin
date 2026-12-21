import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getApplicationSettings } from '../../features/settings/settingsService'
import {
  DEFAULT_REGIONAL_FORMAT,
  dateTimeInputToTimestamp,
  getCurrentDateTimeInputValue,
  formatDateFromTimestamp,
  formatDateOnly,
  formatTimeFromTimestamp,
  formatTimeOnly,
  formatTimestamp,
  getCurrentTimeInputValue,
  getDateKeyInTimeZone,
  getTodayDateKey,
  type RegionalFormat,
} from '../../utils/dateFormatting'
import { DateTimeSettingsContext } from './DateTimeSettingsContext'
import './dateTimeSettings.css'

export function DateTimeSettingsProvider({ children }: { children: ReactNode }) {
  const [regional, setRegional] = useState<RegionalFormat>(DEFAULT_REGIONAL_FORMAT)
  const [loadError, setLoadError] = useState('')
  const settingsVersion = useRef(0)

  useEffect(() => {
    let active = true
    const requestVersion = settingsVersion.current
    getApplicationSettings()
      .then((response) => {
        const savedRegional = response.data?.settings.regional
        if (!savedRegional) throw new Error('The server returned no regional settings.')
        if (!active || settingsVersion.current !== requestVersion) return
        setRegional({ ...DEFAULT_REGIONAL_FORMAT, ...savedRegional })
        setLoadError('')
      })
      .catch((error: unknown) => {
        console.error('Failed to load date and time settings.', error)
        if (active && settingsVersion.current === requestVersion) {
          setLoadError('Saved date and time formats could not be loaded. Defaults are being used.')
        }
      })

    return () => {
      active = false
    }
  }, [])

  const applyRegionalSettings = useCallback((settings: RegionalFormat) => {
    settingsVersion.current += 1
    setRegional({ ...settings })
    setLoadError('')
  }, [])

  const value = useMemo(
    () => ({
      regional,
      setRegional: applyRegionalSettings,
      formatDateOnly: (date: string | null | undefined) => formatDateOnly(date, regional),
      formatDateFromTimestamp: (date: string | null | undefined) =>
        formatDateFromTimestamp(date, regional),
      formatTimeOnly: (time: string | null | undefined) => formatTimeOnly(time, regional),
      formatTimeFromTimestamp: (timestamp: string | null | undefined) =>
        formatTimeFromTimestamp(timestamp, regional),
      formatTimestamp: (timestamp: string | null | undefined) =>
        formatTimestamp(timestamp, regional),
      getTodayDateKey: () => getTodayDateKey(regional.timeZone),
      getDateKeyInTimeZone: (date: Date | string) =>
        getDateKeyInTimeZone(date, regional.timeZone),
      getCurrentTimeInputValue: () => getCurrentTimeInputValue(regional.timeZone),
      getCurrentDateTimeInputValue: () => getCurrentDateTimeInputValue(regional.timeZone),
      dateTimeInputToTimestamp: (value: string) =>
        dateTimeInputToTimestamp(value, regional.timeZone),
    }),
    [applyRegionalSettings, regional],
  )

  return (
    <DateTimeSettingsContext.Provider value={value}>
      {loadError && (
        <div className="date-time-settings-warning" role="alert">
          {loadError}
        </div>
      )}
      {children}
    </DateTimeSettingsContext.Provider>
  )
}
