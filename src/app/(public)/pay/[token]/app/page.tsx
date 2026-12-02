import type { Metadata } from 'next'
import PayInAppPage from '@/components/registration/PublicForm/PayInAppPage'

// A payment link's page made for the SchoolMule app (/pay/<token>/app): only
// what is needed to pay, with Stripe's form inside, for the app's WebView
// (lib/payInApp). Families never get this link; /pay/<token> stays the page
// they are sent to, and the one Stripe returns to.
export const metadata: Metadata = {
  title: 'Payment',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <PayInAppPage />
}
