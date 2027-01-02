'use client'
// SchoolMule's own logo in the signed-in app: the top of the sidebar, over the
// school's card, so the product and the school are seen together. It stands in
// clear space of its own and never touches the card. Always the mule and the
// name together: alone, at this size, the mule looks like Muley, the assistant.
import Image from 'next/image'
import Link from 'next/link'

interface SchoolMuleHomeProps {
  /** The signed-in person's home page. */
  href: string
  onClick?: () => void
}

export default function SchoolMuleHome({ href, onClick }: SchoolMuleHomeProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="SchoolMule, home page"
      // Left out where there is hardly room for the menu itself (a phone on its side).
      className="flex w-fit items-center gap-2 rounded-xl pr-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(max-height:30rem)]:hidden"
    >
      {/* As wide as the school's emblem and its margins, so the two names line up under each other. */}
      <Image src="/marketing/mule-mark.png" alt="" width={66} height={50} priority className="h-[50px] w-[66px]" />
      <span className="font-display text-2xl font-semibold leading-none tracking-[-0.02em] text-leaders">SchoolMule</span>
    </Link>
  )
}
