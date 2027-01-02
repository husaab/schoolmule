// src/lib/adminTools.ts
// Every tool on the admin panel page, in groups (adminTools.test.ts).
//
// The first three groups are the sidebar's Admin Panel dropdown
// (lib/adminPanelNav), read by href, so a tool's name on this page is always
// the name in the sidebar. The page adds the admin tools that live elsewhere
// in the sidebar (Forms, Tuition) or nowhere (Patch Notes). Every tool is
// filtered by the route rules (lib/permissions), the same ones the sidebar
// and the router read, so a row can never lead to a page that bounces.
//
// Pure and icon-free (icons are keys each platform resolves, the same
// pictures as the sidebar's), so the app copies this file unchanged.

import { ADMIN_PANEL_GROUPS, type PanelFeatures } from '@/lib/adminPanelNav'
import { canOpenPath, type AccessUser } from '@/lib/permissions'

export const ADMIN_TOOL_ICONS = [
  'users',
  'lock',
  'key',
  'shield',
  'family',
  'chat',
  'cog',
  'calendar',
  'photo',
  'document',
  'table',
  'clock',
  'book',
  'forms',
  'shop',
  'finance',
  'sparkles',
  'contacts',
  'bell',
  'trophy',
  'tag',
  'qr',
  'import',
  'plan',
  'course',
  'marks',
  'log',
  'grading',
] as const
export type AdminToolIcon = (typeof ADMIN_TOOL_ICONS)[number]

export type AdminToolGroupKey = 'people' | 'setup' | 'highSchool' | 'planning' | 'formsFinance' | 'product'

/** The Shop tool opens Orders; before slice 3 it opened Products. */
export const SHOP_TOOL_HREF = '/admin-panel/shop/orders'
export const SHOP_TOOL_OLD_HREF = '/admin-panel/shop/products'

/** The group's hue: it marks which group a tool is in, never whether something is wrong. */
export type AdminToolTone = 'cyan' | 'violet' | 'sky' | 'indigo' | 'teal' | 'slate'

export type AdminTool = {
  href: string
  label: string
  group: AdminToolGroupKey
  /** What the tool is for, in a line. Shown when there is no live status. */
  description: string
  /** Other words people search with: older names, synonyms. */
  keywords: readonly string[]
  icon: AdminToolIcon
  /** Listed only where the server has this on. */
  feature?: keyof PanelFeatures
}

export type AdminToolGroup = {
  key: AdminToolGroupKey
  label: string
  tone: AdminToolTone
  tools: AdminTool[]
}

type ToolMeta = Pick<AdminTool, 'description' | 'keywords' | 'icon'>

