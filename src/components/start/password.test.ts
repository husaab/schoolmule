// Choosing a password while starting a school: on the step with the code, again
// on the school step when a refresh lost it, and only if they want one with Google.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { blankProgress } from '@/lib/schoolStart'
import AccountStep from './AccountStep'
import CodeStep from './CodeStep'
import SchoolStep from './SchoolStep'
import StartPassword from './StartPassword'

vi.mock('@/hooks/useGoogleSignIn', () => ({ useGoogleSignIn: () => ({ enabled: true, failed: false, requestCode: vi.fn() }) }))

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const field = (html: string) => /<input id="start-password"[^>]*>/.exec(html)?.[0] ?? null
const nothing = () => {}

const codeStep = (password = '') => renderToStaticMarkup(createElement(CodeStep, {
  fullName: 'Test Admin', email: 'admin@example.test', signupId: 's1', resendAt: null, password, onPassword: nothing,
  onCodeSent: nothing, onProven: nothing, onDifferentEmail: nothing, onRefused: () => false,
}))
const schoolStep = (needsPassword: boolean, password = '', creating = false) => renderToStaticMarkup(createElement(SchoolStep, {
  email: 'admin@example.test', ticket: 't1', draft: blankProgress().school, onChange: nothing, logo: { kind: 'keep' }, logoLost: false, onLogo: nothing,
  needsPassword, password, onPassword: nothing, creating, onCreate: async () => {}, onDifferentEmail: nothing, onRefused: () => false,
}))

describe('the field', () => {
  const draw = (over: Partial<Parameters<typeof StartPassword>[0]> = {}) =>
    renderToStaticMarkup(createElement(StartPassword, { label: 'Password', email: 'admin@example.test', value: '', onChange: nothing, ...over }))

  it('is a new password, hidden until they ask to see it, with the rule under it', () => {
    const html = draw()
    expect(field(html)).toMatch(/type="password"/)
    expect(field(html)).toMatch(/autoComplete="new-password"/i)
    expect(html).toContain('aria-label="Show password"')
    expect(text(html)).toContain('At least 6 characters')
    // For a password manager to file it under the right account.
    expect(html).toMatch(/<input[^>]*autoComplete="username"[^>]*value="admin@example.test"/i)
  })

  it('is left alone by the keyboard: nothing corrected, capitalised or underlined', () => {
    expect(field(draw())).toMatch(/autoCorrect="off"/i)
    expect(field(draw())).toMatch(/autoCapitalize="none"/i)
    expect(field(draw())).toMatch(/spellcheck="false"/i)
  })

  it('ticks the rule off only for a password that will do', () => {
    const ticked = (value: string) => draw({ value }).includes('text-emerald-600')
    expect(['', 'short', '        ', 'made-up'].map(ticked)).toEqual([false, false, false, true])
  })

  it('says what is wrong at the field, for a screen reader too', () => {
    const html = draw({ error: 'Your password must be at least 6 characters.' })
    expect(field(html)).toMatch(/aria-invalid="true"/)
    expect(field(html)).toMatch(/aria-describedby="start-password-error start-password-hint"/)
    expect(html).toMatch(/id="start-password-error" role="alert"[^>]*>Your password must be at least 6 characters\./)
  })
})

describe('the account', () => {
  it('no longer says there is no password', () => {
    const html = renderToStaticMarkup(createElement(AccountStep, {
      fullName: '', email: '', onChange: nothing, returning: false, notice: null, onCodeSent: nothing, onProven: nothing, onRefused: () => false,
    }))
    expect(text(html)).toContain('We’ll email you a 6-digit code to confirm your address.')
    expect(text(html)).not.toMatch(/no password/i)
  })
})

describe('the code', () => {
  it('and a password are asked for together, the code first', () => {
    const html = codeStep()
    expect(html.indexOf('Digit 1 of 6')).toBeLessThan(html.indexOf('id="start-password"'))
    expect(text(html)).toContain('Choose a password')
    expect(field(html)).not.toBeNull()
  })

  it('keeps the password through a wrong or a new code', () => {
    expect(field(codeStep('made-up'))).toMatch(/value="made-up"/)
  })
})

describe('the school', () => {
  it('after a code, with a password chosen: not asked again', () => {
    const html = schoolStep(true, 'made-up')
    expect(field(html)).toBeNull()
    expect(text(html)).not.toMatch(/password/i)
    expect(html).not.toContain('made-up')
  })

  it('after a code, and a refresh lost it: asked for before the button, with one line', () => {
    const html = schoolStep(true)
    expect(field(html)).toMatch(/required=""/)
    expect(text(html)).toContain('Choose a password for your account.')
    expect(html.indexOf('id="start-password"')).toBeLessThan(html.indexOf('Create my school'))
    expect(text(html)).not.toContain('Add a password too')
  })

  it('with Google: a quiet link, and no field until they press it', () => {
    const html = schoolStep(false)
    expect(field(html)).toBeNull()
    expect(text(html)).toContain('Add a password too')
  })

  it('with Google, when one was typed before: shown, so nothing unseen is sent', () => {
    const html = schoolStep(false, 'made-up')
    expect(field(html)).not.toBeNull()
    expect(field(html)).not.toMatch(/required/)
    expect(text(html)).toContain('Password (optional)')
  })
})
