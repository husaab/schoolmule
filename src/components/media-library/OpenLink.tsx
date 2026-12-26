// Opens a copied link: goes to the folder or file when the person may see it,
// and otherwise says only that they can't.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { LockClosedIcon, PhotoIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { openedPath, readMediaLink } from '@/lib/media/links'
import { ApiError, isApiError } from '@/services/apiClient'
import { enterMediaLink, lookAtMediaLink, unhideSharedMedia } from '@/services/mediaLibraryService'
import { useMediaLibraryStore } from '@/store/useMediaLibraryStore'

const refused = (err: unknown) => isApiError(err) && (err.status === 403 || err.status === 404)

export default function OpenLink() {
  const router = useRouter()
  const params = useSearchParams()
  const [state, setState] = useState<'opening' | 'closed' | 'failed'>('opening')

  const open = useCallback(async () => {
    const link = readMediaLink((key) => params.get(key))
    try {
      if (!link) throw new ApiError('No link', { status: 404 })
      const at = await lookAtMediaLink(link).catch((err) => { if (refused(err)) return enterMediaLink(link); throw err })
      // Taken off their own list before: it has to be there to be shown.
      if (at.itemId && !at.folderId && !at.atTop) await unhideSharedMedia([at.itemId]).catch(() => {})
      await useMediaLibraryStore.getState().load(true)
      router.replace(openedPath(at))
    } catch (err) {
      setState(refused(err) ? 'closed' : 'failed')
    }
  }, [params, router])
  useEffect(() => { queueMicrotask(() => void open()) }, [open])

  if (state === 'opening') return <div className="flex justify-center py-24" role="status" aria-label="Opening the link"><Spinner size="lg" /></div>
  if (state === 'failed') {
    return <EmptyState icon={PhotoIcon} title="The link couldn’t be opened" description="Check your connection and try again." action={<Button type="button" variant="secondary" onClick={() => { setState('opening'); void open() }}>Try again</Button>} />
  }
  return (
    <EmptyState
      icon={LockClosedIcon} title="You don’t have access to this" description="Ask a school admin."
      action={<Button type="button" variant="secondary" onClick={() => router.push('/dashboard')}>Go to the dashboard</Button>}
    />
  )
}
