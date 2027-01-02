'use client'

// Admin Panel → Grading: how the school grades in the school year on screen.
// One Save for the whole page; the JK and SK skill lists save by themselves.

import { useEffect, useMemo, useState } from 'react'
import { DocumentTextIcon } from '@heroicons/react/24/outline'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import GradesSection from '@/components/grading/GradesSection'
import KindergartenSection from '@/components/grading/KindergartenSection'
import LettersSection from '@/components/grading/LettersSection'
import PassMarkSection from '@/components/grading/PassMarkSection'
import RatingsInUseModal from '@/components/grading/RatingsInUseModal'
import SampleModal from '@/components/grading/SampleModal'
import SkillsModal from '@/components/grading/SkillsModal'
import { Problems, quietButton } from '@/components/grading/parts'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import { LeaveConfirmModal, useLeaveGuard } from '@/components/shop/LeaveGuard'
import { Button } from '@/components/shared/modalKit'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerButton } from '@/components/shell/PageHeader'
import { useLoad } from '@/hooks/useLoad'
import { forgetGradings } from '@/hooks/useSchoolGrading'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { GRADING_LEAD, HIGH_SCHOOL_NOTE, REPORTS_MADE_NOTE, SKILLS_NOTE, hasKindergarten, isChanged, problemsOf, savedWords, sourceLine } from '@/lib/gradingPage'
import type { KindergartenGrade, SchoolGrading } from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'
import { addStarterSkills, getGradingPage, refusalOf, saveSchoolGrading } from '@/services/schoolGradingService'
import { refreshSession } from '@/services/sessionSync'
import type { GradingPageData, RatingOrphan, RatingReplacements } from '@/services/types/schoolGrading'
import { useCornerStore } from '@/store/useCornerStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useSchoolYearStore, useSelectedYear, useYearStoreHydrated } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'

