'use client'

import { useState } from 'react'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction, useSettings, useToast } from '@/components/shell'
import { Button, Empty, ErrorView, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'

export default function SuggestionsPage() {
  const { settings, update } = useSettings()
  const run = useAction()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const query = useQuery(() => call('suggestions.list'), [])
  const refresh = () =>
    run(async () => {
      setBusy(true)
      try {
        const count = await call('suggestions.refresh')
        if (!count) toast('Pas encore assez de lectures ou de sources pour suggérer quelque chose.')
        query.reload()
      } finally {
        setBusy(false)
      }
    })
  return (
    <Page
      title="Pour vous"
      subtitle="Choisi d’après les genres que vous lisez. Calculé sur votre PC."
      actions={
        settings.suggestionsEnabled && (
          <>
            <Button variant="primary" icon="refresh" disabled={busy} onClick={refresh}>
              {busy ? 'Recherche…' : 'Actualiser'}
            </Button>
            <ViewSwitch />
          </>
        )
      }
    >
      {!settings.suggestionsEnabled ? (
        <Empty icon="sparkles" title="Les suggestions sont désactivées">
          <p>Une fois activées, vos sources sont interrogées avec vos genres favoris.</p>
          <Button variant="primary" onClick={() => update({ suggestionsEnabled: true })}>
            Activer
          </Button>
        </Empty>
      ) : query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="sparkles" title="Aucune suggestion pour l’instant">
          <p>Lancez une actualisation.</p>
        </Empty>
      ) : (
        <MangaCollection items={query.data} showSource />
      )}
    </Page>
  )
}
