const emailPattern = /^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?$/i
const emailCharacterPattern = /[-A-Za-z0-9.!#$%&'*+/=?^_`{|}~@]/g

export function normalizeEmailInput(value: string) {
  const allowedCharacters = value.match(emailCharacterPattern)?.join('') ?? ''
  const atIndex = allowedCharacters.indexOf('@')
  const singleAt = atIndex < 0
    ? allowedCharacters
    : `${allowedCharacters.slice(0, atIndex + 1)}${allowedCharacters.slice(atIndex + 1).replace(/@/g, '')}`
  return singleAt.toLowerCase()
}

export function isValidEmail(value: string) {
  return emailPattern.test(value.trim())
}

export function normalizePhoneInput(value: string, maxDigits = 15) {
  return value.replace(/\D/g, '').slice(0, maxDigits)
}

export function isValidPhoneNumber(value: string, minDigits = 7, maxDigits = 15) {
  return /^\d+$/.test(value) && value.length >= minDigits && value.length <= maxDigits
}

export type NumericInputConstraints = {
  min?: number
  max?: number
  step?: number
  required?: boolean
}

export function getNumericInputError(value: string, constraints: NumericInputConstraints) {
  if (!value) return constraints.required ? 'Enter a value.' : ''

  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return 'Enter a valid number.'
  const number = Number(value)
  if (!Number.isFinite(number)) return 'Enter a valid number.'
  if (constraints.step === 1 && value.includes('.')) return 'Enter a whole number.'
  if (constraints.step !== undefined && constraints.step % 1 !== 0) {
    const maxDecimals = (String(constraints.step).split('.')[1] ?? '').length
    const enteredDecimals = (value.split('.')[1] ?? '').length
    if (enteredDecimals > maxDecimals) return `Use up to ${maxDecimals} decimal places.`
  }
  if (constraints.min !== undefined && number < constraints.min) {
    return `Enter a value of at least ${constraints.min}.`
  }
  if (constraints.max !== undefined && number > constraints.max) {
    return `Enter a value no greater than ${constraints.max}.`
  }
  if (constraints.step !== undefined && constraints.step > 0) {
    const base = constraints.min ?? 0
    const stepPosition = (number - base) / constraints.step
    if (Math.abs(stepPosition - Math.round(stepPosition)) > 1e-8) {
      const precision = (String(constraints.step).split('.')[1] ?? '').length
      return `Use increments of ${constraints.step}${precision ? ` (up to ${precision} decimal places)` : ''}.`
    }
  }
  return ''
}

export function isValidIdentifier(value: string) {
  const identifier = value.trim()
  const emailIsValid = isValidEmail(identifier)
  const phoneDigits = identifier.replace(/\D/g, '')
  const phoneIsValid = /^\+?[\d\s().-]+$/.test(identifier) &&
    phoneDigits.length >= 7 && phoneDigits.length <= 15
  return emailIsValid || phoneIsValid
}
