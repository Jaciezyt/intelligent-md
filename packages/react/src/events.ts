// Normalize logical or framework event targets to React callback prop names.
// Accepts both 'click' / 'valueChange' and explicit 'onClick' / 'onValueChange'.
export function toHandlerKey(name: string): string {
  if (!name) return ''
  if (/^on[A-Z]/.test(name)) return name
  return 'on' + name[0].toUpperCase() + name.slice(1)
}
