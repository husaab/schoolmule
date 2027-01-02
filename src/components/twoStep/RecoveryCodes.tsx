'use client'
// The ten recovery codes, the one time they can be seen.

import { useState } from 'react'
import { ArrowDownTrayIcon, CheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline'
import { copyText } from '@/components/shop/CopyLink'
import { Button } from '@/components/shared/modalKit'
import { RECOVERY_INTRO, recoveryFile } from '@/lib/twoStep'

export default function RecoveryCodes({ codes, email }: { codes: string[]; email: string }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const download = () => {
    const url = URL.createObjectURL(new Blob([recoveryFile(codes, email)], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'schoolmule-recovery-codes.txt'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-slate-600">{RECOVERY_INTRO}</p>
      <ul aria-label="Recovery codes" className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-xl bg-slate-50 px-5 py-4 font-mono text-[15px] text-slate-900 sm:grid-cols-2">
        {codes.map((code) => <li key={code} className="select-all tracking-wide">{code}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => void copyText(codes.join('\n')).then(setCopied)}>
          {copied ? <CheckIcon className="h-4 w-4" /> : <ClipboardDocumentIcon className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button type="button" variant="secondary" onClick={download}>
          <ArrowDownTrayIcon className="h-4 w-4" />
          Download
        </Button>
      </div>
      {copied === false && <p role="alert" className="text-sm text-rose-700">Your browser didn&apos;t allow copying. Download them, or write them down.</p>}
    </div>
  )
}
