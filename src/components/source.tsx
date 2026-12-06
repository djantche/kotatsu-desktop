'use client'

import { useEffect, useState } from 'react'
import type { Source } from '../../shared/types'
import { call } from '@/lib/api'
import { faviconSrc } from '@/lib/format'
import { t } from '../../shared/i18n'

let titles: Promise<Map<string, string>> | null = null

/** Traduit l'identifiant d'une source (MANGADEX) en son nom (MangaDex). */
export function useSourceTitle(): (name: string) => string {
  const [map, setMap] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    titles ??= call('sources.list').then((list) => new Map(list.map((s) => [s.name, s.title])))
    titles.then(setMap, () => (titles = null))
  }, [])
  return (name) => (name === 'LOCAL' ? t('On this PC') : (map.get(name) ?? name))
}

/** Initiale colorée, remplacée par l'icône du site quand on la demande. */
export function SourceIcon({ source, favicon, small }: { source: Pick<Source, 'name' | 'title'>; favicon?: boolean; small?: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const hue = [...source.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-extrabold ${
        small ? 'size-7 rounded-lg text-xs' : 'size-11 rounded-xl text-base'
      }`}
      style={{ background: `hsl(${hue} 55% 55% / 0.16)`, color: `hsl(${hue} 55% 50%)` }}
    >
      {!loaded && source.title.charAt(0).toUpperCase()}
      {favicon && (
        <img
          src={faviconSrc(source.name)}
          alt=""
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={(e) => (e.currentTarget.style.display = 'none')}
          className={`absolute inset-0 size-full object-contain p-1.5 ${loaded ? '' : 'opacity-0'}`}
        />
      )}
    </span>
  )
}
