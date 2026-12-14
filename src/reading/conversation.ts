// null means a known chat host without a supported stable thread route.
export function conversation(value: string) {
  const url = new URL(value)
  const routes: Record<string, RegExp> = {
    'chatgpt.com': /^\/(?:g\/[\w-]+\/)?c\/[\w-]+\/?$/,
    'claude.ai': /^\/chat\/[\w-]+\/?$/,
    'gemini.google.com': /^\/(?:u\/\d+\/)?app\/[\w-]+\/?$/,
  }
  if (!Object.hasOwn(routes,url.hostname)) return undefined
  if (url.protocol !== 'https:' || url.port || !routes[url.hostname]!.test(url.pathname)) return null
  return url.origin + url.pathname.replace(/\/$/,'')
}

export function threadRoot() {
  const roots = document.querySelectorAll('main,[role="main"]')
  if (roots.length !== 1 || !(roots[0] instanceof HTMLElement)) throw Error('No unique thread')
  return roots[0]
}
