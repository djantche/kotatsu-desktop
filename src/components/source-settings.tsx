'use client'

import { useState } from 'react'
import { call, useQuery } from '@/lib/api'
import { useAction } from './shell'
import { Button, Input, Modal, Select, Spinner, Toggle } from './ui'
import { t, tx } from '../../shared/i18n'

const NAMES: Record<string, string> = {
  domain: 'Domain (mirror)',
  user_agent: 'User-Agent',
  show_suspicious: 'Show suspicious content',
  split_translations: 'Split by translation',
  img_server: 'Image server',
}

export function SourceSettings({ name, onClose }: { name: string; onClose: () => void }) {
  const run = useAction()
  const info = useQuery(() => call('source.info', name), [name])
  const auth = useQuery(() => call('source.auth', name), [name])
  const [waiting, setWaiting] = useState(false)

  const set = (key: string, value: string | boolean) =>
    run(async () => {
      await call('source.setConfig', name, key, value)
      info.reload()
    })

  return (
    <Modal title={t('Source settings')} onClose={onClose}>
      {!info.data ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-5">
          {info.data.config.map((item) => (
            <div key={item.key} className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-muted">{tx(NAMES[item.key] ?? item.key)}</span>
              {item.type === 'boolean' ? (
                <Toggle label={tx(NAMES[item.key] ?? item.key)} checked={item.value === true} onChange={(v) => set(item.key, v)} />
              ) : item.type === 'domain' ? (
                <Select
                  value={String(item.value)}
                  onChange={(v) => set(item.key, v)}
                  options={[...new Set([String(item.value), ...(item.options as string[])])].map((d) => ({ value: d, label: d }))}
                />
              ) : item.type === 'select' ? (
                <Select value={String(item.value)} onChange={(v) => set(item.key, v)} options={item.options as { value: string; label: string }[]} />
              ) : (
                <Input defaultValue={String(item.value)} onBlur={(e) => e.target.value !== item.value && set(item.key, e.target.value)} />
              )}
            </div>
          ))}
          {auth.data?.supported && (
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold">
                {auth.data.authorized ? t('Signed in: {name}', { name: auth.data.username ?? t('yes') }) : t('Not signed in')}
              </span>
              <Button
                disabled={waiting}
                onClick={() =>
                  run(async () => {
                    setWaiting(true)
                    try {
                      auth.setData(await call('source.login', name))
                    } finally {
                      setWaiting(false)
                    }
                  })
                }
              >
                {waiting ? t('Close the window once signed in') : t('Sign in')}
              </Button>
            </div>
          )}
          <Button
            variant="danger"
            onClick={() =>
              run(async () => {
                await call('source.clearCookies', name)
                auth.reload()
              }, t('Cookies deleted'))
            }
          >
            {t('Delete the cookies of this source')}
          </Button>
        </div>
      )}
    </Modal>
  )
}
