'use client';

import { useState, useCallback, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import type { FormField, FieldType, FormStarter, RegistrationFormWithFields, WhenFull } from '@/services/types/registration';
import type { LiveTaxRate } from '@/services/types/payments';
import FieldCard from './FieldCard';
import FieldEditor from './FieldEditor';
import FieldTypeSelector from './FieldTypeSelector';
import StatusBadge from './StatusBadge';
import { useNotificationStore } from '@/store/useNotificationStore';
import * as registrationService from '@/services/registrationService';
import { prepareUploads, uploadSizeLabel } from '@/lib/uploadPrep';
import { defaultPaymentConfig } from '@/lib/paymentField';
import { formLimitsProblem, hasSeats, parseSeats } from '@/lib/formSeats';
import { blanksLeft, isUnnamed, slugFromTitle, starterFields } from '@/lib/formStart';
import { useUserStore } from '@/store/useUserStore';
import FormGallery from '../Start/FormGallery';
import StarterModal from '../Start/StarterModal';
import ShareFormModal from '../Share/ShareFormModal';
import Modal from '@/components/shared/modal';
import { ModalBody, ModalHeader } from '@/components/shared/modalKit';
import Link from 'next/link';
import { CreditCardIcon, ExclamationTriangleIcon, ShareIcon } from '@heroicons/react/24/outline';
import dynamic from 'next/dynamic';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
import 'react-quill-new/dist/quill.snow.css';

interface Props {
  form: RegistrationFormWithFields;
  onSaved: () => void;
}

export default function FormBuilder({ form, onSaved }: Props) {
  const showNotification = useNotificationStore((s) => s.showNotification);

  // Form metadata state
  const [title, setTitle] = useState(form.title);
  const [slug, setSlug] = useState(form.slug);
  // A form started blank takes its link name from the title until somebody types one.
  const [slugFollows, setSlugFollows] = useState(form.status === 'draft' && isUnnamed(form.slug));
  const schoolSlug = useUserStore((s) => s.user?.schoolSlug) || 'your-school';
  const [description, setDescription] = useState(form.description || '');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  // When it takes responses, and how many
  const [opensOn, setOpensOn] = useState(form.opensOn ?? '');
  const [closesOn, setClosesOn] = useState(form.closesOn ?? '');
  const [seatsTotal, setSeatsTotal] = useState(form.seatsTotal ? String(form.seatsTotal) : '');
  const [whenFull, setWhenFull] = useState<WhenFull>(form.whenFull ?? 'waitlist');
  const limitsProblem = formLimitsProblem({ opensOn, closesOn, seats: seatsTotal });

  // Fields state
  const [fields, setFields] = useState<FormField[]>(form.fields || []);
  const [editingField, setEditingField] = useState<FormField | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  // Drag state
  const [activeId, setActiveId] = useState<string | null>(null);

  // Save state
  const [saving, setSaving] = useState(false);

  // Starting an empty form from a ready-made one, and handing a published one out.
  const [choosing, setChoosing] = useState(false);
  const [starter, setStarter] = useState<FormStarter | null>(null);
  const [sharing, setSharing] = useState<'published' | 'asked' | null>(null);

  // Whether the school can take card payments, and its tax rates (for the payment field); null until known.
  const [paymentsOnline, setPaymentsOnline] = useState<boolean | null>(null);
  const [taxRates, setTaxRates] = useState<LiveTaxRate[] | null>(null);
  const hasPayment = fields.some((f) => f.fieldType === 'payment');
  // Where the receipt goes: an email question, or the guardians' own addresses.
  const hasEmail = fields.some((f) => f.fieldType === 'email' || (f.fieldType === 'guardians' && f.isRequired));
  const isLimited = Boolean(seatsTotal.trim()) || fields.some(hasSeats);
  const paymentField = fields.find((f) => f.fieldType === 'payment');
  useEffect(() => {
    if (!hasPayment || paymentsOnline !== null) return;
    registrationService.getPaymentAvailability()
      .then((res) => {
        setPaymentsOnline(res.data.online);
        setTaxRates(res.data.taxRates ?? null);
      })
      .catch(() => setPaymentsOnline(null));
  }, [hasPayment, paymentsOnline]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  // ─── Drag Handlers ──────────────────────────────────────────────

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (over && active.id !== over.id) {
      setFields((prev) => {
        const oldIndex = prev.findIndex((f) => f.fieldId === active.id);
        const newIndex = prev.findIndex((f) => f.fieldId === over.id);
        return arrayMove(prev, oldIndex, newIndex);
      });
    }
  };

  // ─── Field CRUD ─────────────────────────────────────────────────

  const addField = useCallback((type: FieldType) => {
    if (type === 'payment' && fields.some((f) => f.fieldType === 'payment')) {
      showNotification('This form already has a payment field. Add every item to it.', 'error');
      return;
    }
    const newField: FormField = {
      fieldId: crypto.randomUUID(),
      fieldType: type,
      label: type === 'payment' ? 'Payment' : type === 'signature' ? 'Signature' : type === 'guardians' ? 'Parents and guardians' : '',
      placeholder: null,
      helpText: null,
      isRequired: type === 'signature' || type === 'guardians',
      options: (type === 'select' || type === 'radio') ? [''] : null,
      payment: type === 'payment' ? defaultPaymentConfig() : null,
      sortOrder: fields.length,
    };
    setFields((prev) => [...prev, newField]);
    setEditingField(newField);
    setEditorOpen(true);
  }, [fields, showNotification]);

  const changeTitle = (text: string) => {
    setTitle(text);
    if (slugFollows) setSlug(slugFromTitle(text));
  };

  /** Fills in this empty form; Save keeps it. */
  const fillFrom = async (chosen: FormStarter) => {
    setFields(starterFields(chosen, () => crypto.randomUUID()));
    setDescription(chosen.description);
    if (slugFollows) changeTitle(chosen.title);
    setStarter(null);
    setChoosing(false);
  };
  const blanks = blanksLeft({ title, description, fields });

  const editField = useCallback((fieldId: string) => {
    const field = fields.find((f) => f.fieldId === fieldId);
    if (field) {
      setEditingField(field);
      setEditorOpen(true);
    }
  }, [fields]);

  const saveField = useCallback((updated: FormField) => {
    setFields((prev) => prev.map((f) => (f.fieldId === updated.fieldId ? updated : f)));
  }, []);

  const deleteField = useCallback((fieldId: string) => {
    setFields((prev) => prev.filter((f) => f.fieldId !== fieldId));
  }, []);

  // ─── Banner ─────────────────────────────────────────────────────

  // The banner is resized first (2400 px, a PNG stays a PNG, a GIF is left as it is), then checked.
  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) {
      const [file] = await prepareUploads([picked], 'banner');
      if (file.size > 5 * 1024 * 1024) {
        showNotification('Banner image must be under 5MB', 'error');
        return;
      }
      setBannerFile(file);
      setBannerPreview(URL.createObjectURL(file));
    }
  };

  // ─── Save ───────────────────────────────────────────────────────

  const doSave = async () => {
    // Save form metadata (including custom slug)
    await registrationService.updateForm(form.formId, {
      title: title.trim(),
      slug: slug.trim(),
      description: description || undefined,
      opensOn: opensOn || null,
      closesOn: closesOn || null,
      seatsTotal: parseSeats(seatsTotal) ?? null,
      whenFull,
    });

    // Save fields
    await registrationService.upsertFields(
      form.formId,
      fields.map((f, i) => ({
        fieldId: f.fieldId,
        fieldType: f.fieldType,
        label: f.label,
        placeholder: f.placeholder,
        helpText: f.helpText ?? null,
        isRequired: f.isRequired,
        options: f.options,
        payment: f.fieldType === 'payment' ? f.payment ?? null : null,
        perChild: Boolean(f.perChild),
        seats: f.seats ?? null,
        sortOrder: i,
      }))
    );

    // Upload banner if changed
    if (bannerFile) {
      await registrationService.uploadBanner(form.formId, bannerFile);
      setBannerFile(null);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      showNotification('Title is required', 'error');
      return;
    }
    if (!slug.trim()) {
      showNotification('URL slug is required', 'error');
      return;
    }

    // Check that all fields have labels
    const unlabeled = fields.find((f) => !f.label.trim());
    if (unlabeled) {
      showNotification('All fields must have a label', 'error');
      return;
    }
    if (limitsProblem) {
      showNotification(limitsProblem, 'error');
      return;
    }

    setSaving(true);
    try {
      await doSave();
      showNotification('Form saved successfully', 'success');
      onSaved();
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Error saving form', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ─── Publish / Close ────────────────────────────────────────────

  const handleStatusChange = async (newStatus: string) => {
    if (newStatus === 'published' && fields.length === 0) {
      showNotification('Add at least one field before publishing', 'error');
      return;
    }
    if (!title.trim() || !slug.trim()) {
      showNotification('Title and URL slug are required', 'error');
      return;
    }
    if (newStatus === 'published' && blanks.length > 0) {
      showNotification(`Still blank: ${blanks.join(', ')}`, 'error');
      return;
    }
    if (limitsProblem) {
      showNotification(limitsProblem, 'error');
      return;
    }

    setSaving(true);
    try {
      // Save first, then change status
      await doSave();
      await registrationService.updateFormStatus(form.formId, newStatus);
      showNotification(
        newStatus === 'published'
          ? 'Form published! It is now live.'
          : newStatus === 'closed'
          ? 'Form closed. No more submissions accepted.'
          : 'Form moved back to draft.',
        'success'
      );
      if (newStatus === 'published') setSharing('published');
      onSaved();
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Error changing status', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeField = activeId ? fields.find((f) => f.fieldId === activeId) : null;

  // Compute the banner image to show
  const displayBanner = bannerPreview || (form.bannerImagePath
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/registration-forms/${form.bannerImagePath}?v=${Date.now()}`
    : null);

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-slate-900">Form Builder</h2>
          <StatusBadge status={form.status} />
        </div>
        <div className="flex items-center gap-2">
          {form.status === 'draft' && (
            <button
              onClick={() => handleStatusChange('published')}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
            >
              Publish
            </button>
          )}
          {form.status === 'published' && (
            <button
              type="button"
              onClick={() => setSharing('asked')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-fill px-4 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-200"
            >
              <ShareIcon className="h-4 w-4" aria-hidden="true" />Share
            </button>
          )}
          {form.status === 'published' && (
            <button
              onClick={() => handleStatusChange('closed')}
              className="px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors"
            >
              Close Form
            </button>
          )}
          {form.status === 'closed' && (
            <button
              onClick={() => handleStatusChange('draft')}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Reopen as Draft
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent-strong rounded-lg transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left: Field Type Selector */}
        <div className="lg:col-span-1">
          <FieldTypeSelector onAdd={addField} hasPayment={hasPayment} />
        </div>

        {/* Right: Form Settings + Fields */}
        <div className="lg:col-span-3 space-y-6">
          {/* Form Settings */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <h3 className="text-sm font-semibold text-slate-700">Form Settings</h3>

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => changeTitle(e.target.value)}
                placeholder="e.g. Registration Form For Returning Students 2026-2027"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
              />
            </div>

            {/* URL Slug */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                URL Slug <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-0">
                <span className="px-3 py-2 bg-slate-100 border border-r-0 border-slate-300 rounded-l-lg text-sm text-slate-500 whitespace-nowrap">
                  schoolmule.ca/{schoolSlug}/
                </span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => { setSlugFollows(false); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-')); }}
                  placeholder="returning-student-registration-2026"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-r-lg text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">This is the URL path for the public form. Use lowercase letters, numbers, and hyphens only.</p>
            </div>

            {/* Banner */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Banner Image</label>
              {displayBanner && (
                <div className="mb-2 relative rounded-lg overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={displayBanner} alt="Banner" className="w-full h-40 object-cover" />
                  <button
                    onClick={async () => {
                      if (form.bannerImagePath) {
                        await registrationService.deleteBanner(form.formId);
                      }
                      setBannerFile(null);
                      setBannerPreview(null);
                      onSaved();
                    }}
                    className="absolute top-2 right-2 px-2 py-1 text-xs bg-red-500 text-white rounded hover:bg-red-600"
                  >
                    Remove
                  </button>
                </div>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(e) => void handleBannerChange(e)}
                className="text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-cyan-50 file:text-cyan-700 hover:file:bg-cyan-100"
              />
              {bannerFile && <p className="mt-1 text-xs text-slate-500">{bannerFile.name} · {uploadSizeLabel(bannerFile)}</p>}
            </div>

            {/* Description (Rich Text) */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <ReactQuill
                theme="snow"
                value={description}
                onChange={setDescription}
                placeholder="Write a description for your form..."
                className="bg-white rounded-lg"
              />
            </div>
          </div>

          {/* Days and seats */}
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-700">Days and seats</h3>
              <p className="mt-0.5 text-xs text-slate-500">All optional. Without them a published form stays open and takes everyone.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="form-opens" className="mb-1 block text-sm font-medium text-slate-700">First day</label>
                <input id="form-opens" type="date" value={opensOn} onChange={(e) => setOpensOn(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500" />
              </div>
              <div>
                <label htmlFor="form-closes" className="mb-1 block text-sm font-medium text-slate-700">Last day</label>
                <input id="form-closes" type="date" value={closesOn} min={opensOn || undefined} onChange={(e) => setClosesOn(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500" />
              </div>
              <div>
                <label htmlFor="form-seats" className="mb-1 block text-sm font-medium text-slate-700">Seats on the whole form</label>
                <input id="form-seats" type="text" inputMode="numeric" value={seatsTotal} placeholder="No limit" onChange={(e) => setSeatsTotal(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500" />
              </div>
            </div>
            <p className="text-xs text-slate-500">For seats in each grade, edit the grade question and choose Limit the seats.</p>
            {isLimited && (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-slate-700">When the seats are gone</legend>
                {([['waitlist', 'Families can still send the form and join the waitlist'], ['close', 'The form takes nobody else']] as const).map(([value, text]) => (
                  <label key={value} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <input type="radio" name="when-full" checked={whenFull === value} onChange={() => setWhenFull(value)} className="mt-0.5 h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500" />
                    <span>{text}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {limitsProblem && <p role="alert" className="text-sm text-rose-600">{limitsProblem}</p>}
          </div>

          {/* Blanks a ready-made form leaves to the school */}
          {blanks.length > 0 && (
            <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <p className="font-medium">Fill these in before you publish</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{blanks.map((b) => <li key={b}>{b}</li>)}</ul>
              </div>
            </div>
          )}

          {/* What a form that asks for payment still needs */}
          {hasPayment && (!hasEmail || (paymentsOnline === false && !paymentField?.payment?.allowOffline)) && (
            <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" />
              <div className="space-y-1">
                {!hasEmail && <p>Add an <strong>Email</strong> field or a required <strong>Guardians</strong> question: the receipt for the payment is sent there.</p>}
                {paymentsOnline === false && !paymentField?.payment?.allowOffline && (
                  <p>
                    Card payments are off for your school.{' '}
                    <Link href="/finance/payments" className="font-medium underline">Connect Stripe</Link>{' '}
                    or let families pay at the office before publishing.
                  </p>
                )}
              </div>
            </div>
          )}
          {hasPayment && paymentsOnline === true && hasEmail && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <CreditCardIcon className="h-4 w-4 text-emerald-500" />
              Card payments are on. Money goes to your school’s Stripe account.
            </p>
          )}

          {/* Fields List */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-4">
              Form Fields ({fields.length})
            </h3>

            {fields.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <p className="text-sm text-slate-500">No fields yet. Choose a field type to add one, or start from a ready-made form.</p>
                <button type="button" onClick={() => setChoosing(true)} className="mt-4 min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  Start from a ready-made form
                </button>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={fields.map((f) => f.fieldId)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {fields.map((field) => (
                      <FieldCard
                        key={field.fieldId}
                        field={field}
                        onEdit={editField}
                        onDelete={deleteField}
                      />
                    ))}
                  </div>
                </SortableContext>

                <DragOverlay>
                  {activeField ? (
                    <div className="bg-white rounded-xl border-2 border-cyan-300 p-4 shadow-xl opacity-90">
                      <span className="text-sm font-medium text-slate-900">
                        {activeField.label || 'Untitled Field'}
                      </span>
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </div>
        </div>
      </div>

      {/* Field Editor Modal */}
      <FieldEditor
        field={editingField}
        isOpen={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingField(null);
        }}
        onSave={saveField}
        paymentsOnline={paymentsOnline}
        taxRates={taxRates}
        seatsElsewhere={fields.find((f) => f.fieldId !== editingField?.fieldId && hasSeats(f))?.label ?? null}
      />

      <Modal isOpen={choosing && !starter} onClose={() => setChoosing(false)} closeOnEscape size="2xl" fullScreenOnMobile maxHeightClass="max-h-[100dvh] sm:max-h-[88vh]" ariaLabel="Start from a ready-made form">
        <ModalHeader title="Start from a ready-made form" />
        <ModalBody>
          <FormGallery onPick={setStarter} onBlank={() => setChoosing(false)} />
        </ModalBody>
      </Modal>
      <StarterModal starter={starter} onClose={() => setStarter(null)} onUse={fillFrom} />
      <ShareFormModal formId={sharing ? form.formId : null} justPublished={sharing === 'published'} onClose={() => setSharing(null)} />
    </div>
  );
}
