// Only complete, bounded snapshots of synthetic candidate blocks qualify.
export const maxBlocks = 256
export const maxUnits = 4096

export async function probe(challenge: string, blocks: readonly string[]) {
  if (
    !blocks.length ||
    blocks.length > maxBlocks ||
    blocks.some((block) => !block.trim() || block.length > maxUnits)
  )
    return []
  return Promise.all(
    blocks.map(async (block) => {
      const data = new TextEncoder().encode(JSON.stringify([challenge, block]))
      const digest = await crypto.subtle.digest('SHA-256', data)
      return Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('')
    }),
  )
}

export function locate(
  expected: string,
  candidates: readonly string[],
  complete: boolean,
) {
  if (
    !complete ||
    !/^[a-f0-9]{64}$/.test(expected) ||
    candidates.length > maxBlocks
  )
    return null
  const index = candidates.indexOf(expected)
  return index >= 0 && candidates.lastIndexOf(expected) === index ? index : null
}

export type Scope = {
  tab: number
  frame: number
  document: string
  route: string
  epoch: number
}

// Compare browser metadata and route generations again after asynchronous work.
export function current(start: Scope, now: Scope, allowed: boolean) {
  return (
    allowed &&
    start.tab === now.tab &&
    start.frame === now.frame &&
    start.document === now.document &&
    start.route === now.route &&
    start.epoch === now.epoch
  )
}