// The moment it was saved, as the viewer's own day.
const dayOf = (at: string) => new Date(at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' })

const words = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

function GradingForm({ page, setPage }: { page: GradingPageData; setPage: (p: GradingPageData) => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const school = useUserStore((s) => s.user.school) ?? ''
  const { topGrade } = useSchoolGrades()
  const [draft, setDraft] = useState<SchoolGrading>(page.grading)
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [orphans, setOrphans] = useState<RatingOrphan[] | null>(null)
  const [skillsOf, setSkillsOf] = useState<KindergartenGrade | null>(null)
  const [sample, setSample] = useState<SchoolGrading | null>(null)
  const [showKinder, setShowKinder] = useState(() => hasKindergarten(page.kindergarten))

  const changed = isChanged(draft, page.grading)
  const problems = useMemo(() => (changed ? problemsOf(draft) : []), [changed, draft])
  const guard = useLeaveGuard(changed && !busy)
  const change = (next: SchoolGrading) => {
    setRefused(null)
    setDraft(next)
  }

  // The bar stands along the bottom of the screen: the upload panel keeps above it.
  useEffect(() => {
    useCornerStore.getState().setBar(changed ? 68 : 0)
    return () => useCornerStore.getState().setBar(0)
  }, [changed])

  const save = async (replace?: RatingReplacements) => {
    setBusy(true)
    setRefused(null)
    try {
      const { changedRatings, ...next } = await saveSchoolGrading(draft, replace)
      setOrphans(null)
      setPage(next)
      setDraft(next.grading)
      forgetGradings()
      await refreshSession()
      notify(savedWords(changedRatings), 'success')
    } catch (err) {
      const answer = refusalOf(err)
      if (answer.orphans?.length) setOrphans(answer.orphans)
      else {
        setOrphans(null)
        setRefused(words(err, 'That couldn’t be saved. Try again.'))
      }
    } finally {
      setBusy(false)
    }
  }

  /** The skill counts alone: what is being edited stays. */
  const readFacts = () => getGradingPage().then((p) => setPage({ ...page, kindergarten: p.kindergarten, ratingsInUse: p.ratingsInUse }), () => {})

  const starter = async (grade: KindergartenGrade, docType: DocType) => {
    try {
      const added = await addStarterSkills(grade, docType)
      await readFacts()
      notify(`Added ${added.items} skills in ${added.groups} sections. Edit them as you like.`, 'success')
    } catch (err) {
      notify(words(err, 'The skills couldn’t be added. Try again.'), 'error')
      await readFacts()
    }
  }

  return (
    <>
      <div className="max-w-5xl space-y-8">
        <GradesSection
          draft={draft}
          problems={problems}
          onChange={change}
          aside={(
            <button type="button" disabled={problems.length > 0} onClick={() => setSample(draft)} className={headerButton}><DocumentTextIcon className="h-4 w-4" /> See a sample report</button>
          )}
        />
        <LettersSection draft={draft} problems={problems} onChange={change} />
        <PassMarkSection draft={draft} problems={problems} onChange={change} />
        {showKinder ? (
          <KindergartenSection draft={draft} problems={problems} page={page} onChange={change} onEditSkills={setSkillsOf} onStarter={starter} />
        ) : (
          <p className="border-t border-line pt-6 text-sm text-slate-600">
            There are no JK or SK students this year.
            <button type="button" onClick={() => setShowKinder(true)} className={`${quietButton} ml-1`}>Set up JK and SK anyway</button>
          </p>
        )}
        <section aria-labelledby="grading-notes" className="border-t border-line pt-6 text-sm text-slate-600">
          <h2 id="grading-notes" className="mb-2 font-display text-lg font-semibold text-slate-900">Good to know</h2>
          <ul className="max-w-[68ch] list-disc space-y-1.5 pl-5">
            <li>{REPORTS_MADE_NOTE}</li>
            <li>Each school year keeps its own grading. A new year starts with the one before it.</li>
            <li>{SKILLS_NOTE}</li>
            {topGrade && <li>{HIGH_SCHOOL_NOTE}</li>}
          </ul>
        </section>
      </div>

      {changed && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8" data-testid="save-bar">
          {refused && <div className="mb-3"><Problems messages={[refused]} /></div>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-sm text-slate-600" role="status">{problems.length > 0 ? `${problems.length} ${problems.length === 1 ? 'thing' : 'things'} to fix before you can save` : 'Your changes aren’t saved yet'}</p>
            <Button type="button" variant="secondary" disabled={problems.length > 0} onClick={() => setSample(draft)}>See a sample</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => change(page.grading)}>Undo changes</Button>
            <Button type="button" loading={busy} disabled={problems.length > 0} onClick={() => void save()}>Save</Button>
          </div>
        </div>
      )}

      <RatingsInUseModal orphans={orphans} draft={draft} busy={busy} onClose={() => setOrphans(null)} onSave={(replace) => void save(replace)} />
      <SampleModal grading={sample} onClose={() => setSample(null)} />
      <SkillsModal grade={skillsOf} school={school} onClose={() => { setSkillsOf(null); void readFacts() }} />
      <LeaveConfirmModal target={guard.target} onStay={guard.stay} onLeave={guard.leave} />
    </>
  )
}

export default function GradingPage() {
  const hydrated = useYearStoreHydrated()
  const yearId = useSchoolYearStore((s) => s.selectedYearId)
  const year = useSelectedYear()
  const { data: page, error, reload, patch } = useLoad(hydrated ? `grading:${yearId ?? 'active'}` : null, getGradingPage)
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Grading" meta={year?.label} back={<AdminBackLink />} />
        <div className={PAGE_BODY}>
          <p className={PAGE_LEAD}>
            {GRADING_LEAD}
            {page && <span className="text-slate-500"> {sourceLine(page, page.savedAt ? dayOf(page.savedAt) : null)}</span>}
          </p>
          {error && !page ? (
            <div className="flex max-w-xl items-center justify-between gap-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>{words(error, 'Your school’s grading couldn’t be loaded.')}</span>
              <Button type="button" variant="secondary" onClick={reload}>Try again</Button>
            </div>
          ) : page ? (
            <GradingForm key={yearId ?? 'none'} page={page} setPage={(next) => patch(() => next)} />
          ) : (
            <div className="flex justify-center py-16"><Spinner size="lg" /></div>
          )}
        </div>
      </main>
    </>
  )
}
