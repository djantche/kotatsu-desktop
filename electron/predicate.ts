/**
 * Les filtres de requêtes des parsers sont du JavaScript, mais l'application Android n'en comprend
 * qu'une forme : des `url.includes('…')` combinés par && et ||. Même règle ici, sans rien exécuter.
 */
export function matchesFilterScript(script: string | null | undefined, url: string): boolean {
  if (!script?.trim()) return true
  const index = script.lastIndexOf('return')
  if (index === -1) return true
  const expression = script.slice(index + 6).trim().replace(/;[\s\S]*$/, '').trim()
  if (!expression) return true
  return expression.split('||').some((clause) => {
    const terms = clause.split('&&').map((t) => t.trim()).filter(Boolean)
    return terms.every((term) => {
      const match = /url\.includes\(\s*(['"])(.*?)\1\s*\)/.exec(term)
      return match !== null && url.includes(match[2])
    })
  })
}
