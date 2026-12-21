import { Autocomplete, createFilterOptions, TextField, type AutocompleteProps, type TextFieldProps } from '@mui/material'
import type { ReactNode } from 'react'

export type AppAutocompleteOption = {
  value: string
  label: string
}

type AppAutocompleteProps = Omit<
  AutocompleteProps<AppAutocompleteOption, false, false, false>,
  'renderInput' | 'options'
> & {
  options: readonly AppAutocompleteOption[]
  textFieldProps?: TextFieldProps
  noOptionsText?: ReactNode
}

export function AppAutocomplete({
  options,
  textFieldProps,
  noOptionsText = 'No options',
  fullWidth = true,
  ...props
}: AppAutocompleteProps) {
  const caseInsensitiveFilter = createFilterOptions<AppAutocompleteOption>({
    stringify: (option) => option.label,
  })

  return (
    <Autocomplete
      {...props}
      fullWidth={fullWidth}
      options={[...options]}
      noOptionsText={noOptionsText}
      filterOptions={props.filterOptions ?? caseInsensitiveFilter}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, value) => option.value === value.value}
      renderInput={(params) => (
        <TextField
          {...params}
          {...textFieldProps}
          fullWidth
        />
      )}
    />
  )
}

export type AppMultiAutocompleteProps = {
  options: readonly AppAutocompleteOption[]
  value: readonly AppAutocompleteOption[]
  onChange: (options: readonly AppAutocompleteOption[]) => void
  placeholder?: string
  noOptionsText?: ReactNode
  required?: boolean
  disabled?: boolean
  openOnFocus?: boolean
}

export function AppMultiAutocomplete({
  options,
  value,
  onChange,
  placeholder = 'Search',
  noOptionsText = 'No options',
  required,
  disabled,
  openOnFocus,
}: AppMultiAutocompleteProps) {
  const caseInsensitiveFilter = createFilterOptions<AppAutocompleteOption>({
    stringify: (option) => option.label,
  })

  return (
    <Autocomplete
      multiple
      openOnFocus={openOnFocus}
      disabled={disabled}
      fullWidth
      options={[...options]}
      value={[...value]}
      noOptionsText={noOptionsText}
      filterOptions={caseInsensitiveFilter}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, selected) => option.value === selected.value}
      onChange={(_event, selectedOptions) => onChange(selectedOptions)}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={placeholder}
          required={required && value.length === 0}
          fullWidth
        />
      )}
    />
  )
}
