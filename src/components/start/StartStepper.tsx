import Stepper from '@/components/shared/Stepper'
import type { StartStep } from '@/lib/schoolStart'

const STEPS = ['Your account', 'Your school', 'Your lists']
// The code belongs to the account. The lists come inside the app, on Get started.
const AT: Record<StartStep | 'lists', number> = { account: 0, code: 0, school: 1, lists: 2 }

/** Where someone is on the way to their school. */
export default function StartStepper({ step }: { step: StartStep | 'lists' }) {
  return <Stepper steps={STEPS} at={AT[step]} />
}
