'use client'

import { useState } from 'react'
import type { MangaItem } from '../../../shared/types'
import { ImportDialog, RemoveDialog, type Scan } from '@/components/library'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Icon } from '@/components/icons'
import { Button, Empty, ErrorView, IconButton, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { t } from '../../../shared/i18n'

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
      title={t('On this PC')}
      subtitle={t('Your downloads, CBZ, CBR and ZIP archives and image folders.')}
      actions={
        <>
          <Button variant="primary" icon="folder" onClick={importFolder} disabled={scanning}>
            {t('Import a folder')}
          </Button>
          <Button icon="plus" onClick={importFiles}>
            {t('Import files')}
          </Button>
          <IconButton
            icon="refresh"
            label={t('Check files')}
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
      {scanning && <Spinner label={t('Looking for manga')} />}
      {missing.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-700 dark:text-amber-400">
          <Icon name="warning" />
          <span className="flex-1">
            {missing.length === 1 ? t('The files of “{title}” cannot be found.', { title: missing[0].title }) : t('The files of {n} manga cannot be found.', { n: missing.length })}{' '}{t('They may have been moved or renamed.')}
          </span>
          {missing.length === 1 && (
            <Button small onClick={() => setRemoving(missing[0])}>
              {t('Remove')}
            </Button>
          )}
        </div>
      )}
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="folder" title={t('No manga on this PC')}>
          <p>{t('Choose the folder where you keep your manga: series are detected automatically.')}</p>
        </Empty>
      ) : (
        <MangaCollection
          items={query.data}
          showSource
          menu={(manga) => [{ label: t('Remove…'), icon: 'trash', danger: true, onSelect: () => setRemoving(manga) }]}
        />
      )}
      {scan && <ImportDialog scan={scan} onClose={() => setScan(null)} onDone={query.reload} />}
      {removing && <RemoveDialog manga={removing} onClose={() => setRemoving(null)} onDone={query.reload} />}
    </Page>
  )
}
