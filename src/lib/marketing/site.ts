// One place for the facts the marketing pages repeat: links, the film's
// chapters, and the claims the founder has approved. The research behind
// every choice is in docs/research/landing-revamp (README.md and plan.md).

export const SITE_URL = 'https://schoolmule.ca'
export const CONTACT_EMAIL = 'info@schoolmule.ca'
export const CALENDLY_URL = 'https://calendly.com/husseinsaab14/30min'
// The Calendly event itself is 15 minutes (its link says 30min); outreach emails say 15 too.
export const DEMO_MINUTES = 15
export const FOUNDER = {
  name: 'Hussein Saab',
  firstName: 'Hussein',
  // A square crop of the founder's headshot, for the founder note. Set to null
  // to show initials.
  photo: '/marketing/founder.jpg' as string | null,
}

/** The founder's own words, wherever the site shows them (components/marketing/FounderNote). */
export const FOUNDER_QUOTE =
  'I build SchoolMule, and I work with every school directly: setting up your classes, your report card and your staff. When something isn’t right, you email me.'

// The app's store listings (components/marketing/StoreBadges). The App Store
// link has no country code, so Apple opens each visitor's own storefront.
// Google Play lists the app in Canada and the US only.
export const APP_STORE_URL = 'https://apps.apple.com/app/id6825004676'
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.schoolmule.app'

// The only usage claim the founder has approved (2026-10-25). No counts, no
// school names, no quotes until a school agrees to be named.
export const USAGE_CLAIM = 'In daily use at Ontario schools'

// The four views and their colours (the film's role tones).
export type ViewKey = 'leaders' | 'teachers' | 'parents' | 'students'

export const VIEW_COLOURS: Record<ViewKey, { dot: string; text: string; wash: string; ring: string }> = {
  leaders: { dot: 'bg-leaders', text: 'text-leaders', wash: 'bg-[#eef5f8]', ring: 'ring-leaders/25' },
  teachers: { dot: 'bg-teachers', text: 'text-teachers-ink', wash: 'bg-[#ecf8fb]', ring: 'ring-teachers/30' },
  parents: { dot: 'bg-parents', text: 'text-parents-ink', wash: 'bg-[#fff6ea]', ring: 'ring-parents/30' },
  students: { dot: 'bg-students', text: 'text-students-ink', wash: 'bg-[#f1f1ff]', ring: 'ring-students/25' },
}

// The film (remotion/src/demo), 1:41. Loops under public/videos/chapters are
// silent cuts of it; the full film with sound plays only when asked for.
export const FILM = {
  src1080: '/videos/schoolmule-demo-1080p.mp4',
  src720: '/videos/schoolmule-demo-720p.mp4',
  poster: '/videos/schoolmule-demo-poster.jpg',
  length: '1:41',
  seconds: 101,
  // With its time zone, which Google asks for (Search Console, Videos).
  uploadDate: '2026-10-24T09:00:00-04:00',
}

export interface Chapter {
  key: 'teachers' | 'students' | 'parents' | 'reply' | 'phones' | 'office'
  label: string
  start: number
  end: number
  /** Silent loop and its first frame, for chapters a page plays on its own. */
  loop?: string
  poster?: string
}

export type PlayableChapter = Chapter & { loop: string; poster: string }

export const CHAPTERS: Chapter[] = [
  { key: 'teachers', label: 'Teachers', start: 15, end: 38, loop: '/videos/chapters/teacher.mp4', poster: '/videos/chapters/teacher.jpg' },
  { key: 'students', label: 'Students', start: 38, end: 54, loop: '/videos/chapters/student.mp4', poster: '/videos/chapters/student.jpg' },
  { key: 'parents', label: 'Parents', start: 54, end: 69, loop: '/videos/chapters/parent.mp4', poster: '/videos/chapters/parent.jpg' },
  { key: 'reply', label: 'The reply', start: 69, end: 77 },
  { key: 'phones', label: 'On phones', start: 77, end: 81 },
  { key: 'office', label: 'The office', start: 81, end: 88, loop: '/videos/chapters/office.mp4', poster: '/videos/chapters/office.jpg' },
]

export const chapter = (key: 'teachers' | 'students' | 'parents' | 'office') => CHAPTERS.find((c) => c.key === key) as PlayableChapter

export const HERO_LOOP = { src: '/videos/chapters/hero.mp4', srcSmall: '/videos/chapters/hero-sm.mp4', poster: FILM.poster }

export const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// Navigation. Overview first in every list (founder's rule).
export const PRODUCT_LINKS = [
  { href: '/product', label: 'Overview', blurb: 'Everything SchoolMule does' },
  { href: '/for/school-leaders', label: 'School leaders', blurb: 'Principals, owners and office staff', view: 'leaders' as ViewKey },
  { href: '/for/teachers', label: 'Teachers', blurb: 'Attendance, grades and families', view: 'teachers' as ViewKey },
  { href: '/for/parents', label: 'Parents', blurb: 'Grades, messages and the week', view: 'parents' as ViewKey },
  { href: '/for/students', label: 'Students', blurb: 'Classwork, quizzes and feedback', view: 'students' as ViewKey },
]

