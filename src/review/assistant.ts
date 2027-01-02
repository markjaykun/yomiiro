import { transaction } from '../library/database'
import { requireValid } from '../library/records'
import type { Catalog } from './catalog'
import { plan } from './export'
import type { Batch } from './batch'

export const assistants = [
  ['ChatGPT','https://chatgpt.com'],
  ['Claude','https://claude.ai'],
  ['Gemini','https://gemini.google.com'],
  ['Perplexity','https://www.perplexity.ai'],
] as const

// Only open a homepage. Never encode a prompt, a chat link or credentials.
export function homepage(value:unknown) {
  if (typeof value !== 'string' || value.length > 512 ||
      !/^https:\/\/[a-z0-9.-]+(:[0-9]+)?\/?$/i.test(value)) return
  const url = URL.parse(value)
  if (!url || !url.hostname.includes('.') || url.hostname.split('.').some(part =>
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return
  return url.origin
}

const preference = 'study.homepage'
export function preferredAssistant() {
  return transaction<string | undefined>(['device'],'readonly',(tx,done) => {
    const get = tx.objectStore('device').get(preference)
    get.onsuccess = () => done(homepage(get.result))
  })
}

export function rememberAssistant(origin:string) {
  requireValid(!origin || homepage(origin) === origin)
  return transaction<void>(['device'],'readwrite',(tx,done) => {
    const device = tx.objectStore('device')
    if (origin) device.put(origin,preference)
    else device.delete(preference)
    done()
  })
}

export function fresh(revision:string) {
  return transaction<boolean>(['meta'],'readonly',(tx,done) => {
    const get = tx.objectStore('meta').get('revision')
    get.onsuccess = () => done(get.result === revision)
  })
}

type Question = {
  prompt:string, language:string, explanationId?:string, paragraph?:boolean, instructions?:boolean, notes?:Set<string>, batch?:Batch
}

export function studyPrompt(c:Catalog, ids:Set<string>, question:Question) {
  const {prompt,language,paragraph,instructions,notes} = question
  requireValid(ids.size > 0 && !!prompt.trim() && prompt.length <= 8192 && language.length <= 128)
  const entries = c.entries.filter(e => ids.has(e.mark.id)).map(e => ({
    ...e, annotations:e.annotations.filter(note => notes?.has(note.id)),
  }))
  if (question.explanationId) requireValid(entries.length === 1 &&
    entries[0]!.learning.some(item => item.id === question.explanationId))
  return plan({...c,entries},ids,[],{
    format:'ai',scope:paragraph ? 'paragraph' : 'quote',radius:0,
    annotations:true,instructions,prompt,language,explanationId:question.explanationId,
    batch:question.batch && {id:question.batch.id,refs:new Map(question.batch.items.map(i => [i.id,i.ref]))},
  })
}