// Keyed by href. Every item of the sidebar's dropdown needs an entry (the test checks).
const META: Record<string, ToolMeta> = {
  '/admin-panel/users': {
    description: 'Everyone at your school. Add, edit or archive accounts and set roles.',
    keywords: ['manage users', 'accounts', 'staff', 'teachers', 'parents', 'invite', 'archive'],
    icon: 'users',
  },
  '/admin-panel/staff-directory': {
    description: 'The staff list families see in the parent portal: roles, homerooms, contact details and hours.',
    keywords: ['staff list', 'directory', 'contact list', 'parent portal', 'phone numbers', 'contact hours', 'teachers'],
    icon: 'contacts',
  },
  '/admin-panel/roles': {
    description: 'Custom staff roles and what each one can see and do.',
    keywords: ['roles & permissions', 'permissions', 'access'],
    icon: 'lock',
  },
  '/admin-panel/student-accounts': {
    description: 'Invite students, record consent and print QR sign-in cards.',
    keywords: ['student logins', 'invites', 'qr cards', 'consent', 'classroom'],
    icon: 'key',
  },
  '/admin-panel/sign-up-page': {
    description: 'Your school’s own sign-up link, with a QR code and a poster to print.',
    keywords: ['signup page', 'signup link', 'qr code', 'poster', 'share', 'join'],
    icon: 'qr',
  },
  '/admin-panel/approvals': {
    description: 'New signups waiting to be let in, and student account requests.',
    keywords: ['manage user approvals', 'approve', 'signups', 'pending', 'registrations'],
    icon: 'shield',
  },
  '/admin-panel/relations': {
    description: 'Which parents are linked to which students.',
    keywords: ['parent-student relations', 'guardians', 'families', 'links'],
    icon: 'family',
  },
  '/admin-panel/messages': {
    description: 'Every conversation between families and staff, to read and reply to.',
    keywords: ['conversations', 'inbox', 'replies', 'parents'],
    icon: 'chat',
  },
  '/admin-panel/school-settings': {
    description: 'School years, terms and their dates.',
    keywords: ['terms', 'school year', 'academic year', 'new year', 'rollover', 'next term', 'term 2', 'logo'],
    icon: 'cog',
  },
  '/admin-panel/billing': {
    description: 'Your school’s plan, when it renews, and its invoices.',
    keywords: ['subscription', 'trial', 'upgrade', 'renewal', 'invoices', 'receipts', 'cancel'],
    icon: 'plan',
  },
  '/admin-panel/import': {
    description: 'Add students, staff and classes from your own spreadsheets, and undo an import.',
    keywords: ['import', 'upload', 'spreadsheet', 'excel', 'csv', 'student list', 'class list', 'files'],
    icon: 'import',
  },
  '/admin-panel/school-calendar': {
    description: 'Holidays, PA days and school events.',
    keywords: ['holidays', 'pa days', 'events', 'closures'],
    icon: 'calendar',
  },
  '/admin-panel/bells': {
    description: 'Bells that ring through your speakers at set times.',
    keywords: ['bell system', 'ring', 'pa system', 'bell times', 'recess', 'dismissal'],
    icon: 'bell',
  },
  '/admin-panel/school-assets': {
    description: 'Logo, principal’s signature and school stamp for printed documents.',
    keywords: ['logo', 'signature', 'stamp', 'branding'],
    icon: 'photo',
  },
  '/admin-panel/attendance-reasons': {
    description: 'The reasons for an absence, whether parents can report one, and whether they are told.',
    keywords: ['absence', 'absent', 'late', 'excused', 'unexcused', 'sick', 'reasons', 'report an absence', 'tell parents', 'notify'],
    icon: 'tag',
  },
  '/admin-panel/courses': {
    description: 'The courses you teach in Grades 9 to 12, their credits, and how each mark is made up.',
    keywords: ['course codes', 'ministry codes', 'credits', 'high school', 'secondary', 'mark weights', 'exam weight'],
    icon: 'course',
  },
  '/admin-panel/course-marks': {
    description: 'Reporting periods for Grades 9 to 12, whose marks are in, and locking the final ones.',
    keywords: ['midterm', 'final marks', 'reporting periods', 'lock marks', 'submit marks', 'high school', 'credits', 'report card marks'],
    icon: 'marks',
  },
  '/admin-panel/certificate-templates': {
    description: 'Design the certificates printed from Student Views, in your school’s colours.',
    keywords: ['certificates', 'awards', 'honour roll', 'certificate design'],
    icon: 'trophy',
  },
  '/admin-panel/grading': {
    description: 'Letters or percentages for each grade, where each letter starts, and how JK and SK are rated.',
    keywords: ['letter grades', 'percentages', 'grading scale', 'cut-offs', 'what is an a', 'pass mark', 'jk', 'sk', 'kindergarten', 'ratings', 'skills', 'levels'],
    icon: 'grading',
  },
  '/admin-panel/report-templates': {
    description: 'Design report cards and progress reports, and pick which prints for each grade.',
    keywords: ['report cards', 'progress reports', 'designer', 'layout'],
    icon: 'document',
  },
  '/admin-panel/activity': {
    description: 'Who changed a mark, a student, an account or a setting, what it was before, and who signed in.',
    keywords: ['audit log', 'history', 'who changed', 'sign-ins', 'logins', 'failed sign-ins', 'changes', 'security'],
    icon: 'log',
  },
  '/admin-panel/muley': {
    description: 'Every change Muley prepared: who asked, who saved or undid it, and what changed.',
    keywords: ['assistant', 'ai', 'muley log', 'changes', 'audit'],
    icon: 'sparkles',
  },
  '/admin-panel/schedule-planner': {
    description: 'Build and publish weekly timetables from teacher availability.',
    keywords: ['timetable', 'bell times', 'scheduling', 'generate'],
    icon: 'table',
  },
  '/school-schedule': {
    description: 'The published whole-school timetable.',
    keywords: ['timetable', 'who is where'],
    icon: 'calendar',
  },
  '/admin-panel/agendas': {
    description: 'Compose and print the yearly student agenda book.',
    keywords: ['agenda book', 'planner book', 'print'],
    icon: 'book',
  },
  '/admin-panel/parent-teacher-meetings': {
    description: 'Set the days and hours, open booking, and see each teacher’s day.',
    keywords: ['ptm', 'interviews', 'conferences', 'bookings'],
    icon: 'clock',
  },
}

const NAV_GROUP_KEYS: Record<string, { key: AdminToolGroupKey; tone: AdminToolTone }> = {
  People: { key: 'people', tone: 'cyan' },
  'School setup': { key: 'setup', tone: 'violet' },
  'High school': { key: 'highSchool', tone: 'sky' },
  Planning: { key: 'planning', tone: 'indigo' },
}

const navGroups: AdminToolGroup[] = ADMIN_PANEL_GROUPS.map((group) => {
  const { key, tone } = NAV_GROUP_KEYS[group.label] ?? { key: 'people', tone: 'cyan' }
  return {
    key,
    label: group.label,
    tone,
    tools: group.items.map((item) => ({
      href: item.href,
      label: item.label,
      group: key,
      feature: item.feature,
      ...(META[item.href] ?? { description: '', keywords: [], icon: 'cog' }),
    })),
  }
})

