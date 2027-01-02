// Students → Export: which columns are ticked, and what the window says. Pure;
// the app has a copy. The columns themselves come from the server, which
// offers only what this person may have.

export type ExportFormat = 'xlsx' | 'csv'
export type ExportGroup = 'student' | 'family' | 'school' | 'private'

export interface ExportColumn {
  key: string
  label: string
  group: ExportGroup
  /** Ticked the first time somebody exports. */
  usual: boolean
}

export const EXPORT_FORMATS = [
  { id: 'xlsx', label: 'Excel' },
  { id: 'csv', label: 'CSV' },
] as const satisfies readonly { id: ExportFormat; label: string }[]

const GROUPS: readonly { id: ExportGroup; label: string; note?: string }[] = [
  { id: 'student', label: 'Student' },
  { id: 'family', label: 'Family' },
  { id: 'school', label: 'Your school’s own fields' },
  { id: 'private', label: 'Private', note: 'Add these only if you need them. They are never ticked for you.' },
]

/** The columns under their headings, without the headings that have none. */
export const columnGroups = (columns: readonly ExportColumn[]) =>
  GROUPS.map((g) => ({ ...g, columns: columns.filter((c) => c.group === g.id) })).filter((g) => g.columns.length > 0)

/** What is ticked when the window opens: last time's columns, else the usual ones. Never a private one. */
export function startingColumns(columns: readonly ExportColumn[], saved: readonly string[] | null): Set<string> {
  const open = columns.filter((c) => c.group !== 'private')
  const again = open.filter((c) => saved?.includes(c.key))
  return new Set((again.length > 0 ? again : open.filter((c) => c.usual)).map((c) => c.key))
}

/** The picked columns in the order of the file. */
export const pickedColumns = (columns: readonly ExportColumn[], picked: ReadonlySet<string>): string[] =>
  columns.filter((c) => picked.has(c.key)).map((c) => c.key)

const people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'student' : 'students'}`

/** Who is in the file: everybody in this list, or only who the search and grade leave. */
export const whoIsExported = (shown: number, total: number, archived: boolean): string =>
  shown === total
    ? `${shown === 1 ? 'The' : 'All'} ${archived ? 'archived' : 'active'} ${shown === 1 ? 'student' : `students (${shown.toLocaleString('en-CA')})`}`
    : `${people(shown)} of ${total.toLocaleString('en-CA')}, as your search and grade show them`

export const exportAction = (n: number): string => `Export ${people(n)}`

/** "students-grade-4-2027-01-02.xlsx" */
export const exportFileName = ({ grade, archived, format, today }: { grade: string; archived: boolean; format: ExportFormat; today: string }): string =>
  `${[archived ? 'archived-students' : 'students', grade && `grade-${grade.toLowerCase()}`, today].filter(Boolean).join('-')}.${format}`
