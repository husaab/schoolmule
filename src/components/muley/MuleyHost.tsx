'use client'
// Muley's panel, over every signed-in page. The Ask Muley button that opens it
// sits in each page's title row (AskMuley). Mounted once, in UserShell. It
// appears only when the server says Muley is switched on for this school and
// this person's view, and never on sign-in pages, for students, or in an
// admin's preview.

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import MuleyPanel, { MuleyPresence } from './MuleyPanel'
import { useMuleyStore } from '@/store/useMuleyStore'
import { useUserStore } from '@/store/useUserStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { useCornerStore } from '@/store/useCornerStore'
import { useMuleyVisible } from '@/hooks/useMuleyVisible'
import { findTarget } from '@/components/tours/findTarget'

export default function MuleyHost() {
  const pathname = usePathname() || '/'
  // The tab a class page is on (?tab=grades&sub=report-comments). Mounted with ssr: false, so this never renders on the server.
  const search = useSearchParams()?.toString() || ''
  const user = useUserStore((s) => s.user)
  const hydrated = useUserStore((s) => s.hasHydrated)
  const previewing = useImpersonationStore((s) => Boolean(s.session))
  const open = useMuleyStore((s) => s.open)
  const config = useMuleyStore((s) => s.config)

  const owner = hydrated && user.id && user.role ? `${user.id}:${user.role}` : null

  useEffect(() => {
    // Until the signed-in person is read back from storage, there is no one to
    // claim the panel for: claiming "nobody" then would wipe it after a reload.
    if (!hydrated) return
    const store = useMuleyStore.getState()
    store.claim(owner)
    // Students never get Muley: their account isn't asked about it at all.
    if (owner && !previewing && !owner.endsWith(':STUDENT')) void store.loadConfig()
  }, [hydrated, owner, previewing])

  const visible = useMuleyVisible()

  // Close it where it doesn't belong (a sign-in page, switched off). Before
  // the server has answered, it isn't known yet, so a reload keeps it open.
  useEffect(() => {
    if (open && !visible && config.status === 'ready') useMuleyStore.getState().setOpen(false)
  }, [visible, open, config.status])

  // Open when the page was reloaded: bring the conversation back once Muley shows.
  useEffect(() => {
    if (!visible) return
    const store = useMuleyStore.getState()
    if (store.open) store.setOpen(true)
  }, [visible])

  // What sits along the bottom keeps clear of the open panel (MuleyPanel says where it is); closed, there is nothing in the way.
  useEffect(() => {
    if (!open || !visible) useCornerStore.getState().setMuley(null)
  }, [open, visible])

  if (!visible) return null

  const firstName = (user.fullName || user.username || '').trim().split(/\s+/)[0] || null
  const close = () => {
    useMuleyStore.getState().setOpen(false)
    // Back to the button that is showing: the title row's, or the phone bar's.
    requestAnimationFrame(() => findTarget('muley.launcher')?.focus())
  }

  return (
    <MuleyPresence open={open}>
      <MuleyPanel key="muley-panel" pathname={pathname} search={search} firstName={firstName} onClose={close} />
    </MuleyPresence>
  )
}
