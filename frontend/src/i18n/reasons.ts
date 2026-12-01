import { translated } from '../format'
import type { RuleField } from '../types'
import { currentLang, t } from '.'

/** Pole reguły w bieżącym języku. */
export const RULE_FIELD: Record<RuleField, string> = translated(['counterparty', 'description', 'title', 'counterparty_account'] as const, (k) => t(`ruleField.${k}`))

/** Pola reguły tak, jak zapisuje je serwer w uzasadnieniach podpowiedzi (po polsku). */
const FIELD_PL: Record<string, 'counterparty' | 'description' | 'title' | 'counterparty_account'> = {
  kontrahent: 'counterparty',
  opis: 'description',
  tytuł: 'title',
  'nr rachunku': 'counterparty_account',
}

/** Uzasadnienie podpowiedzi kategorii (z serwera lub z przeglądu importu) w bieżącym języku.
 * Wewnętrznie aplikacja porównuje polskie teksty, więc tłumaczymy dopiero przy wyświetlaniu. */
export function reasonLabel(reason: string): string {
  if (currentLang() === 'pl') return reason
  if (reason === 'Twój wybór') return t('reason.mine')
  if (reason === 'jak inne z tego źródła') return t('reason.sameSource')
  if (reason === 'podobne wcześniejsze transakcje') return t('reason.similar')
  const rule = /^(reguła|zapamiętane): (kontrahent|opis|tytuł|nr rachunku) „(.*)”$/.exec(reason)
  if (rule) {
    const field = t(`ruleField.${FIELD_PL[rule[2]]}`)
    return t(rule[1] === 'reguła' ? 'reason.rule' : 'reason.learned', { field, pattern: rule[3] })
  }
  const own = /^(na Twój rachunek|z Twojego rachunku): (.*)$/.exec(reason)
  if (own) return t(own[1] === 'na Twój rachunek' ? 'reason.toOwn' : 'reason.fromOwn', { name: own[2] })
  return reason
}
