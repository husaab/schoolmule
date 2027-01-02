'use client'
// The first page of SchoolMule's own report for a made-up student, drawn with
// the grading on the page, saved or not.

import { useMemo, useState } from 'react'
import TemplateThumb from '@/components/report-designer/TemplateThumb'
import Modal from '@/components/shared/modal'
import { ModalBody, ModalHeader } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { DEFAULT_TEMPLATES } from '@/reportkit/defaults'
import { isKindergartenGrade, type SchoolGrading } from '@/reportkit/grading'
import { sampleReportData, type SampleKey } from '@/reportkit/sample'
import type { DocType } from '@/reportkit/types'
import { DOC_TYPES, DOC_WORDS } from '@/lib/gradingPage'
import { wordingOf } from '@/lib/reportWording'
import { useUserStore } from '@/store/useUserStore'
import { gradingSelect } from './parts'

const GRADES: SampleKey[] = ['JK', 'SK', '1', '2', '3', '4', '5', '6', '7', '8']
const DOCS = DOC_TYPES.map((d) => ({ id: d, label: DOC_WORDS[d] }))

function Body({ grading }: { grading: SchoolGrading }) {
  const wording = useUserStore((s) => wordingOf(s.user))
  const [grade, setGrade] = useState<SampleKey>('1')
  const [picked, setDocType] = useState<DocType>('report_card')
  const kinder = isKindergartenGrade(grade)
  // Grades 1 to 8 have no marks on their progress report.
  const docType = kinder ? picked : 'report_card'
  const { doc, data } = useMemo(() => {
    const def = DEFAULT_TEMPLATES.find((d) => d.docType === docType && d.grades.includes(grade) && (!d.wording || d.wording === wording))
    return { doc: def?.build(grading, grade) ?? null, data: sampleReportData(grade, docType, wording, grading) }
  }, [grade, docType, wording, grading])
  return (
    <>
      <ModalHeader title="Sample report" subtitle="A made-up student, in SchoolMule’s own design. A design of your own keeps its look and uses the same marks." />
      <ModalBody>
        <div className="flex flex-wrap items-center gap-2">
          <label className="w-36">
            <span className="sr-only">Grade</span>
            <select value={grade} onChange={(e) => setGrade(e.target.value as SampleKey)} className={gradingSelect}>
              {GRADES.map((g) => <option key={g} value={g}>{isKindergartenGrade(g) ? g : `Grade ${g}`}</option>)}
            </select>
          </label>
          {kinder && <Segmented label="Report" options={DOCS} value={docType} onChange={setDocType} />}
        </div>
        <div className="flex justify-center overflow-x-auto rounded-xl bg-fill p-3 sm:p-5">
          <span className="sm:hidden"><TemplateThumb doc={doc} data={data} width={300} /></span>
          <span className="hidden sm:block"><TemplateThumb doc={doc} data={data} width={560} /></span>
        </div>
      </ModalBody>
    </>
  )
}

export default function SampleModal({ grading, onClose }: { grading: SchoolGrading | null; onClose: () => void }) {
  return (
    <Modal isOpen={grading !== null} onClose={onClose} size="2xl" ariaLabel="Sample report" closeOnEscape fullScreenOnMobile maxHeightClass="max-h-dvh sm:max-h-[90vh]">
      {grading && <Body grading={grading} />}
    </Modal>
  )
}
