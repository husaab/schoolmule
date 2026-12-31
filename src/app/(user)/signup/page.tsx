'use client'

import { FC, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRightIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { getSchoolSlug, type SignupSchool } from '@/lib/schoolUtils'
import { useSchoolSearch } from '@/hooks/useSignupSchools'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import SchoolPickerGrid from '@/components/signup/SchoolPickerGrid'
import { SignupFrame } from '@/components/signup/SignupShell'

const choiceClass =
  'flex flex-[1_1_220px] cursor-pointer flex-col gap-1 rounded-2xl border-2 bg-white px-[18px] py-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2'

/**
 * Step 1 of signup: joining a school, or starting one? Joining is chosen, and
 * its directory is right below: the schools of the public GET /public/schools
 * (the built-in SIGNUP_SCHOOLS until it arrives), and by search the ones that
 * aren't listed. Picking a school deep-links to /signup/[schoolSlug] to create
 * the account. Starting one goes to /start.
 */
const SignupDirectoryPage: FC = () => {
  const router = useRouter()
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const { schools, searching, failed, retry } = useSchoolSearch(query)

  const handleSelect = (school: SignupSchool) => {
    router.push(`/signup/${getSchoolSlug(school.schoolCode)}`)
  }

  return (
    <SignupFrame variant="directory" maxWidth="max-w-xl">
      <div className="space-y-6">
        <div>
          <h2 className="mb-2 text-2xl font-bold text-slate-900 lg:text-3xl">Sign up</h2>
          <p className="text-base text-slate-600">Which one are you?</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" aria-current="true" onClick={() => search.current?.focus()} className={`${choiceClass} border-accent`}>
            <span className="text-base font-semibold text-slate-900">I’m joining my school</span>
            <span className="text-sm text-slate-600">Parent, teacher or student</span>
          </button>
          <Link
            href="/start"
            onClick={() => trackEvent('start_click', { from: 'signup' })}
            className={`${choiceClass} border-slate-200 hover:border-slate-300`}
          >
            <span className="flex items-center justify-between gap-2 text-base font-semibold text-slate-900">
              I’m starting a school
              <ArrowRightIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            </span>
            <span className="text-sm text-slate-600">Principal or office staff</span>
            <span className="text-sm text-slate-600">Free for 30 days</span>
          </Link>
        </div>

        <div>
          <label htmlFor="school-search" className="mb-4 block text-sm font-semibold text-slate-700">Find your school</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <MagnifyingGlassIcon className="w-5 h-5 text-slate-400" aria-hidden="true" />
            </div>
            <input
              ref={search}
              id="school-search"
              type="text"
              autoComplete="off"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search schools..."
              aria-describedby="school-search-hint"
              className="w-full pl-12 pr-4 py-3 text-slate-800 bg-white border-2 border-slate-200 rounded-xl focus:border-cyan-500 focus:ring-0 focus:outline-none transition-colors placeholder:text-slate-400"
            />
          </div>
          <p id="school-search-hint" className="mb-4 mt-2 text-sm text-slate-600">Not every school is listed. Type its name to find it.</p>

          <SchoolPickerGrid
            schools={schools}
            hasQuery={query.trim().length > 0}
            searching={searching}
            failed={failed}
            onRetry={retry}
            onSelect={handleSelect}
          />
        </div>
      </div>
    </SignupFrame>
  )
}

export default SignupDirectoryPage
