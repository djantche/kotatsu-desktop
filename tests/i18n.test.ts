import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FR } from '../shared/fr.ts'
import { resolveLocale, setLocale, t, tn, tx } from '../shared/i18n.ts'

test('the first supported language of the computer wins, English otherwise', () => {
  assert.equal(resolveLocale('system', ['fr-FR', 'en-US']), 'fr')
  assert.equal(resolveLocale('system', ['de-DE', 'fr_BE.UTF-8']), 'fr')
  assert.equal(resolveLocale('system', ['en-GB', 'fr-FR']), 'en')
  assert.equal(resolveLocale('system', ['de-DE', 'ja']), 'en')
  assert.equal(resolveLocale('system', []), 'en')
  assert.equal(resolveLocale('fr', ['en-US']), 'fr')
  assert.equal(resolveLocale('en', ['fr-FR']), 'en')
})

test('translation, parameters, context suffix and plurals', () => {
  setLocale('en')
  assert.equal(t('Chapter {n}', { n: 3 }), 'Chapter 3')
  assert.equal(t('Imported|category'), 'Imported')
  assert.equal(tn(1, '{n} chapter', '{n} chapters'), '1 chapter')
  assert.equal(tn(0, '{n} chapter', '{n} chapters'), '0 chapters')
  setLocale('fr')
  assert.equal(t('Chapter {n}', { n: 3 }), 'Chapitre 3')
  assert.equal(tn(0, '{n} chapter', '{n} chapters'), '0 chapitre')
  assert.equal(tn(2, '{n} chapter', '{n} chapters'), '2 chapitres')
  assert.equal(tx('not in the catalogue'), 'not in the catalogue')
  setLocale('en')
})

test('both languages use the same parameters', () => {
  const names = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join()
  for (const [english, french] of Object.entries(FR)) {
    assert.equal(names(french), names(english.split('|')[0]), english)
    assert.notEqual(french.trim(), '', english)
  }
})
