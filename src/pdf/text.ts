export function normalizePdfRadicals(text:string) {
  return text.replace(/[\u2e80-\u2fdf]/g,radical => {
    const ideograph = radical.normalize('NFKC')
    return ideograph.length === radical.length ? ideograph : radical
  })
}
