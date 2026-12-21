import { DatePicker } from '@mui/x-date-pickers'
import dayjs from 'dayjs'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'

export type AppDatePickerProps = {
  label: string
  value: string
  onChange?: (value: string) => void
  disabled?: boolean
  required?: boolean
  minDate?: string
  maxDate?: string
  size?: 'small' | 'medium'
}

export function AppDatePicker({
  label,
  value,
  onChange,
  disabled = false,
  required = false,
  minDate,
  maxDate,
  size = 'small',
}: AppDatePickerProps) {
  const { regional } = useDateTimeFormat()

  return (
    <DatePicker
      label={label}
      value={value ? dayjs(`${value}T00:00:00`) : null}
      onChange={(date) => onChange?.(date?.isValid() ? date.format('YYYY-MM-DD') : '')}
      format={regional.dateFormat}
      minDate={minDate ? dayjs(`${minDate}T00:00:00`) : undefined}
      maxDate={maxDate ? dayjs(`${maxDate}T00:00:00`) : undefined}
      disabled={disabled}
      slotProps={{ textField: { size, fullWidth: true, required } }}
    />
  )
}
