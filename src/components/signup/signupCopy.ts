import { FREE_THEN_LINE } from '@/lib/marketing/pricing'
import type { SignupRole } from '@/services/types/adminApproval'

// Words for each signup page. The directory, the chooser, the role pages, the
// student request page and /start share one layout (SignupFrame); only the copy
// changes, so it lives here in one place.

export type SignupVariant = 'directory' | 'start' | 'startNotice' | 'chooser' | 'parent' | 'teacher' | 'student'

export interface SignupCopy {
  /** Small uppercase label above the school name (pages that show a school). */
  eyebrow?: string
  /** Big heading on the branding panel; `accent` is the highlighted last word(s). */
  heading: string
  accent: string
  blurb: string
  benefits: string[]
}

export const SIGNUP_COPY: Record<SignupVariant, SignupCopy> = {
  directory: {
    heading: 'Join your school,',
    accent: 'or start one',
    blurb: 'Families and staff join the school they belong to. Principals and office staff can start a new school in a few minutes.',
    benefits: [
      'Parents follow their children’s progress',
      'Teachers manage classes, grades and attendance',
      'Students see their classes, work and grades',
      'New schools start free for 30 days',
    ],
  },
  start: {
    heading: 'Start your school',
    accent: 'in a few minutes',
    blurb: 'Create your school yourself and try it free for 30 days. No card, no call needed.',
    benefits: [
      FREE_THEN_LINE,
      'Add your students and staff when you’re ready',
      'Your own sign-up page for families and staff',
      'Book a call with the founder any time',
    ],
  },
  // /start when it can't be used: sign-up is closed, or they are signed in
  // already. It promises nothing the notice beside it takes back.
  startNotice: {
    heading: 'Your whole school,',
    accent: 'in one place',
    blurb: 'Students, classes, attendance, grades, report cards and messages home, together.',
    benefits: [
      'Parents follow their children’s progress',
      'Teachers manage classes, grades and attendance',
      'Students see their classes, work and grades',
    ],
  },
  chooser: {
    eyebrow: 'Create your account',
    heading: 'Stay close to',
    accent: 'your school',
    blurb: 'One account for grades, attendance, report cards and messages from the school.',
    benefits: [
      'Parents follow their children’s progress',
      'Teachers manage classes, grades and attendance',
      'Students see their classes, work and grades',
      'Your school admin approves every account',
    ],
  },
  parent: {
    eyebrow: 'Parent account',
    heading: 'Follow your child’s',
    accent: 'progress',
    blurb: 'See grades, attendance and report cards as soon as the school publishes them.',
    benefits: [
      'Grades and feedback as they are published',
      'Daily attendance for each of your children',
      'Report cards and progress reports to download',
      'Switch between children in one account',
    ],
  },
  teacher: {
    eyebrow: 'Teacher & staff account',
    heading: 'Everything you need to',
    accent: 'run your classes',
    blurb: 'Gradebook, attendance, report cards and your timetable in one place.',
    benefits: [
      'Gradebook with weighted assessments',
      'Class and homeroom attendance',
      'Report card and progress report comments',
      'Your schedule and school calendar',
    ],
  },
  student: {
    eyebrow: 'Student account',
    heading: 'Your classes, work and grades on',
    accent: 'SchoolMule',
    blurb: 'Ask your school for an account. Once they approve it, you get an email to set it up.',
    benefits: [
      'Your classes and what’s due',
      'Turn in work and see feedback',
      'Your grades as teachers publish them',
      'Sign in with Google or your school email',
    ],
  },
}


/** Per-role wiring for the two signup forms: which copy, and how to switch roles. */
export const SIGNUP_ROLE_PAGES: Record<
  SignupRole,
  { variant: SignupVariant; backLabel: string; altPrompt: string; altLabel: string; altSegment: string }
> = {
  PARENT: {
    variant: 'parent',
    backLabel: 'Not a parent?',
    altPrompt: 'School staff?',
    altLabel: 'Sign up as a teacher instead',
    altSegment: 'teacher',
  },
  TEACHER: {
    variant: 'teacher',
    backLabel: 'Not staff?',
    altPrompt: 'Here for your child?',
    altLabel: 'Sign up as a parent instead',
    altSegment: 'parent',
  },
}
