import type { Metadata } from 'next'
import BellScreen from '@/components/bells/BellScreen'

export const metadata: Metadata = { title: 'School bells' }

// The screen on the tablet or computer by a school's speakers. Outside the
// signed-in app on purpose: nothing here signs out, polls or reloads.
export default function BellPage() {
  return <BellScreen />
}
