import { useState, type ReactNode } from 'react'
import { AppTextField, type AppTextFieldProps } from './AppTextField'
import { isValidPhoneNumber, normalizePhoneInput } from '../../utils/validators'

type AppPhoneFieldProps = Omit<AppTextFieldProps, 'type' | 'value' | 'onChange' | 'onBlur' | 'error' | 'helperText'> & {
  value: string
  onValueChange: (value: string) => void
  onBlur?: AppTextFieldProps['onBlur']
  helperText?: ReactNode
  minDigits?: number
  maxDigits?: number
}

export function AppPhoneField({
  value,
  onValueChange,
  onBlur,
  helperText,
  required,
  minDigits = 7,
  maxDigits = 15,
  slotProps,
  ...props
}: AppPhoneFieldProps) {
  const [touched, setTouched] = useState(false)
  const validationMessage = value
    ? isValidPhoneNumber(value, minDigits, maxDigits)
      ? ''
      : `Enter a phone number with ${minDigits}–${maxDigits} digits.`
    : required ? 'Phone number is required.' : ''
  const showError = touched && Boolean(validationMessage)

  return (
    <AppTextField
      {...props}
      type="tel"
      value={value}
      required={required}
      error={showError}
      helperText={showError ? validationMessage : helperText}
      onChange={(event) => onValueChange(normalizePhoneInput(event.target.value, maxDigits))}
      onBlur={(event) => {
        setTouched(true)
        onBlur?.(event)
      }}
      slotProps={{
        ...slotProps,
        htmlInput: {
          ...slotProps?.htmlInput,
          autoComplete: 'tel',
          inputMode: 'numeric',
          maxLength: maxDigits,
          pattern: `[0-9]{${minDigits},${maxDigits}}`,
        },
      }}
    />
  )
}
