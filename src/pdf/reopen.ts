export const fileOrigin = 'file:///*'

export function pdfTabUrl(value:string) {
  const url = URL.parse(value)
  if (url && ['file:','http:','https:'].includes(url.protocol) &&
      /\.pdf$/i.test(url.pathname)) return url
}

export function localPdfUrl(value:string) {
  const url = pdfTabUrl(value)
  if (!url || url.protocol !== 'file:' || url.host ||
      url.pathname.startsWith('//') || /%(?:2f|5c)/i.test(url.pathname)) return
  url.search = url.hash = ''
  return url.href
}

export async function hasFileAccess() {
  return await chrome.extension.isAllowedFileSchemeAccess() &&
    await chrome.permissions.contains({origins:[fileOrigin]})
}
