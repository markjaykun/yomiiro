import { locate, maxBlocks, maxUnits, probe } from './match'

// Generated prose only. Production capture needs separate visibility and
// document authorization checks before any text can be considered.
function rangeAt(block: Element, start: number, end: number) {
  const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let offset = 0
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const next = offset + node.textContent!.length
    if (offset <= start && start < next) range.setStart(node, start - offset)
    if (offset < end && end <= next) {
      range.setEnd(node, end - offset)
      return range
    }
    offset = next
  }
  return null
}

export async function checkMovedRange() {
  const article = document.createElement('article')
  const prefix = '第17節 🟦 '
  const quote = '読み色 and learning'
  const original = prefix + quote + '。'
  const challenge = crypto.randomUUID()
  const [expected] = await probe(challenge, [original])
  if (!expected) return false

  for (let i = 0; i < maxBlocks; i++) {
    const p = document.createElement('p')
    p.textContent = '第' + i + '節 🟦 ' + '読み色 and learning。'.repeat(30)
    article.append(p)
  }
  const moved = article.children[203]!
  const emphasis = document.createElement('em')
  emphasis.textContent = '色 and '
  moved.replaceChildren(prefix + '読み', emphasis, 'learning。')

  const find = async () => {
    // Never hash a truncated subset just because the first page matches.
    if (article.childElementCount > maxBlocks) return null
    const texts = Array.from(article.children, (p) => p.textContent)
    return locate(expected, await probe(challenge, texts), true)
  }
  const index = await find()
  if (index !== 203) return false
  const range = rangeAt(article.children[index]!, prefix.length, prefix.length + quote.length)
  if (range?.toString() !== quote) return false

  article.children[17]!.textContent = original
  if ((await find()) !== null) return false
  article.children[17]!.textContent = '質問'
  moved.textContent = original + ' edited'
  if ((await find()) !== null) return false

  moved.textContent = original
  article.children[18]!.textContent = '例'.repeat(maxUnits)
  if ((await find()) !== index) return false
  article.children[18]!.append('例')
  if ((await find()) !== null) return false
  article.children[18]!.textContent = '質問'

  // A unique-looking result in the first 256 messages is unsafe if a
  // virtualized chat contains the same text beyond the budget.
  for (let i = maxBlocks; i < 10_000; i++) {
    const message = document.createElement('p')
    message.textContent = i === 9999 ? original : '質問'
    article.append(message)
  }
  return (await find()) === null
}
