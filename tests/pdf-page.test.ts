import { expect, test, vi } from 'vitest'
import { renderPage } from '../src/pdf/page'

test('replacing PDFs serializes full-file reads and skips stale requests', async () => {
  const file = new File(['sample'],'example.pdf')
  let release!: (value:ArrayBuffer) => void
  const pending = new Promise<ArrayBuffer>(resolve => { release = resolve })
  const read = vi.spyOn(file,'arrayBuffer').mockReturnValueOnce(pending)
    .mockRejectedValueOnce(new Error('read failed'))

  const first = new AbortController()
  const second = new AbortController()
  const initial = renderPage(file,1,first.signal)
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1))
  first.abort()
  const skipped = renderPage(file,1,second.signal)
  second.abort()
  const latest = renderPage(file,1,new AbortController().signal)
  await Promise.resolve()
  expect(read).toHaveBeenCalledTimes(1)
  release(new ArrayBuffer(6))
  await expect(initial).rejects.toMatchObject({name:'AbortError'})
  await expect(skipped).rejects.toMatchObject({name:'AbortError'})
  await expect(latest).rejects.toThrow('read failed')
  expect(read).toHaveBeenCalledTimes(2)
})
