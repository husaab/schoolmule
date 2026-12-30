// How people reach SchoolMule from inside the app: Help and contact
// (/support), the one page for both since 2026-12-30 (/contact-us forwards to
// it). The mobile app copies this file.
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { isStaffView } from '@/lib/permissions'

export const SUPPORT_EMAIL = CONTACT_EMAIL
export const SUPPORT_EMAIL_HREF = `mailto:${SUPPORT_EMAIL}`
export const SUPPORT_PHONE = '647-528-7842'
export const SUPPORT_TEXT_HREF = 'sms:+16475287842'
export const SUPPORT_WHATSAPP_HREF = 'https://wa.me/16475287842'

/**
 * The number is the founder's own phone, so only teachers and the office see
 * it (the owner's choice, 2026-12-30): never families, and never the website.
 * `role` is the view they are in, so staff in their parent view see what a
 * parent sees.
 */
export const showsSupportPhone = (role: string | null | undefined): boolean => isStaffView(role)

export interface SupportTopic {
  /** Sent as `issueType`; the backend writes it out in the email (email.controller.js TOPICS). */
  value: string
  label: string
  /** The message box's placeholder: what helps us answer in one go. */
  prompt: string
}

export const SUPPORT_TOPICS: readonly SupportTopic[] = [
  { value: 'bug_report', label: 'Something isn’t working', prompt: 'What were you doing, and what happened?' },
  { value: 'question', label: 'Question', prompt: 'What would you like to know?' },
  { value: 'account_issue', label: 'My account', prompt: 'What do you need changed?' },
  { value: 'feature_request', label: 'Idea', prompt: 'What would make SchoolMule better for you?' },
]
