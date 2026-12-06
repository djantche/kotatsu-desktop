// Translations. The key is the English sentence, so English is the natural fallback; fr.ts holds the French
// catalogue, and the compiler refuses any key it does not contain.
import { FR } from './fr.ts'

export type Locale = 'en' | 'fr'
export type Language = 'system' | Locale
export type Message = keyof typeof FR
type Params = Record<string, string | number>

let locale: Locale = 'en'

/** The first supported language in the order of preference of the system; English otherwise. */
export function resolveLocale(language: Language, preferred: readonly string[]): Locale {
  if (language !== 'system') return language
  for (const code of preferred) {
    const base = code.toLowerCase().split(/[-_]/)[0]
    if (base === 'fr' || base === 'en') return base
  }
  return 'en'
}

export function setLocale(next: Locale): void {
  locale = next
}

export const getLocale = (): Locale => locale

/** "Read|past" distinguishes two meanings of one English word: the part after "|" is never shown. */
export function t(message: Message, params?: Params): string {
  const text: string = locale === 'fr' ? FR[message] : message.split('|')[0]
  return params ? text.replace(/\{(\w+)\}/g, (found, name) => (name in params ? String(params[name]) : found)) : text
}

/** Translates a value only when it is a known message (key caps, labels coming from data). */
export const tx = (value: string): string => (Object.hasOwn(FR, value) ? t(value as Message) : value)

let rules: { locale: Locale; value: Intl.PluralRules } | null = null

/** Singular or plural according to the language ("0 chapitre" in French, "0 chapters" in English). */
export function tn(count: number, one: Message, other: Message, params?: Params): string {
  if (rules?.locale !== locale) rules = { locale, value: new Intl.PluralRules(locale) }
  return t(rules.value.select(count) === 'one' ? one : other, { n: count, ...params })
}
