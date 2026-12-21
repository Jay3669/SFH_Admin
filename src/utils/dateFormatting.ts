import type { ApplicationSettings } from '../features/settings/settings.types'

export type RegionalFormat = ApplicationSettings['regional']

export const DEFAULT_REGIONAL_FORMAT: RegionalFormat = {
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  timeZone: 'Asia/Kolkata',
}

function getDateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
  return { year: match[1], month: Number(match[2]), day: Number(match[3]), date }
}

export function getDateKeyInTimeZone(value: Date | string, timeZone: string) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`
}

export function getTodayDateKey(timeZone = DEFAULT_REGIONAL_FORMAT.timeZone) {
  return getDateKeyInTimeZone(new Date(), timeZone)
}

export function getCurrentTimeInputValue(timeZone = DEFAULT_REGIONAL_FORMAT.timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '00'
  return `${part('hour')}:${part('minute')}`
}

export function getCurrentDateTimeInputValue(timeZone = DEFAULT_REGIONAL_FORMAT.timeZone) {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

export function dateTimeInputToTimestamp(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) throw new RangeError('The date and time value is invalid.')
  const [, yearText, monthText, dayText, hourText, minuteText] = match
  const requestedWallTime = Date.UTC(
    Number(yearText),
    Number(monthText) - 1,
    Number(dayText),
    Number(hourText),
    Number(minuteText),
  )
  const date = new Date(requestedWallTime)
  if (
    date.getUTCFullYear() !== Number(yearText) ||
    date.getUTCMonth() !== Number(monthText) - 1 ||
    date.getUTCDate() !== Number(dayText) ||
    date.getUTCHours() !== Number(hourText) ||
    date.getUTCMinutes() !== Number(minuteText)
  ) {
    throw new RangeError('The date and time value is invalid.')
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  let timestamp = requestedWallTime
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = formatter.formatToParts(new Date(timestamp))
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((item) => item.type === type)?.value ?? 0)
    const formattedWallTime = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
    )
    const difference = formattedWallTime - requestedWallTime
    if (difference === 0) return new Date(timestamp).toISOString()
    timestamp -= difference
  }
  throw new RangeError('The selected local time does not exist in the configured time zone.')
}

export function formatDateOnly(
  value: string | null | undefined,
  regional: RegionalFormat = DEFAULT_REGIONAL_FORMAT,
) {
  if (!value) return ''

  const parts = getDateParts(value)
  if (!parts) return value

  const { year, month, day, date } = parts
  const monthName = new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    month: 'long',
  }).format(date)
  const shortMonthName = new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    month: 'short',
  }).format(date)
  const paddedDay = String(day).padStart(2, '0')
  const paddedMonth = String(month).padStart(2, '0')

  switch (regional.dateFormat) {
    case 'DD/MM/YYYY':
      return `${paddedDay}/${paddedMonth}/${year}`
    case 'MM/DD/YYYY':
      return `${paddedMonth}/${paddedDay}/${year}`
    case 'YYYY/MM/DD':
      return `${year}/${paddedMonth}/${paddedDay}`
    case 'DD-MM-YYYY':
      return `${paddedDay}-${paddedMonth}-${year}`
    case 'MM-DD-YYYY':
      return `${paddedMonth}-${paddedDay}-${year}`
    case 'YYYY-MM-DD':
      return `${year}-${paddedMonth}-${paddedDay}`
    case 'MMMM D, YYYY':
      return `${monthName} ${Number(day)}, ${year}`
    case 'MMM D, YYYY':
      return `${shortMonthName} ${Number(day)}, ${year}`
    case 'YYYY, MMM DD':
      return `${year}, ${shortMonthName} ${paddedDay}`
  }
}

export function formatDateFromTimestamp(
  value: string | null | undefined,
  regional: RegionalFormat = DEFAULT_REGIONAL_FORMAT,
) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return formatDateOnly(getDateKeyInTimeZone(date, regional.timeZone), regional)
}

export function formatTimeOnly(
  value: string | null | undefined,
  regional: RegionalFormat = DEFAULT_REGIONAL_FORMAT,
) {
  if (!value) return ''

  const hasSeconds = regional.timeFormat.endsWith('-seconds')
  const is24Hour = regional.timeFormat.startsWith('24h')
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  const date = match
    ? new Date(Date.UTC(2000, 0, 1, Number(match[1]), Number(match[2]), Number(match[3] ?? 0)))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    ...(hasSeconds ? { second: '2-digit' as const } : {}),
    hourCycle: is24Hour ? 'h23' : 'h12',
  }).format(date)
}

export function formatTimeFromTimestamp(
  value: string | null | undefined,
  regional: RegionalFormat = DEFAULT_REGIONAL_FORMAT,
) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: regional.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: regional.timeFormat.endsWith('-seconds') ? '2-digit' : undefined,
    hourCycle: 'h23',
  }).format(date)
  return formatTimeOnly(time, regional)
}

export function formatTimestamp(
  value: string | null | undefined,
  regional: RegionalFormat = DEFAULT_REGIONAL_FORMAT,
) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return `${formatDateFromTimestamp(value, regional)} ${formatTimeFromTimestamp(value, regional)}`
}
