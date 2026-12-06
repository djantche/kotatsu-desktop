// Découpage d'un chapitre en vues : une page, ou deux côte à côte en double page.

/**
 * En double page, une page plus large que haute (une double page d'origine, une illustration couchée)
 * s'affiche seule ; les paires reprennent à la page suivante. `wide` contient les rangs de ces pages.
 */
export function spreadsOf(count: number, double: boolean, singleCover: boolean, wide: ReadonlySet<number> = new Set()): number[][] {
  const spreads: number[][] = []
  for (let i = 0; i < count; ) {
    const alone = !double || (singleCover && i === 0) || i + 1 >= count || wide.has(i) || wide.has(i + 1)
    spreads.push(alone ? [i] : [i, i + 1])
    i += alone ? 1 : 2
  }
  return spreads
}
