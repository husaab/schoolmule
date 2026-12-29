'use client'

// The school's own logo, for its admins: pick, replace or remove it, then
// Save. On School Settings and on Get started. (The platform owner's version
// is Observe → Schools.) Report cards keep their own logo in School Assets;
// the server fills that one in when the school has none.

import { useState } from 'react'
import LogoPicker, { type LogoChoice } from '@/components/branding/LogoPicker'
import { Button } from '@/components/shared/modalKit'
import { userSchoolName } from '@/lib/schoolUtils'
import { removeSchoolLogo, uploadSchoolLogo } from '@/services/schoolSetupService'
import { refreshSession } from '@/services/sessionSync'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

interface Props {
  /** Where the logo shows, after the file rules. */
  hint: string
  onSaved?: (logoUrl: string | null) => void
}

export default function SchoolLogoForm({ hint, onSaved }: Props) {
  const user = useUserStore((s) => s.user)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [choice, setChoice] = useState<LogoChoice>({ kind: 'keep' })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (choice.kind === 'keep' || saving) return
    setSaving(true)
    try {
      const { logoUrl } = choice.kind === 'new' ? await uploadSchoolLogo(choice.file) : await removeSchoolLogo()
      // The menu shows it at once, whatever becomes of the refresh.
      const store = useUserStore.getState()
      store.setUser({ ...store.user, schoolLogoUrl: logoUrl })
      void refreshSession()
      setChoice({ kind: 'keep' })
      showNotification(choice.kind === 'new' ? 'Logo saved' : 'Logo removed', 'success')
      onSaved?.(logoUrl)
    } catch (err) {
      showNotification(err instanceof Error && err.message ? err.message : "The logo couldn't be saved. Try again.", 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <LogoPicker
        code={user.school}
        name={userSchoolName(user) ?? ''}
        currentUrl={user.schoolLogoUrl ?? null}
        choice={choice}
        onChange={setChoice}
        hint={hint}
      />
      {choice.kind !== 'keep' && (
        <Button type="button" loading={saving} onClick={() => void save()}>Save logo</Button>
      )}
    </div>
  )
}
