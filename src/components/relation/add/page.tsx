'use client';

import React, { useState, useEffect } from 'react';
import Modal from '../../shared/modal';
import { ModalBody, ModalFooter } from '../../shared/modalKit';
import StudentPicker, { type PresetStudent } from '../StudentPicker';
import RelationFormFields, { useRelationForm } from '../RelationFormFields';
import { useUserStore } from '@/store/useUserStore';
import { useNotificationStore } from '@/store/useNotificationStore';
import { getAllParents } from '@/services/parentService';
import { createParentStudent } from '@/services/parentStudentService';
import type { ParentStudentPayload } from '@/services/types/parentStudent';
import type { ParentPayload } from '@/services/types/parent';
import type { GradeValue } from '@/lib/schoolUtils';
import { addRelationForEach, addRelationsSummary } from '@/lib/addRelations';

interface AddRelationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (relation: ParentStudentPayload) => void;
}

const AddRelationModal: React.FC<AddRelationModalProps> = ({
  isOpen,
  onClose,
  onAdd,
}) => {
  const user = useUserStore((state) => state.user);
  const showNotification = useNotificationStore((s) => s.showNotification);

  const [parents, setParents] = useState<ParentPayload[]>([]);
  const [loadingParents, setLoadingParents] = useState(false);

  const [selectedStudents, setSelectedStudents] = useState<PresetStudent[]>([]);
  const { form, setForm, reset, relationValue, validate, buildParentFields, buildParentUser } =
    useRelationForm();
  const [submitting, setSubmitting] = useState(false);

  // On open: reset the form and load the parents
  useEffect(() => {
    if (!isOpen || !user?.school) return;

    setSelectedStudents([]);
    reset();

    setLoadingParents(true);
    getAllParents()
      .then(res => {
        if (res.status === 'success' && res.data) setParents(res.data);
        else showNotification('Failed to load parents', 'error');
      })
      .catch(() => showNotification('Error fetching parents', 'error'))
      .finally(() => setLoadingParents(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, user?.school]);

  const handleClose = () => {
    setSelectedStudents([]);
    reset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStudents.length === 0) {
      return showNotification('Select at least one student', 'error');
    }
    const error = validate();
    if (error) {
      return showNotification(error, 'error');
    }

    const relation = relationValue();
    const parentFields = buildParentFields();

    setSubmitting(true);
    const { added, failed } = await addRelationForEach(selectedStudents, student =>
      createParentStudent({ studentId: student.studentId, relation, ...parentFields })
    );
    setSubmitting(false);

    added.forEach(({ student, relation: created }) =>
      onAdd({
        ...created,
        student: { name: student.name, grade: student.grade as GradeValue },
        parentUser: buildParentUser(),
      })
    );

    const summary = addRelationsSummary(added.length, failed);
    if (failed.length === 0) {
      showNotification(summary, 'success');
      handleClose();
    } else {
      // Only the refused students stay, so trying again can't double up the rest.
      showNotification(summary, 'error');
      setSelectedStudents(failed.map(f => f.student));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Link a parent’s account" size="lg">
      <form onSubmit={handleSubmit}>
        <ModalBody>
          <StudentPicker label="Students" selected={selectedStudents} onChange={setSelectedStudents} />

          <RelationFormFields
            form={form}
            setForm={setForm}
            parents={parents}
            loadingParents={loadingParents}
          />
        </ModalBody>

        <ModalFooter>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-all font-medium text-sm cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-accent text-white rounded-xl hover:bg-accent-strong transition-all font-medium text-sm cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Linking…'
              : selectedStudents.length > 1
                ? `Link to ${selectedStudents.length} students`
                : 'Link'}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
};

export default AddRelationModal;