const pageOnlyGroups: AdminToolGroup[] = [
  {
    key: 'formsFinance',
    label: 'Forms & finance',
    tone: 'teal',
    tools: [
      {
        href: '/admin-panel/forms',
        label: 'Forms',
        group: 'formsFinance',
        description: 'Forms for families to fill in, and what they sent back.',
        keywords: ['registration', 'submissions', 'surveys', 'statuses'],
        icon: 'forms',
      },
      {
        // Orders first: it's where the office spends its day (slice 3). Pins
        // saved under the old Products href follow it (lib/adminPins).
        href: SHOP_TOOL_HREF,
        label: 'Shop',
        group: 'formsFinance',
        description: 'Your school shop: orders to hand out, and the products, sizes, prices and stock.',
        keywords: ['store', 'orders', 'products', 'uniforms', 'spirit wear', 'stock', 'inventory', 'sizes', 'packing slips'],
        icon: 'shop',
      },
      {
        href: '/finance/tuition',
        label: 'Tuition',
        group: 'formsFinance',
        description: 'Each family’s tuition by month, from QuickBooks.',
        keywords: ['finance', 'quickbooks', 'qbo', 'payments', 'invoices', 'overdue'],
        icon: 'finance',
      },
      {
        href: '/finance/tuition/statements',
        label: 'Tuition statements',
        group: 'formsFinance',
        description: 'Email each family a PDF of what it owes for a month, a term or the year.',
        keywords: ['statement', 'balance', 'owing', 'paid in full', 'term report', 'tuition report', 'email parents'],
        icon: 'finance',
      },
      {
        href: '/finance/payments',
        label: 'Payments',
        group: 'formsFinance',
        description: 'Connect Stripe so families can pay your school online.',
        keywords: ['stripe', 'card', 'fees', 'checkout', 'payouts', 'online payment'],
        icon: 'finance',
      },
    ],
  },
  {
    key: 'product',
    label: 'Product',
    tone: 'slate',
    tools: [
      {
        href: '/admin-panel/patch-notes',
        label: 'Patch Notes',
        group: 'product',
        description: 'Product updates shown to everyone in What’s new.',
        keywords: ['whats new', 'updates', 'release notes', 'changelog'],
        icon: 'sparkles',
      },
    ],
  },
]

export const ADMIN_TOOL_GROUPS: readonly AdminToolGroup[] = [...navGroups, ...pageOnlyGroups]

/** Hrefs of the sidebar items with no META entry: must stay empty (the test checks). */
export const toolsMissingMeta = (): string[] =>
  ADMIN_PANEL_GROUPS.flatMap((g) => g.items.map((i) => i.href)).filter((href) => !META[href])

/** The groups and tools this user can open, with empty groups dropped. */
export const adminToolsFor = (user: AccessUser | null | undefined, features: PanelFeatures = {}): AdminToolGroup[] =>
  ADMIN_TOOL_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => (!t.feature || features[t.feature]) && canOpenPath(t.href, user)) })).filter(
    (g) => g.tools.length > 0,
  )

// ---------------------------------------------------------------------------
// Search

const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/** How well one typed word matches a tool: its name first, then other names, then what it does. */
const tokenScore = (tool: AdminTool, token: string): number => {
  const name = tool.label.toLowerCase()
  if (name.startsWith(token)) return 100
  if (wordsOf(tool.label).some((w) => w.startsWith(token))) return 80
  if (name.includes(token)) return 60
  const keywords = tool.keywords.map((k) => k.toLowerCase())
  if (keywords.some((k) => k.startsWith(token) || wordsOf(k).some((w) => w.startsWith(token)))) return 40
  if (keywords.some((k) => k.includes(token))) return 30
  if (wordsOf(tool.description).some((w) => w.startsWith(token))) return 20
  return 0
}

/** 0 when any typed word misses: every word has to match somewhere. */
export const toolScore = (tool: AdminTool, query: string): number => {
  const tokens = wordsOf(query)
  if (tokens.length === 0) return 0
  let total = 0
  for (const token of tokens) {
    const score = tokenScore(tool, token)
    if (score === 0) return 0
    total += score
  }
  return total
}

/**
 * The tools matching a search, best first (ties keep the page's order), so
 * the first result is the one Enter opens. An empty search matches nothing:
 * the page shows its groups instead.
 */
export const searchTools = (groups: readonly AdminToolGroup[], query: string): AdminTool[] => {
  const ranked = groups
    .flatMap((g) => g.tools)
    .map((tool, order) => ({ tool, order, score: toolScore(tool, query) }))
    .filter((r) => r.score > 0)
  ranked.sort((a, b) => b.score - a.score || a.order - b.order)
  return ranked.map((r) => r.tool)
}

/** The group a tool belongs to, for its name and hue in search results. */
export const groupOf = (groups: readonly AdminToolGroup[], tool: AdminTool): AdminToolGroup | undefined =>
  groups.find((g) => g.key === tool.group)
