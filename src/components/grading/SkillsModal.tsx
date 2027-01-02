'use client'
// The JK or SK skill list, over the Grading page: the same editor a
// Kindergarten class has in its settings.

import JKDomainsSection from '@/components/classes/settings/jk/JKDomainsSection'
import SKSubjectsSection from '@/components/classes/settings/sk/SKSubjectsSection'
import Modal from '@/components/shared/modal'
import { ModalBody, ModalHeader } from '@/components/shared/modalKit'
import type { KindergartenGrade } from '@/reportkit/grading'

export default function SkillsModal({ grade, school, onClose }: { grade: KindergartenGrade | null; school: string; onClose: () => void }) {
  return (
    <Modal isOpen={grade !== null} onClose={onClose} size="4xl" ariaLabel="Skills" closeOnEscape fullScreenOnMobile maxHeightClass="max-h-dvh sm:max-h-[85vh]">
      {grade && (
        <>
          <ModalHeader title={`${grade} skills`} subtitle="What teachers rate. Changes here are saved as you make them, for every JK or SK class." />
          <ModalBody>{grade === 'JK' ? <JKDomainsSection school={school} grade="JK" /> : <SKSubjectsSection school={school} grade="SK" />}</ModalBody>
        </>
      )}
    </Modal>
  )
}
