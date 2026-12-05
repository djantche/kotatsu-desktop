'use client'

import { useState } from 'react'
import type { MangaItem } from '../../../shared/types'
import { ImportDialog, RemoveDialog, type Scan } from '@/components/library'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Icon } from '@/components/icons'
import { Button, Empty, ErrorView, IconButton, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'

export default function LocalPage() {
  const run = useAction()
  const query = useQuery(() => call('local.list'), [], ['library'])
  const [checking, setChecking] = useState(false)
  const missing = query.data?.filter((m) => m.missing) ?? []
  const [scan, setScan] = useState<Scan | null>(null)
  const [scanning, setScanning] = useState(false)
  const [removing, setRemoving] = useState<MangaItem | null>(null)

  const importFolder = async () => {
    setScanning(true)
    await run(async () => setScan(await call('local.scan')))
    setScanning(false)
  }
  const importFiles = () =>
    run(async () => {
      if (await call('local.import')) query.reload()
    })

  return (
    <Page
      title="Sur ce PC"
      subtitle="Vos téléchargements, archives CBZ, CBR, ZIP et dossiers d’images."
      actions={
        <>
          <Button variant="primary" icon="folder" onClick={importFolder} disabled={scanning}>
            Importer un dossier
          </Button>
          <Button icon="plus" onClick={importFiles}>
            Importer des fichiers
          </Button>
          <IconButton
            icon="refresh"
            label="Vérifier les fichiers"
            className={checking ? 'animate-spin' : ''}
            disabled={checking}
            onClick={async () => {
              setChecking(true)
              await run(async () => {
                const r = await call('library.sync')
                query.reload()
                return r
              })
              setChecking(false)
            }}
          />
          <ViewSwitch />
        </>
      }
    >
      {scanning && <Spinner label="Recherche des mangas" />}
      {missing.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-700 dark:text-amber-400">
          <Icon name="warning" />
          <span className="flex-1">
            {missing.length === 1 ? `Les fichiers de « ${missing[0].title} » sont introuvables.` : `Les fichiers de ${missing.length} mangas sont introuvables.`} Ils ont
            peut-être été déplacés ou renommés.
          </span>
          {missing.length === 1 && (
            <Button small onClick={() => setRemoving(missing[0])}>
              Retirer
            </Button>
          )}
        </div>
      )}
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="folder" title="Aucun manga sur ce PC">
          <p>Choisissez le dossier où vous rangez vos mangas : les séries sont repérées toutes seules.</p>
        </Empty>
      ) : (
        <MangaCollection
          items={query.data}
          showSource
          menu={(manga) => [{ label: 'Retirer…', icon: 'trash', danger: true, onSelect: () => setRemoving(manga) }]}
        />
      )}
      {scan && <ImportDialog scan={scan} onClose={() => setScan(null)} onDone={query.reload} />}
      {removing && <RemoveDialog manga={removing} onClose={() => setRemoving(null)} onDone={query.reload} />}
    </Page>
  )
}
