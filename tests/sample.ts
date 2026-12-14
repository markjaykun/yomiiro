import { validate } from '../src/library/graph'

export const key = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
export function sample() {
  const document = key(1)
  const highlight = key(3)
  return validate([
    { type: 'document', kind: 'web', identity: 'a'.repeat(64), title: 'Synthetic 読み色' },
    { type: 'tag', name: 'Question', color: '#992233', archived: false, order: 0,
      description: '', instruction: 'Explain' },
    { type: 'highlight', document, tag: key(2), status: 'reviewing' },
    { type: 'segment', highlight, quote: '例 📚', prefix: '', suffix: '',
      start: 0, end: 4, ordinal: 0, version: 1, detached: false },
    { type: 'note', document, highlight, text: 'Private canary' },
    { type: 'note', document, text: 'Document canary' },
    { type: 'snapshot', document, complete: true, blocks: [{ kind: 'paragraph', text: '例 📚' }] },
    { type: 'collection', name: 'Reading' },
    { type: 'membership', collection: key(8), document },
    { type: 'prompt', name: 'Tutor', instruction: 'Review' },
    { type: 'preferences', language: 'ja', responseLanguage: 'en', guidance: '',
      theme: 'system', shortcuts: [] },
  ].map((row, i) => ({ ...row, id: key(i + 1), created: 1, updated: 1, revision: 0 })))
}
