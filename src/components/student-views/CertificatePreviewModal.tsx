'use client';

// One student's certificate, shown on the page: what a download or an email
// would carry, without downloading anything. It is drawn with the template
// the view remembers (else the school's default).

import { ArrowDownTrayIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import Modal from '@/components/shared/modal';
import { Button, ModalBody, ModalFooter } from '@/components/shared/modalKit';
import CertificatePreview from '@/components/certificates/CertificatePreview';
import type { EvaluatedStudent, StudentViewPayload } from '@/services/types/studentView';

interface Props {
  /** The student whose certificate is shown; null closes the window. */
  student: EvaluatedStudent | null;
  view: StudentViewPayload;
  onClose: () => void;
  downloading: boolean;
  onDownload: (student: EvaluatedStudent) => void;
  onEmail: (student: EvaluatedStudent) => void;
}

export default function CertificatePreviewModal({ student, view, onClose, downloading, onDownload, onEmail }: Props) {
  return (
    <Modal isOpen={!!student} onClose={onClose} title={student ? `${student.studentName}'s certificate` : 'Certificate'} size="2xl" closeOnEscape>
      {student && (
        <>
          <ModalBody>
            <div className="rounded-xl bg-slate-100 p-3 sm:p-4">
              <CertificatePreview
                request={{
                  templateId: view.certificateTemplateId ?? 'default',
                  sample: {
                    viewName: view.name,
                    viewDescription: view.description,
                    studentName: student.studentName,
                    grade: student.grade,
                    metric: student.displayMetric,
                  },
                }}
                debounceMs={0}
                label={`Certificate for ${student.studentName}`}
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button variant="secondary" onClick={() => onEmail(student)}>
              <EnvelopeIcon className="h-4 w-4" aria-hidden="true" /> Email to a parent
            </Button>
            <Button onClick={() => onDownload(student)} loading={downloading}>
              {!downloading && <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />} Download PDF
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  );
}
