import { DateTimePicker } from '@mui/x-date-pickers'
import dayjs from 'dayjs'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'

export type AppDateTimePickerProps = {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  required?: boolean
  size?: 'small' | 'medium'
}

export function AppDateTimePicker({
  label,
  value,
  onChange,
  disabled = false,
  required = false,
  size = 'small',
}: AppDateTimePickerProps) {
  const { regional } = useDateTimeFormat()
  const is24Hour = regional.timeFormat.startsWith('24h')
  const hasSeconds = regional.timeFormat.endsWith('-seconds')
  const timeFormat = `${is24Hour ? 'HH' : 'hh'}:mm${hasSeconds ? ':ss' : ''}${is24Hour ? '' : ' A'}`

  return (
    <DateTimePicker
      label={label}
      value={value ? dayjs(value) : null}
      onChange={(dateTime) =>
        onChange(dateTime?.isValid() ? dateTime.format('YYYY-MM-DDTHH:mm') : '')
      }
      format={`${regional.dateFormat} ${timeFormat}`}
      ampm={!is24Hour}
      disabled={disabled}
      slotProps={{ textField: { size, fullWidth: true, required } }}
    />
  )
}
