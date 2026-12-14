// Only the service worker retains bindings. Termination discards every handle.
export class Sessions {
  private entries = new Map<number, { token: string, document: string, epoch: string, until: number }>()
  issue(tab: number, document: string, epoch: string) {
    const token = crypto.randomUUID()
    this.entries.set(tab, { token, document, epoch, until: Date.now() + 15_000 })
    return token
  }
  consume(tab: number, document: string, epoch: string, token: string) {
    const entry = this.entries.get(tab)
    this.entries.delete(tab)
    return !!entry && entry.token === token && entry.document === document &&
      entry.epoch === epoch && Date.now() < entry.until
  }
  clear(tab?: number) {
    if (tab === undefined) this.entries.clear()
    else this.entries.delete(tab)
  }
}
