// src/lib/formStart.ts
// Starting a form from a ready-made or a described one, and what is left to
// fill in before it can be published. Pure; the app has a copy. The wording of
// the ready-made forms is the server's (services/forms/templates.js).
import type { FormField, FormStarter } from '@/services/types/registration'

/** What to type into the describe box, to show what it can do. */
export const DESCRIBE_IDEAS = ['Skating trip on February 12, parents say yes and give a skate size', 'Helpers for the spring fair, morning or afternoon', 'Friday pizza orders, cheese or pepperoni']
export const MAX_DESCRIPTION = 1000
export const MIN_DESCRIPTION = 8
/** Said beside the describe box: what the AI is sent. The privacy policy says the same. */
export const DESCRIBE_PRIVACY = 'Muley is told your school’s name, its grades and what you type here. Leave out anything about a student.'

/** A starter's questions as the builder holds them, each with an id of its own. */
export const starterFields = (starter: Pick<FormStarter, 'fields'>, makeId: () => string): FormField[] =>
  starter.fields.map((f, i) => ({ payment: null, seats: null, ...f, fieldId: makeId(), sortOrder: i }))

export const questionCount = (n: number): string => `${n} ${n === 1 ? 'question' : 'questions'}`

/** As a person reads it: the editor writes spaces as &nbsp;, and part of a blank may be bold. */
const readable = (html: string): string => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|\u00a0/g, ' ')
/** The server's own check (blanksIn): "[Add the date]" → "Add the date", each once. */
const BLANK = /\[Add [^\]<]{1,120}\]/g
export function blanksLeft(form: { title: string; description: string | null; fields: Pick<FormField, 'label' | 'helpText'>[] }): string[] {
  const texts = [form.title, form.description, ...form.fields.flatMap((f) => [f.label, f.helpText])]
  return [...new Set(texts.flatMap((t) => readable(t ?? '').match(BLANK) ?? []).map((b) => b.slice(1, -1)))]
}

/** A form that was started blank and still has the link name it was given. */
const UNNAMED = /^untitled-form(-\d+)?$/
export const isUnnamed = (slug: string): boolean => UNNAMED.test(slug)
/** A link name from a title, as the server makes one. */
export const slugFromTitle = (title: string): string =>
  title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
