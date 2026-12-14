import { describe, expect, it } from 'vitest'
import { copy, translate, uiLocale } from '../src/copy'

const placeholders = (text: string) => Array.from(text.matchAll(/\{(\w+)\}/g), match => match[1]).sort()

describe('extension copy', () => {
  it.each(Object.entries(copy))('has equivalent EN/JA keys and placeholders for %s', (key, entry) => {
    expect(Object.keys(entry).sort()).toEqual(['en','ja'])
    expect(entry.ja).toMatch(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u)
    for (const en of typeof entry.en === 'string' ? [entry.en] : [entry.en.one,entry.en.other]) {
      expect(placeholders(entry.ja)).toEqual(placeholders(en))
      expect(en.trim()).not.toBe('')
      expect(entry.ja, key).not.toBe(en)
    }
  })

  it.each([
    ['resultCount','1 result was found.','3 results were found.','1 件','3 件'],
    ['selectedCount','1 item is selected.','3 items are selected.','1 件を選択中','3 件を選択中'],
    ['eligibleReviewCount','1 highlight is eligible for review.','3 highlights are eligible for review.',
      '復習できるハイライト：1 件','復習できるハイライト：3 件'],
    ['passageCount','This page has 1 passage.','This page has 3 passages.','ハイライト（1 件）','ハイライト（3 件）'],
    ['confirmMovingPassageNotes','1 annotated passage will be replaced. Move its notes to the document?',
      '3 annotated passages will be replaced. Move their notes to the document?',
      '1 件のメモ付きハイライトを置き換え、メモを文書に移しますか？','3 件のメモ付きハイライトを置き換え、メモを文書に移しますか？'],
  ] as const)('renders singular and plural English for %s without changing Japanese', (key, one, many, jaOne, jaMany) => {
    expect(translate('en',key,{count:1})).toBe(one)
    expect(translate('en',key,{count:3})).toBe(many)
    expect(translate('ja',key,{count:1})).toBe(jaOne)
    expect(translate('ja',key,{count:3})).toBe(jaMany)
  })

  it('uses the plural for zero and keeps independent export counts grammatical', () => {
    expect(translate('en','selectedCount',{count:0})).toBe('0 items are selected.')
    expect(translate('en','exportSummary',{count:2,tokens:1})).toBe('The export contains 2 items. The estimated token count is 1.')
    expect(translate('en','exportSummary',{count:1,tokens:2})).toBe('The export contains 1 item. The estimated token count is 2.')
  })

  it('lets each locale set word order and preserves literal values', () => {
    expect(translate('en','pagePosition',{ current:2,total:8 })).toBe('Page 2 of 8')
    expect(translate('ja','pagePosition',{ current:2,total:8 })).toBe('8 ページ中 2 ページ')
    expect(translate('ja','savedAsTag',{ name:'Mixed 日本語 $& {name}' })).toBe('Mixed 日本語 $& {name} として保存しました。')
    expect(uiLocale('ja-JP')).toBe('ja')
    expect(uiLocale('fr-FR')).toBe('en')
  })
})
