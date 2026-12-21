import { getNumericInputError } from './validators'

function isEditableNumberInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement &&
    target.type === 'number' &&
    !target.disabled &&
    !target.readOnly
}

function getConstraints(input: HTMLInputElement) {
  const stepAttribute = input.getAttribute('step')
  const step = stepAttribute === 'any' ? undefined : Number(stepAttribute ?? 1)
  const min = input.min === '' ? undefined : Number(input.min)
  const max = input.max === '' ? undefined : Number(input.max)
  return {
    min,
    max,
    step,
    required: input.required,
  }
}

function updateNumberValidity(input: HTMLInputElement) {
  input.setCustomValidity(getNumericInputError(input.value, getConstraints(input)))
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

export function installNumericInputBehavior() {
  const onFocus = (event: FocusEvent) => {
    if (!isEditableNumberInput(event.target)) return
    const input = event.target
    if (input.min === '') input.min = '0'
    const step = input.getAttribute('step')
    input.inputMode = step === 'any' || Number(step ?? 1) % 1 !== 0 ? 'decimal' : 'numeric'
    if (input.value === '0') input.select()
    updateNumberValidity(input)
  }

  const onInput = (event: Event) => {
    if (isEditableNumberInput(event.target)) updateNumberValidity(event.target)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isEditableNumberInput(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
    const input = event.target
    if (event.key === 'e' || event.key === 'E' || event.key === '+') {
      event.preventDefault()
      return
    }
    if (event.key === '-' && Number(input.min || 0) >= 0) {
      event.preventDefault()
      return
    }
    const stepAttribute = input.getAttribute('step')
    const step = stepAttribute === 'any' ? undefined : Number(stepAttribute ?? 1)
    if (event.key === '.' && step !== undefined && Number.isInteger(step)) {
      event.preventDefault()
      return
    }
    if (/^\d$/.test(event.key) && input.value === '0') {
      event.preventDefault()
      setInputValue(input, event.key)
    }
  }

  const onWheel = (event: WheelEvent) => {
    if (isEditableNumberInput(event.target) && document.activeElement === event.target) {
      event.target.blur()
    }
  }

  const onPaste = (event: ClipboardEvent) => {
    if (!isEditableNumberInput(event.target)) return
    const pastedValue = event.clipboardData?.getData('text')
    if (pastedValue !== undefined && getNumericInputError(pastedValue, getConstraints(event.target))) {
      event.preventDefault()
    }
  }

  document.addEventListener('focusin', onFocus)
  document.addEventListener('input', onInput)
  document.addEventListener('keydown', onKeyDown)
  document.addEventListener('wheel', onWheel, { capture: true })
  document.addEventListener('paste', onPaste)

  return () => {
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('input', onInput)
    document.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('wheel', onWheel, { capture: true })
    document.removeEventListener('paste', onPaste)
  }
}
