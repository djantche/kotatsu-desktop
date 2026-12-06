'use client'

export interface Lens {
  x: number
  y: number
  image: HTMLImageElement
}

/**
 * Loupe : une seconde copie de la page survolée, agrandie autour du pointeur. Elle reprend l'ajustement
 * de l'image d'origine (marges comprises) et sa rotation, si bien que le point visé reste au centre.
 */
export function Loupe({ lens, size, zoom, rotation, filter }: { lens: Lens; size: number; zoom: number; rotation: number; filter: string }) {
  const { image } = lens
  if (!image.isConnected) return null
  const box = image.getBoundingClientRect()
  const sideways = rotation === 90 || rotation === 270
  const width = sideways ? box.height : box.width
  const height = sideways ? box.width : box.height
  const dx = lens.x - (box.left + box.width / 2)
  const dy = lens.y - (box.top + box.height / 2)
  // Position du pointeur dans l'image avant rotation
  const [localX, localY] = rotation === 90 ? [dy, -dx] : rotation === 180 ? [-dx, -dy] : rotation === 270 ? [-dy, dx] : [dx, dy]
  const x = (localX + width / 2) * zoom
  const y = (localY + height / 2) * zoom
  const radius = size / 2
  return (
    <div
      className="pointer-events-none fixed z-30 overflow-hidden rounded-[32px] border-[3px] border-white/90 bg-black shadow-2xl"
      style={{ left: lens.x - radius, top: lens.y - radius, width: size, height: size, filter }}
    >
      <img
        src={image.currentSrc || image.src}
        alt=""
        draggable={false}
        style={{
          position: 'absolute',
          maxWidth: 'none',
          left: radius - 3 - x,
          top: radius - 3 - y,
          width: width * zoom,
          height: height * zoom,
          objectFit: getComputedStyle(image).objectFit as 'contain',
          transformOrigin: `${x}px ${y}px`,
          transform: `rotate(${rotation}deg)`,
        }}
      />
    </div>
  )
}
