'use client'

// Get started, the left column: bringing people in, as large actions that open
// where they are. The one to do next is the filled one.

import { useState, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { AcademicCapIcon, UserGroupIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import UserFormModal from '@/components/adminUsers/UserFormModal'
import ClassAddModal from '@/components/classes/add/classAddModal'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import StudentAddModal from '@/components/student/add/studentAddModal'
import { nextPeople } from '@/lib/schoolSetup'
import type { SchoolSetup } from '@/services/types/schoolSetup'

type ActionId = 'students' | 'classes' | 'staff'

interface Action {
  id: ActionId
  icon: ComponentType<SVGProps<SVGSVGElement>>
  title: string
  text: string
  button: string
}

const actionsFor = (setup: SchoolSetup): Action[] => [
  {
    id: 'students',
    icon: UserGroupIcon,
    title: 'Add your students',
    text: 'A name and a grade is enough to start. The rest can be filled in later.',
    button: 'Add a student',
  },
  {
    id: 'classes',
    icon: AcademicCapIcon,
    title: 'Create your classes',
    text: setup.steps.staff === 0
      ? 'One for each subject in a grade. Every class has a teacher, so invite yours first.'
      : 'One for each subject in a grade, with its teacher.',
    button: 'Create a class',
  },
  {
    id: 'staff',
    icon: UserPlusIcon,
    title: 'Invite your staff',
    text: 'Teachers and office staff each get an email to set up their account.',
    button: 'Invite someone',
  },
]

interface Props {
  setup: SchoolSetup
  /** Someone or something was added: count again. */
  onAdded: () => void
  /** Where lists are dropped, once the server can read them. Nothing passes one yet. */
  listImport?: ReactNode
}

export default function NextSteps({ setup, onAdded, listImport }: Props) {
  const [open, setOpen] = useState<ActionId | null>(null)
  const close = () => setOpen(null)
  const next = nextPeople(setup)

  return (
    <section aria-label="Bring everyone in" className="min-w-0">
      {setup.features.listImport && listImport}
      <ul className="border-t border-line">
        {actionsFor(setup).map(({ id, icon: Icon, title, text, button }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-5">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${id === next ? 'bg-accent-soft text-accent' : 'bg-fill text-slate-500'}`}>
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <h2 className="font-display text-lg font-semibold text-slate-900">{title}</h2>
              <p className="max-w-[52ch] text-pretty text-sm text-slate-600">{text}</p>
            </div>
            <button type="button" onClick={() => setOpen(id)} className={`${id === next ? headerPrimary : headerButton} max-sm:w-full`}>
              {button}
            </button>
          </li>
        ))}
      </ul>

      <StudentAddModal isOpen={open === 'students'} onClose={close} onAdd={onAdded} />
      {open === 'classes' && <ClassAddModal isOpen onClose={close} onAdd={onAdded} />}
      {open === 'staff' && <UserFormModal isOpen onClose={close} onSaved={onAdded} />}
    </section>
  )
}
