'use client'
// The search box above a list. Filled rather than outlined, so it reads as
// part of the page.

import type { ComponentPropsWithoutRef } from 'react'
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'

interface SearchFieldProps extends Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'value' | 'onChange'> {
  /** Read out, and the placeholder unless one is given. */
  label: string
  value: string
  onChange: (value: string) => void
}

export default function SearchField({ label, value, onChange, placeholder = label, className = '', ...rest }: SearchFieldProps) {
  return (
    <div className={`relative ${className}`}>
      <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        {...rest}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-transparent bg-fill pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/30 sm:text-sm lg:h-9"
      />
    </div>
  )
}
