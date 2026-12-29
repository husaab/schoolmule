'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import AdminBackLink from '@/components/adminPanel/AdminBackLink';
import Modal from '@/components/shared/modal';
import CategoryTag from '@/components/patchNotes/CategoryTag';
import { isApiError } from '@/services/apiClient';
import { useNotificationStore } from '@/store/useNotificationStore';
import { prepareUploads, uploadSizeLabel } from '@/lib/uploadPrep';
import {
  getAllPatchNotesAdmin,
  createPatchNote,
  updatePatchNote,
  deletePatchNote,
  uploadPatchNoteImage,
} from '@/services/patchNoteService';
import type { PatchNote, PatchNoteCategory, CreatePatchNotePayload } from '@/services/types/patchNote';
import { allTours } from '@/lib/tours';
import { PlusIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
import 'react-quill-new/dist/quill.snow.css';
import PageHeader, { PAGE_BODY, headerPrimary } from '@/components/shell/PageHeader'

const CATEGORY_OPTIONS: { value: PatchNoteCategory; label: string }[] = [
  { value: 'new_feature', label: 'New Feature' },
  { value: 'bug_fix', label: 'Bug Fix' },
  { value: 'improvement', label: 'Improvement' },
  { value: 'announcement', label: 'Announcement' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'heads_up', label: 'Heads Up' },
];

const ROLE_OPTIONS = ['teacher', 'admin', 'parent'];

const QUILL_MODULES = {
  toolbar: [['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['link']],
};

type FormState = {
  title: string;
  body: string;
  version: string;
  category: PatchNoteCategory;
  targetRoles: string[];
  publishedAt: string;
  imageFile: File | null;
  /** A guided tour the note offers ("Take the tour"), or ''. */
  tourId: string;
};

const toLocalDatetimeString = (date: Date) => {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

/**
 * The server's own words when it refuses the person rather than the note: What's
 * New goes to every school, so an admin of a school that made itself can't write it.
 */
const refusalOf = (err: unknown): string | null =>
  isApiError(err) && err.status === 403 && err.message ? err.message : null;

const emptyForm: FormState = {
  title: '',
  body: '',
  version: '',
  category: 'new_feature',
  targetRoles: ['teacher', 'admin', 'parent'],
  publishedAt: toLocalDatetimeString(new Date()),
  imageFile: null,
  tourId: '',
};

export default function AdminPatchNotesPage() {
  const notify = useNotificationStore((s) => s.showNotification);
  const [notes, setNotes] = useState<PatchNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  /** Why the server won't let this person read the list, and why it refused what the form sent. */
  const [locked, setLocked] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // The screenshot is resized (PNG kept, 2400 px) as soon as it is picked; Save waits for it.
  const [preparingImage, setPreparingImage] = useState(false);

  const pickImage = async (picked: File | null) => {
    if (!picked) {
      setForm((p) => ({ ...p, imageFile: null }));
      return;
    }
    setPreparingImage(true);
    try {
      const [ready] = await prepareUploads([picked], 'screenshot');
      setForm((p) => ({ ...p, imageFile: ready }));
    } finally {
      setPreparingImage(false);
    }
  };

  const loadNotes = async () => {
    try {
      const res = await getAllPatchNotesAdmin();
      setNotes(res.data);
    } catch (err) {
      const refusal = refusalOf(err);
      setLocked(refusal);
      if (!refusal) notify('Failed to load patch notes', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotes();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setRefused(null);
    setFormOpen(true);
  };

  const openEdit = (note: PatchNote) => {
    setRefused(null);
    setEditingId(note.patchNoteId);
    setForm({
      title: note.title,
      body: note.body,
      version: note.version,
      category: note.category,
      targetRoles: note.targetRoles,
      publishedAt: toLocalDatetimeString(new Date(note.publishedAt)),
      imageFile: null,
      tourId: note.tourId ?? '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.title || !form.body || !form.version || form.targetRoles.length === 0) {
      notify('Please fill in all required fields', 'error');
      return;
    }
    setSubmitting(true);
    setRefused(null);
    try {
      const payload: CreatePatchNotePayload = {
        title: form.title,
        body: form.body,
        version: form.version,
        category: form.category,
        targetRoles: form.targetRoles,
        publishedAt: new Date(form.publishedAt).toISOString(),
        tourId: form.tourId || null,
      };

      let savedNote: PatchNote;
      if (editingId) {
        const res = await updatePatchNote(editingId, payload);
        savedNote = res.data;
      } else {
        const res = await createPatchNote(payload);
        savedNote = res.data;
      }

      if (form.imageFile) {
        await uploadPatchNoteImage(savedNote.patchNoteId, form.imageFile);
      }

      notify(editingId ? 'Patch note updated' : 'Patch note created', 'success');
      setFormOpen(false);
      loadNotes();
    } catch (err) {
      const refusal = refusalOf(err);
      setRefused(refusal);
      if (!refusal) notify('Failed to save patch note', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deletePatchNote(deleteId);
      notify('Patch note deleted', 'success');
      setDeleteId(null);
      loadNotes();
    } catch (err) {
      notify(refusalOf(err) ?? 'Failed to delete patch note', 'error');
    }
  };

  const toggleRole = (role: string) => {
    setForm((prev) => ({
      ...prev,
      targetRoles: prev.targetRoles.includes(role)
        ? prev.targetRoles.filter((r) => r !== role)
        : [...prev.targetRoles, role],
    }));
  };

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title="Patch Notes"
          back={<AdminBackLink />}
          primary={!locked && (
            <button type="button" onClick={openCreate} className={headerPrimary}>
              <PlusIcon className="h-4 w-4" />
              New Patch Note
            </button>
          )}
        />
        <div className={PAGE_BODY}>

          {/* Table */}
          {loading ? (
            <p className="text-slate-400">Loading...</p>
          ) : locked ? (
            <p role="alert" className="py-20 text-center text-slate-600">{locked}</p>
          ) : notes.length === 0 ? (
            <p className="text-slate-400 text-center py-20">No patch notes yet. Create your first one!</p>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50">
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Title</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Version</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Category</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Roles</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Published</th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {notes.map((note) => (
                    <tr key={note.patchNoteId} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-medium text-slate-900">{note.title}</td>
                      <td className="px-4 py-3 text-slate-600">{note.version}</td>
                      <td className="px-4 py-3">
                        <CategoryTag category={note.category} />
                      </td>
                      <td className="px-4 py-3 text-slate-600 capitalize">
                        {note.targetRoles.join(', ')}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(note.publishedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openEdit(note)}
                          className="text-slate-400 hover:text-cyan-600 p-1 mr-1"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleteId(note.patchNoteId)}
                          className="text-slate-400 hover:text-red-500 p-1"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Create/Edit Modal */}
      <Modal isOpen={formOpen} onClose={() => setFormOpen(false)} title={editingId ? 'Edit Patch Note' : 'New Patch Note'} size="xl">
        <div className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                placeholder="e.g. Teacher Attendance Tracking"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Version *</label>
              <input
                type="text"
                value={form.version}
                onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                placeholder="e.g. v2.4.0"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as PatchNoteCategory }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Publish Date</label>
              <input
                type="datetime-local"
                value={form.publishedAt}
                onChange={(e) => setForm((p) => ({ ...p, publishedAt: e.target.value }))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Target Roles *</label>
            <div className="flex gap-3">
              {ROLE_OPTIONS.map((role) => (
                <label key={role} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.targetRoles.includes(role)}
                    onChange={() => toggleRole(role)}
                    className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                  />
                  <span className="capitalize">{role}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="patch-note-tour" className="block text-sm font-medium text-slate-700 mb-1">Guided tour (optional)</label>
            <select
              id="patch-note-tour"
              value={form.tourId}
              onChange={(e) => setForm((p) => ({ ...p, tourId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            >
              <option value="">No tour</option>
              {allTours().map((t) => (
                <option key={t.id} value={t.id}>
                  {t.offer.title} ({t.audience.roles.map((r) => r.toLowerCase()).join(', ')})
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">Adds a “Take the tour” button to the note for everyone the tour is for.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description *</label>
            <ReactQuill
              theme="snow"
              value={form.body}
              onChange={(value: string) => setForm((p) => ({ ...p, body: value }))}
              modules={QUILL_MODULES}
              className="bg-white rounded-lg [&_.ql-editor]:min-h-[200px] [&_.ql-editor]:max-h-[400px] [&_.ql-editor]:overflow-y-auto"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Screenshot (optional)
            </label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={(e) => void pickImage(e.target.files?.[0] || null)}
              className="w-full text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            {preparingImage ? (
              <p role="status" className="mt-1 text-xs text-slate-500">Resizing the screenshot…</p>
            ) : form.imageFile ? (
              <p className="mt-1 text-xs text-slate-500">{uploadSizeLabel(form.imageFile)}</p>
            ) : null}
          </div>

          {refused && <p role="alert" className="text-sm text-rose-700">{refused}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting || preparingImage}
              className="bg-accent text-white px-6 py-2 rounded-lg text-sm font-semibold hover:bg-accent-strong transition-all disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingId ? 'Update' : 'Create'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal isOpen={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Patch Note" size="sm">
        <p className="text-sm text-slate-600 mb-4">
          Are you sure you want to delete this patch note? This action cannot be undone.
        </p>
        <div className="flex justify-end gap-3">
          <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm text-slate-600">
            Cancel
          </button>
          <button
            onClick={handleDelete}
            className="bg-red-500 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-600"
          >
            Delete
          </button>
        </div>
      </Modal>
    </>
  );
}
