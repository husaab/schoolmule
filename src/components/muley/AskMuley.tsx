'use client'
// "Ask Muley": the button that opens Muley, at the top right of every page. It
// sits in the page's own title row (PageHeader, ClassHeader and the few pages
// with a bar of their own) from lg up, and in the bar at the top (Navbar) on a
// phone, so it never floats over anything. It shows only where Muley is
// switched on for this person (hooks/useMuleyVisible).

import MuleyAvatar from './MuleyAvatar'
import { useMuleyStore } from '@/store/useMuleyStore'
import { useUserStore } from '@/store/useUserStore'
import { useMuleyVisible } from '@/hooks/useMuleyVisible'
import { muleyTone } from './tone'

interface AskMuleyProps {
  /** 'icon': Muley's face alone, for the phone's bar. */
  variant?: 'button' | 'icon'
  className?: string
}

export default function AskMuley({ variant = 'button', className = '' }: AskMuleyProps) {
  const visible = useMuleyVisible()
  const open = useMuleyStore((s) => s.open)
  const role = useUserStore((s) => s.user.role)
  if (!visible) return null
  const tone = muleyTone(role)
  const toggle = () => useMuleyStore.getState().setOpen(!open)

  if (variant === 'icon') {
    return (
      <button
        type="button"
        data-tour="muley.launcher"
        onClick={toggle}
        aria-expanded={open}
        aria-label="Ask Muley"
        title="Ask Muley"
        className={`inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-fill focus:outline-none focus-visible:ring-2 print:hidden ${tone.launcherFocus} ${className}`}
      >
        <MuleyAvatar size={32} framed={false} className="pointer-events-none" />
      </button>
    )
  }

  return (
    <button
      type="button"
      data-tour="muley.launcher"
      onClick={toggle}
      aria-expanded={open}
      className={`h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg pl-2 pr-3 text-sm font-medium text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 print:hidden ${tone.launcherFocus} ${open ? tone.launcherOpen : 'bg-fill hover:bg-slate-200'} hidden lg:inline-flex ${className}`}
    >
      <MuleyAvatar size={24} framed={false} className="pointer-events-none" />
      Ask Muley
    </button>
  )
}

/** For a page with a bar of its own and no phone bar above it (the quiz builder, grading): the button from lg, the face alone below. */
export function AskMuleyInBar() {
  return (
    <>
      <AskMuley />
      <AskMuley variant="icon" className="lg:hidden" />
    </>
  )
}
