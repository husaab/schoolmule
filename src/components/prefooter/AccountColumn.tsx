'use client'
import { FC } from 'react'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import { useSignedInHome } from '@/components/marketing/useSignedInHome'
import FooterColumn from './FooterColumn'

// Log in, Sign up and Start your school, or the way back to the app for a
// signed-in visitor.
const AccountColumn: FC = () => {
  const home = useSignedInHome()
  return (
    <FooterColumn
      title="Your school"
      links={
        home
          ? [{ href: home.href, label: home.label }]
          : [
              { href: '/login', label: 'Log in' },
              { href: '/signup', label: 'Sign up' },
              { href: '/start', label: 'Start your school', onClick: () => trackEvent('start_click', { from: 'footer' }) },
            ]
      }
    />
  )
}

export default AccountColumn
