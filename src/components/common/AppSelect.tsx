import { MenuItem, TextField, type TextFieldProps } from '@mui/material'

export type AppSelectOption = {
  value: string
  label: string
  disabled?: boolean
}

export type AppSelectProps = Omit<TextFieldProps, 'select' | 'children'> & {
  options: readonly AppSelectOption[]
  displayEmpty?: boolean
  multiple?: boolean
}

export function AppSelect({ options, fullWidth = true, displayEmpty = false, multiple, slotProps, ...props }: AppSelectProps) {
  const uniqueOptions = new Map<string, AppSelectOption>()
  for (const option of options) {
    const key = JSON.stringify([option.value, option.label, option.disabled ?? false])
    if (!uniqueOptions.has(key)) uniqueOptions.set(key, option)
  }

  return (
    <TextField
      {...props}
      slotProps={{
        ...slotProps,
        select: {
          ...slotProps?.select,
          displayEmpty,
          ...(multiple === undefined ? {} : { multiple }),
        },
      }}
      select
      fullWidth={fullWidth}
    >
      {Array.from(uniqueOptions, ([key, option]) => (
        <MenuItem key={key} value={option.value} disabled={option.disabled}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  )
}
