// src/components/classes/stream/FirstSteps.tsx
// What a new class still needs, at the top of its Stream: students, and
// something to mark. Each goes once it is done.

import type { ComponentType, SVGProps } from 'react'
import Link from 'next/link'
import { ClipboardDocumentListIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { classHref, newItemHref } from '@/lib/classroomRoutes'
import type { FirstStep } from '@/lib/classFirstSteps'

interface Step {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  title: string
  why: string
  action: string
  href: (classId: string) => string
}

const STEPS: Record<FirstStep, Step> = {
  students: {
    icon: UserPlusIcon,
    title: 'Add your students',
    why: 'Nobody is in this class yet.',
    action: 'Add students',
    href: (classId) => classHref(classId, 'settings', {}, '#students'),
  },
  assessment: {
    icon: ClipboardDocumentListIcon,
    title: 'Create your first assessment',
    why: 'A test, quiz or project you’ll mark. It gets its own column in Grades.',
    action: 'Create assessment',
    href: (classId) => newItemHref(classId, 'assessment', { from: 'grades' }),
  },
}

export default function FirstSteps({ classId, steps }: { classId: string; steps: readonly FirstStep[] }) {
  if (!steps.length) return null
  return (
    <section aria-label="Get this class ready" className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white px-5">
      {steps.map((id, i) => {
        const { icon: Icon, title, why, action, href } = STEPS[id]
        return (
          <div key={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-soft">
              <Icon className="h-5 w-5 text-cyan-800" aria-hidden="true" />
            </span>
            <div className="min-w-[12rem] flex-1">
              <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
              <p className="text-sm text-slate-600">{why}</p>
            </div>
            <Link href={href(classId)} className={i === 0 ? headerPrimary : headerButton}>{action}</Link>
          </div>
        )
      })}
    </section>
  )
}
