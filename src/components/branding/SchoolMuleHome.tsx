'use client'
// SchoolMule's own logo in the signed-in app: a row at the foot of the sidebar,
// above the account, so the product is always on screen while the school keeps
// the top. Always the mule and the name together: alone, at this size, the mule
// looks like Muley, the assistant.
import Image from 'next/image'
import Link from 'next/link'

interface SchoolMuleHomeProps {
  /** The signed-in person's home page. */
  href: string
  /** The width the mule sits in: the avatar's under it, so the two names line up. */
  slot?: number
  onClick?: () => void
}

export default function SchoolMuleHome({ href, slot = 40, onClick }: SchoolMuleHomeProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="SchoolMule, home page"
      // Left out where there is hardly room for the menu itself (a phone on its side).
      className="flex h-10 items-center gap-3 rounded-xl px-1.5 transition-colors hover:bg-slate-200/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [@media(max-height:30rem)]:hidden"
    >
      <span className="grid shrink-0 place-items-center" style={{ width: slot }}>
        <Image src="/marketing/mule-mark.png" alt="" width={40} height={30} className="h-[30px] w-auto" />
      </span>
      <span className="font-display text-lg font-semibold tracking-[-0.02em] text-leaders">SchoolMule</span>
    </Link>
  )
}
