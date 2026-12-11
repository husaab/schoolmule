'use client'

// The School Bells page's data. Every change reloads it; the devices are
// asked again every 10 seconds while the page is in view, so "Running" and
// "Offline" are never old news.

import { useCallback, useEffect, useRef, useState } from 'react'
import { getBellDevices, getBellsPage } from '@/services/bellService'
import type { BellDevice, BellsPage } from '@/services/types/bells'

const DEVICES_EVERY_MS = 10_000

export function useBells() {
  const [page, setPage] = useState<BellsPage | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  // The newest request wins: a slow older answer can't undo a newer one.
  const asked = useRef(0)

  const reload = useCallback(async () => {
    const mine = ++asked.current
    try {
      const next = await getBellsPage()
      if (mine !== asked.current) return
      setPage(next)
      setFailed(false)
    } catch {
      if (mine === asked.current) setFailed(true)
    }
  }, [])

  const reloadDevices = useCallback(async (): Promise<BellDevice[] | null> => {
    const mine = asked.current
    try {
      const devices = await getBellDevices()
      if (mine === asked.current) setPage((p) => p && { ...p, devices })
      return devices
    } catch {
      return null // the next one may work; the page keeps what it has
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(() => void reload(), 0)
    const timer = setInterval(() => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') void reloadDevices()
    }, DEVICES_EVERY_MS)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [reload, reloadDevices])

  return { page, failed, now, reload, reloadDevices }
}
