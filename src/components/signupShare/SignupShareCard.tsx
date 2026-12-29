'use client'

// A school's sign-up page, ready to hand out: its link to copy, and its QR
// code to download or print as a poster. On Get started and on Admin Panel →
// Sign-up page.

import Link from 'next/link'
import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { LinkField } from '@/components/shop/CopyLink'
import { downloadQr, qrImageSrc } from '@/components/shop/ShopQr'
import { SIGN_UP_POSTER_PATH, signupPath } from '@/lib/schoolSetup'
import { useNoteShared, useSignupQr } from './useSignupShare'

interface Props {
  /** The end of the address: "maplegrove". */
  slug: string
  schoolName: string
  /** The link, code or poster was taken, and the server knows. */
  onShared?: () => void
  /** In a narrow column. */
  compact?: boolean
}

const button =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-0'

export default function SignupShareCard({ slug, schoolName, onShared, compact = false }: Props) {
  const { qr, failed, retry } = useSignupQr()
  const noteShared = useNoteShared(onShared)

  return (
    <div className="space-y-4">
      <LinkField path={signupPath(slug)} viewLabel="View page" ariaLabel="Link to your sign-up page" onCopy={noteShared} stacked={compact} />
      {failed ? (
        <p role="alert" className="text-sm text-slate-600">
          The QR code didn’t load.{' '}
          <button type="button" onClick={retry} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
        </p>
      ) : (
        <div className="flex items-center gap-4">
          <div className={`flex shrink-0 items-center justify-center rounded-xl border border-line bg-white p-1.5 ${compact ? 'h-24 w-24' : 'h-32 w-32'}`}>
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image
              <img src={qrImageSrc(qr.svg)} alt={`QR code for ${schoolName}’s sign-up page`} className="h-full w-full" />
            ) : (
              <span className="h-full w-full rounded-lg bg-fill motion-safe:animate-pulse" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 space-y-2.5">
            {!compact && <p className="text-sm text-slate-600">A phone’s camera opens your sign-up page from this code.</p>}
            <div className={`flex gap-2 ${compact ? 'flex-col items-stretch' : 'flex-wrap'}`}>
              <button
                type="button"
                className={button}
                disabled={!qr}
                onClick={() => {
                  if (!qr) return
                  downloadQr(qr, `${schoolName} sign-up`)
                  noteShared()
                }}
              >
                <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download QR code
              </button>
              <Link href={SIGN_UP_POSTER_PATH} className={button}>
                <PrinterIcon className="h-4 w-4" aria-hidden="true" />Print poster
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
