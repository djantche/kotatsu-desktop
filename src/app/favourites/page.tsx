'use client'

import Link from 'next/link'
import { useState } from 'react'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Button, Empty, ErrorView, IconButton, Input, Modal, Page, Select, Spinner, Tabs, Toggle, useConfirm } from '@/components/ui'
import { call, useQuery } from '@/lib/api'

function Categories({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const confirm = useConfirm()
  const run = useAction()
  const categories = useQuery(() => call('categories.list'), [])
  const [title, setTitle] = useState('')
  const act = (action: () => Promise<unknown>) =>
    run(async () => {
      await action()
      categories.reload()
      onChange()
    })
  return (
    <Modal title="Catégories" onClose={onClose} wide>
      <div className="flex flex-col gap-2">
        {categories.data?.map((c, i) => (
          <div key={c.id} className="flex items-center gap-2">
            <Input
              className="min-w-0 flex-1"
              defaultValue={c.title}
              aria-label="Nom de la catégorie"
              onBlur={(e) => e.target.value !== c.title && act(() => call('categories.update', c.id, { title: e.target.value }))}
            />
            <span className="w-28 text-right text-xs text-muted">Suivre les sorties</span>
            <Toggle label="Suivre les sorties" checked={c.track} onChange={(track) => act(() => call('categories.update', c.id, { track }))} />
            <IconButton icon="up" label="Monter" disabled={i === 0} onClick={() => act(() => call('categories.move', c.id, -1))} />
            <IconButton icon="down" label="Descendre" disabled={i === categories.data!.length - 1} onClick={() => act(() => call('categories.move', c.id, 1))} />
            <IconButton
              icon="trash"
              label="Supprimer"
              onClick={async () => {
                if (await confirm({ title: `Supprimer « ${c.title} » ?`, message: 'Les mangas de cette catégorie en seront retirés.', confirm: 'Supprimer', danger: true }))
                  act(() => call('categories.remove', c.id))
              }}
            />
          </div>
        ))}
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            act(() => call('categories.create', title))
            setTitle('')
          }}
        >
          <Input className="min-w-0 flex-1" placeholder="Nouvelle catégorie" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit" icon="plus">
            Créer
          </Button>
        </form>
      </div>
    </Modal>
  )
}

export default function FavouritesPage() {
  const [category, setCategory] = useState(0)
  const [manage, setManage] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('added')
  const categories = useQuery(() => call('categories.list'), [], ['library'])
  const query = useQuery(() => call('favourites.list', category || null), [category], ['library'])

  const items = (query.data ?? []).filter((m) => m.title.toLowerCase().includes(search.trim().toLowerCase()))
  if (sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title, 'fr'))
  if (sort === 'new') items.sort((a, b) => b.newChapters - a.newChapters)
  if (sort === 'progress') items.sort((a, b) => b.percent - a.percent)
  if (sort === 'rating') items.sort((a, b) => b.rating - a.rating)

  return (
    <Page
      title="Favoris"
      subtitle="Vos séries, rangées à votre façon."
      actions={
        <>
          <Input placeholder="Filtrer" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select
            value={sort}
            onChange={setSort}
            options={[
              { value: 'added', label: 'Ajout récent' },
              { value: 'title', label: 'Titre' },
              { value: 'new', label: 'Nouveautés' },
              { value: 'progress', label: 'Progression' },
              { value: 'rating', label: 'Note' },
            ]}
          />
          <ViewSwitch />
          <IconButton icon="settings" label="Gérer les catégories" onClick={() => setManage(true)} />
        </>
      }
    >
      <div className="mb-8">
        <Tabs
          value={category}
          onChange={setCategory}
          options={[{ value: 0, label: 'Tout' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.title }))]}
        />
      </div>
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty icon="heart" title={search ? 'Aucun titre ne correspond' : 'Aucun favori ici'}>
          {!search && <Link href="/explore/" className="font-semibold text-accent">Parcourir les sources</Link>}
        </Empty>
      ) : (
        <MangaCollection items={items} showSource />
      )}
      {manage && (
        <Categories
          onClose={() => setManage(false)}
          onChange={() => {
            categories.reload()
            query.reload()
          }}
        />
      )}
    </Page>
  )
}
