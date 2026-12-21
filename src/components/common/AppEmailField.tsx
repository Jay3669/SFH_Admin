import { useState, type ReactNode } from 'react'
import { AppTextField, type AppTextFieldProps } from './AppTextField'
import { isValidEmail, normalizeEmailInput } from '../../utils/validators'

type AppEmailFieldProps = Omit<AppTextFieldProps, 'type' | 'value' | 'onChange' | 'onBlur' | 'error' | 'helperText'> & {
  value: string
  onValueChange: (value: string) => void
  onBlur?: AppTextFieldProps['onBlur']
  helperText?: ReactNode
  maxLength?: number
}

export function AppEmailField({
  value,
  onValueChange,
  onBlur,
  helperText,
  required,
  maxLength = 254,
  slotProps,
  ...props
}: AppEmailFieldProps) {
  const [touched, setTouched] = useState(false)
  const validationMessage = value
    ? isValidEmail(value) ? '' : 'Enter a valid email address.'
    : required ? 'Email address is required.' : ''
  const showError = touched && Boolean(validationMessage)

  return (
    <AppTextField
      {...props}
      type="email"
      value={value}
      required={required}
      error={showError}
      helperText={showError ? validationMessage : helperText}
      onChange={(event) => onValueChange(normalizeEmailInput(event.target.value))}
      onBlur={(event) => {
        setTouched(true)
        onBlur?.(event)
      }}
      slotProps={{
        ...slotProps,
        htmlInput: {
          ...slotProps?.htmlInput,
          autoComplete: 'email',
          inputMode: 'email',
          maxLength,
        },
      }}
    />
  )
}