/** The pages about one part of SchoolMule. Under /features and not /product, which installed apps claim: a phone would open the app, which has no such page. */
export const FEATURE_LINKS = [
  { href: '/features/gradebook', label: 'Gradebook' },
  { href: '/features/report-cards', label: 'Report cards' },
  { href: '/features/registration', label: 'Online registration' },
]

export const SCHOOL_LINKS = [
  { href: '/for/private-schools', label: 'Private schools' },
  { href: '/for/new-schools', label: 'New schools' },
  { href: '/for/islamic-schools', label: 'Islamic schools' },
  { href: '/for/christian-schools', label: 'Christian schools' },
  { href: '/for/montessori-schools', label: 'Montessori schools' },
  { href: '/for/micro-schools', label: 'Micro-schools' },
  { href: '/high-school', label: 'High schools (coming)' },
]

/** The footer's reading list. */
export const RESOURCE_LINKS = [
  { href: '/guides', label: 'All guides' },
  { href: '/guides/start-a-private-school-in-ontario', label: 'Start a private school' },
  { href: '/guides/new-school-records-checklist', label: 'New school checklist' },
  { href: '/guides/ontario-private-school-report-cards', label: 'Ontario report cards' },
  { href: '/guides/school-management-software-cost', label: 'What software costs' },
  { href: '/compare', label: 'Compare SchoolMule' },
]

// Someone signed in who opens one of these goes home instead (lib/websiteVisit).
export const MARKETING_PAGES = [
  '/',
  '/product',
  '/features/gradebook',
  '/features/report-cards',
  '/features/registration',
  '/pricing',
  '/for/school-leaders',
  '/for/teachers',
  '/for/parents',
  '/for/students',
  '/for/private-schools',
  '/for/new-schools',
  '/for/islamic-schools',
  '/for/christian-schools',
  '/for/montessori-schools',
  '/for/micro-schools',
  '/about',
  '/demo',
  '/contact',
] as const

// Pages for anyone, signed in or not: a teacher whose school uses SchoolMule
// can open a guide or the timetable generator from Google without being sent
// to the dashboard.
export const OPEN_PAGES = [
  '/timetable-generator',
  '/guides',
  '/guides/start-a-private-school-in-ontario',
  '/guides/new-school-records-checklist',
  '/guides/ontario-private-school-report-cards',
  '/guides/school-management-software-cost',
  '/compare',
  '/compare/dreamclass',
  '/compare/gradelink',
  '/compare/edsby',
  '/compare/google-classroom-and-spreadsheets',
  '/high-school',
  '/privacy',
  '/terms',
] as const

export type WebsitePage = (typeof MARKETING_PAGES)[number] | (typeof OPEN_PAGES)[number]

// When each page's words last changed, for the sitemap's <lastmod>. Google
// only trusts lastmod when it is accurate, so bump a page's date when you
// change what it says (not for styling), and add new pages here.
export const PAGE_UPDATED: Record<WebsitePage, string> = {
  '/': '2027-01-02',
  '/product': '2027-01-02',
  '/features/gradebook': '2027-01-02',
  '/features/report-cards': '2027-01-02',
  '/features/registration': '2027-01-02',
  '/pricing': '2027-01-02',
  '/for/school-leaders': '2027-01-02',
  '/for/teachers': '2027-01-02',
  '/for/parents': '2027-01-02',
  '/for/students': '2026-11-27',
  '/for/private-schools': '2027-01-02',
  '/for/new-schools': '2027-01-02',
  '/for/islamic-schools': '2027-01-02',
  '/for/christian-schools': '2027-01-02',
  '/for/montessori-schools': '2027-01-02',
  '/for/micro-schools': '2027-01-02',
  '/guides': '2027-01-02',
  '/guides/start-a-private-school-in-ontario': '2027-01-02',
  '/guides/new-school-records-checklist': '2027-01-02',
  '/guides/ontario-private-school-report-cards': '2027-01-02',
  '/guides/school-management-software-cost': '2027-01-02',
  '/compare': '2027-01-02',
  '/compare/dreamclass': '2027-01-02',
  '/compare/gradelink': '2027-01-02',
  '/compare/edsby': '2027-01-02',
  '/compare/google-classroom-and-spreadsheets': '2027-01-02',
  '/high-school': '2027-01-02',
  '/about': '2027-01-02',
  '/demo': '2026-12-30',
  '/contact': '2026-10-25',
  '/timetable-generator': '2027-01-02',
  '/privacy': '2027-01-02',
  '/terms': '2026-10-25',
}

/** "January 2, 2027", for a page that says when it was last checked. */
export const longDate = (iso: string): string =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
