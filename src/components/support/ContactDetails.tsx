// Help and contact's first part: the ways to reach SchoolMule directly. The
// phone number is for staff only (lib/supportContact showsSupportPhone).
import type { ComponentType, ReactNode, SVGProps } from 'react'
import { ChatBubbleLeftRightIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import PageSection from '@/components/shell/PageSection'
import { headerButton } from '@/components/shell/PageHeader'
import { SUPPORT_EMAIL, SUPPORT_EMAIL_HREF, SUPPORT_PHONE, SUPPORT_TEXT_HREF, SUPPORT_WHATSAPP_HREF } from '@/lib/supportContact'

interface WayProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  /** The number or address itself, selectable: on a computer it is often typed into a phone. */
  value: string
  /** Said when the buttons don't say it all: texts, not calls. */
  how?: string
  children: ReactNode
}

function Way({ icon: Icon, value, how, children }: WayProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3">
      <Icon className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-36">
        <p className="break-words text-base font-medium tabular-nums text-slate-900">{value}</p>
        {how && <p className="text-sm text-slate-500">{how}</p>}
      </div>
      <div className="flex gap-2">{children}</div>
    </div>
  )
}

export default function ContactDetails({ phone }: { phone: boolean }) {
  return (
    <PageSection title="Reach us directly">
      {phone && (
        <Way icon={ChatBubbleLeftRightIcon} value={SUPPORT_PHONE} how="Text or WhatsApp">
          <a href={SUPPORT_TEXT_HREF} className={headerButton}>Text</a>
          <a href={SUPPORT_WHATSAPP_HREF} target="_blank" rel="noopener noreferrer" className={headerButton}>WhatsApp</a>
        </Way>
      )}
      <Way icon={EnvelopeIcon} value={SUPPORT_EMAIL}>
        <a href={SUPPORT_EMAIL_HREF} className={headerButton}>Email</a>
      </Way>
    </PageSection>
  )
}
