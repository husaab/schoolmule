import { redirect } from 'next/navigation'

// Contact Us and Help & Support are one page now: Help and contact. Kept for
// bookmarks and for app links to the old address.
export default function ContactUsRedirect() {
  redirect('/support')
}
