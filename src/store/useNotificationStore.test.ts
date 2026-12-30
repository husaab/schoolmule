import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'
import { useNotificationStore } from './useNotificationStore'

const say = (message: string, type: 'success' | 'error' | 'info' = 'error') => useNotificationStore.getState().showNotification(message, type)
const shown = () => { const { isOpen, message, type } = useNotificationStore.getState(); return isOpen ? { message, type } : null }

describe('the notice that a school is read-only', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Clear of the last test's ten seconds.
    vi.advanceTimersByTime(60_000)
    vi.setSystemTime(Date.now() + 60_000)
    useNotificationStore.getState().closeNotification()
  })
  afterEach(() => { vi.useRealTimers() })

  it('shows once while it is on screen, and again for a save after that', () => {
    say(READ_ONLY_MESSAGE, 'info')
    expect(shown()).toEqual({ message: READ_ONLY_MESSAGE, type: 'info' })
    useNotificationStore.getState().closeNotification()
    for (const again of [READ_ONLY_MESSAGE, `Couldn't save the note: ${READ_ONLY_MESSAGE}`]) {
      vi.advanceTimersByTime(1_500)
      say(again)
      expect(shown(), again).toBeNull()
    }
    vi.advanceTimersByTime(1_000)
    say(READ_ONLY_MESSAGE)
    // Something to know, not something they broke: never red.
    expect(shown()).toEqual({ message: READ_ONLY_MESSAGE, type: 'info' })
  })

  it('every other notice shows each time', () => {
    say(READ_ONLY_MESSAGE)
    for (let i = 0; i < 2; i++) {
      say('Something went wrong')
      expect(shown()).toEqual({ message: 'Something went wrong', type: 'error' })
      useNotificationStore.getState().closeNotification()
    }
  })
})
