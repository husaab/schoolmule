// The generator's steps that touch the store and the calls together, kept out of GeneratorFlow so
// they can be tested without a page: a change in words worked out inside SchoolMule, a setup the
// backend sent back, Undo my change, and where Back goes from the sign-in. No React and no DOM.

import { patchFrom } from '@/lib/timetable/edits'
import type { TimetableSetup } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { ERRORS } from './copy'
import type { FlowService } from './flowService'
import type { GeneratorService, Outcome } from './service'

export type FlowScreen = 'home' | 'signIn' | 'describe' | 'check' | 'save' | 'result' | 'nothingFits' | 'after'

const store = () => useTimetableGeneratorStore.getState()

/**
 * Inside SchoolMule a change in words is worked out first (POST /schedule-planner/revise), then taken
 * into the store as one patch, so Undo my change can put it back.
 */
export async function reviseHere(
  gen: GeneratorService,
  current: TimetableSetup,
  instruction: string,
): Promise<{ ok: true } | { ok: false; message: string; paused?: true }> {
  const rev = await gen.revise(current, instruction)
  // A read-only school's AI is off: its words, with nothing to try again.
  if (!rev.ok) return { ok: false, message: rev.message, ...(rev.paused ? { paused: true as const } : {}) }
  if (!store().applyPatch(rev.value.patch)) return { ok: false, message: store().error ?? ERRORS.generic }
  return { ok: true }
}

/**
 * Takes a setup the backend sent back into the store. True when it is a change Undo my change can
 * take back.
 *
 * On the free page the backend may have worked a change in words into it, so it goes in as one patch.
 * Inside SchoolMule it is the planner's own copy of what this page just saved: the same setup, but
 * anything new has the planner's ids. It replaces the setup in place, so the undo step stays the one
 * reviseHere made (before the change), and a build with no change leaves nothing to undo.
 */
export function adoptSetup(next: TimetableSetup, mode: 'public' | 'app'): boolean {
  const st = store()
  if (!st.setup || mode === 'app') {
    st.setSetup(next)
    return false
  }
  const patch = patchFrom(st.setup, next)
  return patch.length > 0 && st.applyPatch(patch)
}

/**
 * Undo my change: the setup goes back to how it was before the change, and is saved where it lives
 * (the free workspace, or inside SchoolMule the planner's tables). Null when there is nothing to save
 * it to; otherwise the save's answer, so a failure can be said.
 */
export async function undoSetupChange(svc: FlowService): Promise<Outcome<unknown> | null> {
  store().undo()
  const back = store().setup
  if (!back || !svc.saveSetup) return null
  return svc.saveSetup(back)
}

/**
 * Back on the sign-in screen: to the step the session ran out on, when it still has something to
 * show. Save goes back to the cards; "Your timetables" (which needs the session) and anything else
 * to Describe.
 */
export function backFromSignIn(from: FlowScreen, has: { setup: boolean; run: boolean }): FlowScreen {
  if (!has.setup) return 'describe'
  switch (from) {
    case 'check':
    case 'nothingFits':
    case 'after':
      return from
    case 'result':
      return has.run ? 'result' : 'check'
    case 'save':
      return 'check'
    default:
      return 'describe'
  }
}
