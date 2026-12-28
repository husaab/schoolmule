// The panel's colours: teal for staff, the parent portal's amber for
// a parent, so Muley looks at home in either portal.

// Every class is written out in full so Tailwind finds it. MuleyChangeCard
// keeps its own cyan: only staff are ever shown a change to save.
export type MuleyTone = {
  header: string
  headerText: string
  bubble: string
  send: string
  starter: string
  /** The Ask Muley button while the panel is open. */
  launcherOpen: string
  /** The Ask Muley button's keyboard focus ring. */
  launcherFocus: string
  /** An "Open <page> →" button. */
  link: string
  /** An option to tap, and the one picked. */
  choice: string
  choicePicked: string
  /** The dots of a list in Muley's words. */
  bullet: string
  /** A step still running, an image uploading, a recording turning into text. */
  spinner: string
  /** A step that finished. */
  done: string
  /** The dots while Muley thinks. */
  thinking: string
  /** The message box while it has focus. */
  focus: string
  /** The paperclip under the pointer. */
  attachHover: string
}

const STAFF: MuleyTone = {
  header: 'border-cyan-100 bg-accent-soft',
  headerText: 'text-cyan-800',
  bubble: 'border-cyan-100 bg-accent-soft',
  send: 'bg-accent hover:bg-accent-strong',
  starter: 'border-cyan-100 text-cyan-900 hover:border-cyan-300 hover:bg-cyan-50',
  launcherOpen: 'bg-accent-soft hover:bg-cyan-200',
  launcherFocus: 'focus-visible:ring-cyan-300',
  link: 'bg-accent hover:bg-accent-strong focus-visible:ring-cyan-300',
  choice: 'border-cyan-200 bg-white text-cyan-800 hover:bg-cyan-50',
  choicePicked: 'border-cyan-500 bg-cyan-50 text-cyan-800',
  bullet: 'marker:text-cyan-600',
  spinner: 'border-cyan-200 border-t-cyan-600',
  done: 'text-teal-600',
  thinking: 'bg-cyan-500',
  focus: 'focus-within:border-cyan-300 focus-within:ring-cyan-100',
  attachHover: 'hover:text-cyan-700',
}

const PARENT: MuleyTone = {
  header: 'border-amber-100 bg-amber-50',
  headerText: 'text-amber-800',
  bubble: 'border-amber-100 bg-amber-50',
  send: 'bg-amber-700 hover:bg-amber-800',
  starter: 'border-amber-100 text-amber-900 hover:border-amber-300 hover:bg-amber-50',
  launcherOpen: 'bg-amber-100 hover:bg-amber-200',
  launcherFocus: 'focus-visible:ring-amber-300',
  link: 'bg-amber-700 hover:bg-amber-800 focus-visible:ring-amber-300',
  choice: 'border-amber-200 bg-white text-amber-800 hover:bg-amber-50',
  choicePicked: 'border-amber-500 bg-amber-50 text-amber-800',
  bullet: 'marker:text-amber-600',
  spinner: 'border-amber-200 border-t-amber-600',
  done: 'text-orange-600',
  thinking: 'bg-amber-500',
  focus: 'focus-within:border-amber-300 focus-within:ring-amber-100',
  attachHover: 'hover:text-amber-700',
}

export const muleyTone = (role: string | null | undefined): MuleyTone => (role === 'PARENT' ? PARENT : STAFF)
