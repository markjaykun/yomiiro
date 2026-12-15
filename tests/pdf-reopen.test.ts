import { expect, test } from 'vitest'
import { localPdfUrl, pdfTabUrl } from '../src/pdf/reopen'

test('local reopen preserves the file name and strips query and fragment', () => {
  expect(localPdfUrl('file:///C:/study/one%20example.PDF?draft=1#page=2'))
    .toBe('file:///C:/study/one%20example.PDF')
  expect(localPdfUrl('file:///tmp/例.pdf')).toBe('file:///tmp/%E4%BE%8B.pdf')
})

test('a web PDF tab can offer the manual picker only', () => {
  const web = 'https://example.invalid/sample.pdf'
  expect(pdfTabUrl(web)?.protocol).toBe('https:')
  expect(localPdfUrl(web)).toBeUndefined()
})

test.each([
  'file://example.invalid/share/sample.pdf', 'file:////example.invalid/share/sample.pdf',
  'file:///%2Fexample.invalid/sample.pdf', 'file:///folder%5Csample.pdf',
  'file:///sample.pdf.html', 'file:///sample.txt#file.pdf', 'data:text/plain,sample.pdf',
  'invalid',
])('reject nonlocal or ambiguous PDF source %s', value => {
  expect(localPdfUrl(value)).toBeUndefined()
})
