'use client'

import { useState } from 'react'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction, useSettings, useToast } from '@/components/shell'
import { Button, Empty, ErrorView, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { t } from '../../../shared/i18n'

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
        if (!count) toast(t('Not enough reading or sources yet to suggest anything.'))
        query.reload()
      } finally {
        setBusy(false)
      }
    })
  return (
    <Page
      title={t('For you')}
      subtitle={t('Chosen from the genres you read. Computed on your PC.')}
      actions={
        settings.suggestionsEnabled && (
          <>
            <Button variant="primary" icon="refresh" disabled={busy} onClick={refresh}>
              {busy ? t('Searching…') : t('Refresh')}
            </Button>
            <ViewSwitch />
          </>
        )
      }
    >
      {!settings.suggestionsEnabled ? (
        <Empty icon="sparkles" title={t('Suggestions are disabled')}>
          <p>{t('Once enabled, your sources are queried with your favourite genres.')}</p>
          <Button variant="primary" onClick={() => update({ suggestionsEnabled: true })}>
            {t('Enable')}
          </Button>
        </Empty>
      ) : query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="sparkles" title={t('No suggestions yet')}>
          <p>{t('Run a refresh.')}</p>
        </Empty>
      ) : (
        <MangaCollection items={query.data} showSource />
      )}
    </Page>
  )
}
