import type { Metadata } from 'next'

// Kept out of search results by (user)/layout.tsx; the title is for the tab.
export const metadata: Metadata = {
  title: 'Start your school',
}

export default function StartLayout({ children }: { children: React.ReactNode }) {
  return children
}
