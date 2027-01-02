'use client'

// The sign-up page's poster: the school's logo and name, the QR code and the
// link, large, on one page. Print opens the browser's dialog; only the poster
// prints.

import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline'
import SchoolLogo from '@/components/branding/SchoolLogo'
import PrintShell from '@/components/shop/orders/PrintShell'
import { downloadQr, qrImageSrc } from '@/components/shop/ShopQr'
import { ShopBack } from '@/components/shop/shopUi'
import PageHeader, { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { SIGN_UP_PAGE_PATH } from '@/lib/schoolSetup'
import { resolveSchoolLogo, userSchoolName } from '@/lib/schoolUtils'
import { linkLabel } from '@/lib/shop'
import { useUserStore } from '@/store/useUserStore'
import { useNoteShared, useSignupQr } from './useSignupShare'

export default function SignupPoster() {
  const user = useUserStore((s) => s.user)
  const { qr, failed, retry } = useSignupQr()
  const noteShared = useNoteShared()
  const name = userSchoolName(user) ?? 'Your school'

  const header = (
    <PageHeader
      title="Sign-up poster"
      back={<ShopBack href={SIGN_UP_PAGE_PATH}>Sign-up page</ShopBack>}
      actions={(
        <button
          type="button"
          disabled={!qr}
          onClick={() => {
            if (!qr) return
            downloadQr(qr, `${name} sign-up`)
            noteShared()
          }}
          className={headerButton}
        >
          <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download QR code
        </button>
      )}
      primary={(
        <button
          type="button"
          disabled={!qr}
          onClick={() => {
            noteShared()
            window.print()
          }}
          className={headerPrimary}
        >
          <PrinterIcon className="h-4 w-4" aria-hidden="true" />Print
        </button>
      )}
    />
  )

  return (
    <PrintShell
      header={header}
      toolbar={<p className="text-sm text-slate-500">Put it up by the office or send it home. A phone’s camera opens your sign-up page.</p>}
      width="max-w-3xl"
      pageStyle="@page { size: portrait; margin: 15mm; }"
    >
      {failed ? (
        <p role="alert" className="text-sm text-slate-700 print:hidden">
          The QR code didn’t load, so there’s nothing to print yet.{' '}
          <button type="button" onClick={retry} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
        </p>
      ) : (
        <section
          aria-label="Poster"
          className="flex flex-col items-center gap-6 rounded-2xl border border-line bg-white px-6 py-10 text-center print:rounded-none print:border-0 print:py-0"
        >
          {/* Without a logo the name stands alone: the initial's coloured square doesn't print. */}
          {resolveSchoolLogo(user.school, user.schoolLogoUrl) && (
            <SchoolLogo schoolCode={user.school} logoUrl={user.schoolLogoUrl} name={name} size={112} />
          )}
          <div className="space-y-2">
            <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl print:text-5xl">{name}</h2>
            <p className="text-lg text-slate-600 print:text-2xl">Scan to join us on SchoolMule.</p>
          </div>
          <div className="aspect-square w-full max-w-[22rem] rounded-2xl border-4 border-slate-900 bg-white p-4 print:max-w-[13cm]">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image
              <img src={qrImageSrc(qr.svg)} alt={`QR code for ${name}’s sign-up page`} className="h-full w-full" />
            ) : (
              <span className="block h-full w-full rounded-lg bg-fill motion-safe:animate-pulse" aria-hidden="true" />
            )}
          </div>
          {qr && (
            <div className="space-y-2">
              <p className="text-base text-slate-600 print:text-xl">Or go to</p>
              <p className="break-all text-xl font-semibold text-slate-900 print:text-2xl">{linkLabel(qr.url)}</p>
            </div>
          )}
        </section>
      )}
    </PrintShell>
  )
}
