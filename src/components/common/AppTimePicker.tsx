import { TimePicker } from '@mui/x-date-pickers'
import dayjs from 'dayjs'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'

export type AppTimePickerProps = {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  required?: boolean
  size?: 'small' | 'medium'
}

export function AppTimePicker({
  label,
  value,
  onChange,
  disabled = false,
  required = false,
  size = 'small',
}: AppTimePickerProps) {
  const { regional } = useDateTimeFormat()
  const is24Hour = regional.timeFormat.startsWith('24h')
  const hasSeconds = regional.timeFormat.endsWith('-seconds')
  const format = `${is24Hour ? 'HH' : 'hh'}:mm${hasSeconds ? ':ss' : ''}${is24Hour ? '' : ' A'}`

  return (
    <TimePicker
      label={label}
      value={value ? dayjs(`2000-01-01T${value}`) : null}
      onChange={(time) => onChange(time?.isValid() ? time.format('HH:mm') : '')}
      format={format}
      ampm={!is24Hour}
      disabled={disabled}
      slotProps={{ textField: { size, fullWidth: true, required } }}
    />
  )
}
