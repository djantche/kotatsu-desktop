// Forme des pages, connue en chargeant l'image : aucune source ne l'annonce.

const known = new Map<string, boolean>()
const loading = new Map<string, Promise<void>>()

/** Plus large que haute ; indéfini tant que la page n'a pas été mesurée. */
export const isWide = (src: string): boolean | undefined => known.get(src)

export function measure(src: string): Promise<void> {
  if (known.has(src)) return Promise.resolve()
  let pending = loading.get(src)
  if (!pending) {
    pending = new Promise((resolve) => {
      const image = new Image()
      const done = (wide: boolean) => {
        known.set(src, wide)
        loading.delete(src)
        resolve()
      }
      image.onload = () => done(image.naturalWidth > image.naturalHeight)
      // Une page illisible ne doit pas retenir l'affichage
      image.onerror = () => done(false)
      image.src = src
    })
    loading.set(src, pending)
  }
  return pending
}
