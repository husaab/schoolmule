'use client'

// Parent portal → Photos: albums the school shared with this parent's children,
// newest first, following the child switcher; ?album= opens one. Thumbnails in
// the list, the screen copy when a photo is opened, a video only on Play.

import React, { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import AlbumPage from '@/components/albums/AlbumPage'
import AlbumCards from '@/components/albums/AlbumCards'
import ParentPageShell from '@/components/parent/ParentPageShell'
import { PARENT_PHOTOS_PATH, useParentAlbumsStore } from '@/store/useParentAlbumsStore'
import { useUserStore } from '@/store/useUserStore'

function Photos() {
  const albumId = useSearchParams()?.get('album') || null
  const router = useRouter()
  const userId = useUserStore((s) => s.user.id)
  const load = useParentAlbumsStore((s) => s.load)
  useEffect(() => { if (userId) void load(true) }, [userId, load, albumId])

  return albumId
    ? <AlbumPage key={albumId} albumId={albumId} onBack={() => router.push(PARENT_PHOTOS_PATH)} />
    : <AlbumCards onOpen={(id) => { router.push(`${PARENT_PHOTOS_PATH}?album=${id}`); window.scrollTo(0, 0) }} />
}

export default function ParentPhotosPage() {
  return (
    <ParentPageShell title="Photos" subtitle="Photos and videos your school shared with you.">
      <Suspense fallback={null}><Photos /></Suspense>
    </ParentPageShell>
  )
}
