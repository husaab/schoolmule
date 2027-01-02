// The rules behind /start: link names, the six code boxes, what a refresh
// brings back, and the sentences for each refusal.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SIZE_BANDS, START_GRADES, accountProblems, asksForPassword, backToAccount, blankProgress, choseAPassword, clearProgress, codeSent, defaultLinkName,
  emailProven, isPasswordRefusal, linkNameError, linkNameStatus, loadProgress, nextCodeBoxes, refusedNameText, saveProgress, schoolProblems, startErrorText, startPasswordError,
  startSchoolYear, wrongCodeText,
} from './schoolStart'

const EMPTY = ['', '', '', '', '', '']
const NOW = 1_800_000_000_000

describe('link names', () => {
  it('starts from the school name, as the server does', () => {
    expect(defaultLinkName('Maple Grove Academy')).toBe('maplegroveacademy')
    expect(defaultLinkName('École Sainte-Test')).toBe('ecolesaintetest')
    expect(defaultLinkName('A'.repeat(60))).toHaveLength(40)
  })

  it('has no default for a name with no Latin letters', () => {
    expect(defaultLinkName('مدرسة الاختبار')).toBe('')
  })

  it('accepts 3 to 40 small letters and digits, starting with a letter', () => {
    expect(linkNameError('maplegrove')).toBeNull()
    expect(linkNameError('abc')).toBeNull()
    expect(linkNameError(`a${'1'.repeat(39)}`)).toBeNull()
  })

  it('says what is wrong with the rest', () => {
    expect(linkNameError('')).toMatch(/short name/)
    expect(linkNameError('1abc')).toMatch(/Start with a letter/)
    expect(linkNameError('ab')).toMatch(/at least 3/)
    expect(linkNameError('Maple')).toMatch(/small letters/)
    expect(linkNameError('maple-grove')).toMatch(/small letters/)
    expect(linkNameError('a'.repeat(41))).toMatch(/40/)
  })

  it('reads the server’s answer only for the link name it was about', () => {
    const taken = { linkName: 'maplegrove', available: false, reason: 'taken' as const, suggestion: 'maplegrove2' }
    expect(linkNameStatus('maplegrove', taken)).toBe('taken')
    expect(linkNameStatus('maplegrove2', taken)).toBe('checking')
    expect(linkNameStatus('maplegrove', null)).toBe('checking')
    expect(linkNameStatus('1abc', taken)).toBe('invalid')
    expect(linkNameStatus('maplegrove', { ...taken, available: true, reason: null, suggestion: null })).toBe('available')
    expect(linkNameStatus('admin', { ...taken, linkName: 'admin', reason: 'reserved' })).toBe('reserved')
    // The check itself failed: say nothing, the server decides when the school is made.
    expect(linkNameStatus('maplegrove', { linkName: 'maplegrove', failed: true })).toBe('unknown')
  })
})

describe('a school name the server refused', () => {
  const text = 'A school with this name is already on SchoolMule. Add your city or campus.'
  const refused = { linkName: 'maplegrove', failed: true as const, badName: { name: 'Maple Grove', text } }

  it('is said while the name is the one that was refused, whatever the link name', () => {
    expect(refusedNameText('Maple Grove', refused)).toBe(text)
    expect(refusedNameText('  Maple   Grove ', refused)).toBe(text)
    expect(refusedNameText('Maple Grove North', refused)).toBeNull()
    expect(refusedNameText('Maple Grove', { linkName: 'maplegrove', failed: true })).toBeNull()
    expect(refusedNameText('Maple Grove', null)).toBeNull()
  })
})

describe('nextCodeBoxes', () => {
  it('a digit fills its box and moves right, stopping at the last', () => {
    expect(nextCodeBoxes(EMPTY, 0, '4')).toEqual({ boxes: ['4', '', '', '', '', ''], focus: 1 })
    expect(nextCodeBoxes(['4', '8', '2', '1', '3', ''], 5, '9')).toEqual({ boxes: ['4', '8', '2', '1', '3', '9'], focus: 5 })
  })

  it('a pasted code fills all six, spaces and all, from any box', () => {
    const full = { boxes: ['4', '8', '2', '1', '3', '9'], focus: 5 }
    expect(nextCodeBoxes(EMPTY, 0, '482 139')).toEqual(full)
    expect(nextCodeBoxes(['1', '1', '1', '', '', ''], 3, ' 482139\n')).toEqual(full)
  })

  it('part of a code fills onward from its box', () => {
    expect(nextCodeBoxes(EMPTY, 2, '21')).toEqual({ boxes: ['', '', '2', '1', '', ''], focus: 4 })
    expect(nextCodeBoxes(EMPTY, 4, '213')).toEqual({ boxes: ['', '', '', '', '2', '1'], focus: 5 })
  })

  it('a digit typed beside the one already there replaces it', () => {
    expect(nextCodeBoxes(['4', '', '', '', '', ''], 0, '47')).toEqual({ boxes: ['7', '', '', '', '', ''], focus: 1 })
    expect(nextCodeBoxes(['4', '', '', '', '', ''], 0, '74')).toEqual({ boxes: ['7', '', '', '', '', ''], focus: 1 })
    expect(nextCodeBoxes(['4', '', '', '', '', ''], 0, '44')).toEqual({ boxes: ['4', '', '', '', '', ''], focus: 1 })
  })

  it('a letter is ignored', () => {
    expect(nextCodeBoxes(EMPTY, 0, 'a')).toEqual({ boxes: EMPTY, focus: 0 })
    expect(nextCodeBoxes(['4', '', '', '', '', ''], 0, '4x')).toEqual({ boxes: ['4', '', '', '', '', ''], focus: 0 })
  })

  it('backspace empties a filled box, and on an empty one moves left', () => {
    expect(nextCodeBoxes(['4', '8', '', '', '', ''], 1, '')).toEqual({ boxes: ['4', '', '', '', '', ''], focus: 1 })
    expect(nextCodeBoxes(['4', '8', '', '', '', ''], 2, '')).toEqual({ boxes: ['4', '', '', '', '', ''], focus: 1 })
    expect(nextCodeBoxes(EMPTY, 0, '')).toEqual({ boxes: EMPTY, focus: 0 })
  })

  it('never changes the boxes it was given', () => {
    const boxes = [...EMPTY]
    nextCodeBoxes(boxes, 0, '482139')
    expect(boxes).toEqual(EMPTY)
  })
})

describe('the steps', () => {
  const started = { ...blankProgress(), fullName: 'Test Admin', email: 'admin@example.test' }
  const waiting = codeSent(started, { signupId: 'signup-1', resendInSeconds: 60 }, NOW)
  const proven = emailProven(waiting, { ticket: 'ticket-1', email: 'admin@example.test', fullName: 'Test Admin' }, 'code')

  it('starts on the account, JK to 8 ticked', () => {
    expect(blankProgress()).toMatchObject({ step: 'account', signupId: null, ticket: null })
    expect(blankProgress().school).toEqual({ name: '', linkName: null, grades: START_GRADES.slice(0, 10), sizeBand: null, termCount: 2, heardFrom: '' })
  })

  it('a sent code opens the code step and says when another may be sent', () => {
    expect(waiting).toMatchObject({ step: 'code', signupId: 'signup-1', resendAt: NOW + 60_000 })
  })

  it('a proven email opens the school step with the address the server proved', () => {
    expect(proven).toMatchObject({ step: 'school', ticket: 'ticket-1', signupId: null, provenBy: 'code' })
    // Google skips the code, and may prove another address than the one typed.
    const google = emailProven(started, { ticket: 'ticket-2', email: 'other@example.test', fullName: 'Test Owner' }, 'google')
    expect(google).toMatchObject({ step: 'school', provenBy: 'google', email: 'other@example.test', fullName: 'Test Owner' })
  })

  it('going back drops the proof and keeps what was typed', () => {
    const typed = { ...proven, school: { ...proven.school, name: 'Maple Grove Academy' } }
    expect(backToAccount(typed)).toMatchObject({
      step: 'account', ticket: null, signupId: null, provenBy: null, email: 'admin@example.test', school: { name: 'Maple Grove Academy' },
    })
  })
})

describe('what a refresh brings back', () => {
  const memory = () => {
    const items = new Map<string, string>()
    return {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
      size: () => items.size,
    }
  }
  let sessionStorage = memory()
  beforeEach(() => {
    sessionStorage = memory()
    vi.stubGlobal('window', { sessionStorage })
  })
  afterEach(() => vi.unstubAllGlobals())

  const progress = {
    ...emailProven(blankProgress(), { ticket: 'ticket-1', email: 'admin@example.test', fullName: 'Test Admin' }, 'code'),
    school: { name: 'Maple Grove Academy', linkName: 'maplegrove', grades: ['JK', 'SK', '1'], sizeBand: '50_150' as const, termCount: 3 as const, heardFrom: 'search' },
  }

  it('round-trips, and clearing empties it', () => {
    saveProgress(progress)
    expect(loadProgress()).toEqual(progress)
    clearProgress()
    expect(loadProgress()).toBeNull()
    expect(sessionStorage.size()).toBe(0)
  })

  it('never keeps a password, whoever hands it one', () => {
    expect(Object.keys(blankProgress())).not.toContain('password')
    const withPassword = { ...progress, password: 'made-up-secret', school: { ...progress.school, password: 'made-up-secret' } }
    saveProgress(withPassword)
    expect(sessionStorage.getItem('sm.schoolStart')).not.toMatch(/password|made-up-secret/)
    expect(loadProgress()).toEqual(progress)
  })

  it('remembers how the email was proved, for whether a password is needed', () => {
    for (const provenBy of ['code', 'google'] as const) {
      saveProgress({ ...progress, provenBy })
      expect(loadProgress()?.provenBy).toBe(provenBy)
    }
    // A page that was open before this was kept, or anything odd.
    for (const provenBy of [undefined, 'apple', 1]) {
      sessionStorage.setItem('sm.schoolStart', JSON.stringify({ ...progress, provenBy }))
      expect(loadProgress()?.provenBy, String(provenBy)).toBeNull()
    }
  })

  it('remembers that a logo was picked, though not the logo', () => {
    expect(blankProgress().logoPicked).toBe(false)
    saveProgress({ ...progress, logoPicked: true })
    expect(loadProgress()?.logoPicked).toBe(true)
    // Kept through a proof that ran out, and off for anything older or odd.
    expect(backToAccount({ ...progress, logoPicked: true }).logoPicked).toBe(true)
    for (const logoPicked of [undefined, 'yes', 1]) {
      sessionStorage.setItem('sm.schoolStart', JSON.stringify({ ...progress, logoPicked }))
      expect(loadProgress()?.logoPicked, String(logoPicked)).toBe(false)
    }
  })

  it('is null with no window, and saving or clearing there does nothing', () => {
    vi.unstubAllGlobals()
    expect(typeof window).toBe('undefined')
    expect(loadProgress()).toBeNull()
    expect(() => { saveProgress(progress); clearProgress() }).not.toThrow()
  })

  it('is null when the browser refuses storage', () => {
    vi.stubGlobal('window', { get sessionStorage() { throw new Error('denied') } })
    expect(loadProgress()).toBeNull()
    expect(() => { saveProgress(progress); clearProgress() }).not.toThrow()
  })

  it('survives a full store', () => {
    vi.stubGlobal('window', { sessionStorage: { ...sessionStorage, setItem: () => { throw new Error('full') } } })
    expect(() => saveProgress(progress)).not.toThrow()
  })

  it('goes back to the account when the step has lost what it needs', () => {
    saveProgress({ ...progress, ticket: null })
    expect(loadProgress()).toMatchObject({ step: 'account', email: 'admin@example.test' })
    saveProgress({ ...blankProgress(), step: 'code', signupId: null })
    expect(loadProgress()?.step).toBe('account')
  })

  it('ignores anything that isn’t ours', () => {
    saveProgress(progress)
    const key = 'sm.schoolStart'
    expect(sessionStorage.getItem(key)).not.toBeNull()
    for (const junk of ['not json', 'null', '[]', '{"step":"billing"}']) {
      sessionStorage.setItem(key, junk)
      expect(loadProgress(), junk).toBeNull()
    }
    sessionStorage.setItem(key, JSON.stringify({ step: 'account', school: { grades: ['13', '1', 'JK'], sizeBand: 'huge', termCount: 7, heardFrom: 'nobody' } }))
    expect(loadProgress()?.school).toEqual({ name: '', linkName: null, grades: ['JK', '1'], sizeBand: null, termCount: 2, heardFrom: '' })
  })
})

describe('the password', () => {
  it('follows the same rule, in the same words, as everywhere else', () => {
    expect(startPasswordError('', true)).toBe('Choose a password.')
    expect(startPasswordError('short', true)).toBe('Your password must be at least 6 characters.')
    expect(startPasswordError('made-up', true)).toBeNull()
  })

  it('may be left out with Google, but not be too short', () => {
    expect(startPasswordError('', false)).toBeNull()
    expect(startPasswordError('short', false)).toBe('Your password must be at least 6 characters.')
  })

  it('only spaces is no password, with a code or with Google; spaces in one are kept and counted', () => {
    for (const required of [true, false]) {
      expect(startPasswordError('      ', required), String(required)).toBe('Choose a password.')
      expect(startPasswordError(' ', required), String(required)).toBe('Choose a password.')
      expect(startPasswordError(' made ', required), String(required)).toBeNull()
    }
    expect(asksForPassword(true, '        ')).toBe(true)
  })

  it('is asked for on the school step when a code proved the email and there is none: the page was refreshed', () => {
    expect(asksForPassword(true, '')).toBe(true)
    expect(asksForPassword(true, 'short')).toBe(true)
    expect(asksForPassword(true, 'made-up')).toBe(false)
  })

  it('with Google, only shown when one was typed already: nothing unseen is ever sent', () => {
    expect(asksForPassword(false, '')).toBe(false)
    expect(asksForPassword(false, 'made-up')).toBe(true)
  })

  it('was chosen by everyone a code let in, also once a refresh lost it, and with Google by whoever typed one', () => {
    const at = (step: 'code' | 'school', provenBy: 'code' | 'google' | null) => ({ ...blankProgress(), step, provenBy })
    expect(choseAPassword(at('school', 'code'), 'made-up')).toBe(true)
    expect(choseAPassword(at('school', 'code'), '')).toBe(true)
    expect(choseAPassword(at('code', null), '')).toBe(true)
    expect(choseAPassword(at('school', 'google'), 'made-up')).toBe(true)
    expect(choseAPassword(at('school', 'google'), '')).toBe(false)
    expect(choseAPassword(at('school', null), '')).toBe(false)
  })

  it('knows the refusals that belong at its field', () => {
    expect(['PASSWORD_NEEDED', 'PASSWORD_WEAK', 'LINK_TAKEN', null].map(isPasswordRefusal)).toEqual([true, true, false, false])
    // Ours, whatever the server adds for a page that is older than this.
    expect(startErrorText('PASSWORD_NEEDED', 'Choose a password for your account. If you see no place for one, refresh the page.')).toBe('Choose a password for your account.')
    // The server's own words: it knows which rule.
    expect(startErrorText('PASSWORD_WEAK', 'Use something else.')).toBe('Use something else.')
  })
})

describe('the forms', () => {
  it('asks for a name and an email', () => {
    expect(accountProblems({ fullName: ' ', email: 'nope' })).toEqual({ fullName: 'Enter your name.', email: 'Enter a valid email address.' })
    expect(accountProblems({ fullName: 'Test Admin', email: ' admin@example.test ' })).toEqual({})
    expect(accountProblems({ fullName: 'x'.repeat(100), email: 'admin@example.test' })).toEqual({})
    expect(accountProblems({ fullName: 'x'.repeat(101), email: 'admin@example.test' }).fullName).toMatch(/100/)
  })

  const school = { name: 'Maple Grove Academy', linkName: null, grades: ['JK'], sizeBand: '50_150' as const, termCount: 2 as const, heardFrom: '' }

  it('a filled-in school has nothing wrong with it', () => {
    expect(schoolProblems(school, 'available', true)).toEqual({})
    // Still checking, or the check failed: the server decides.
    expect(schoolProblems(school, 'checking', true)).toEqual({})
    expect(schoolProblems(school, 'unknown', true)).toEqual({})
  })

  it('names each thing that is missing', () => {
    expect(schoolProblems({ name: ' x ', linkName: '1a', grades: [], sizeBand: null, termCount: 2, heardFrom: '' }, 'invalid', false)).toEqual({
      name: "Enter your school's name.",
      linkName: 'Start with a letter.',
      grades: 'Pick at least one grade.',
      sizeBand: 'Pick about how many students you have.',
      terms: 'Tick the box to agree before you create your school.',
    })
    // No name yet: the link follows it, so only the name is asked for.
    expect(schoolProblems({ ...school, name: '' }, 'invalid', true)).toEqual({ name: "Enter your school's name." })
    // A name in Arabic makes no link, so one has to be typed.
    expect(schoolProblems({ ...school, name: 'مدرسة الاختبار' }, 'invalid', true)).toEqual({ linkName: linkNameError('') })
    expect(schoolProblems(school, 'taken', true).linkName).toMatch(/Another school/)
    expect(schoolProblems(school, 'reserved', true).linkName).toMatch(/can't be used/)
  })

  it('lists the choices the server knows', () => {
    expect(SIZE_BANDS).toEqual([
      { value: 'under_50', label: 'Under 50' },
      { value: '50_150', label: '50 to 150' },
      { value: '150_300', label: '151 to 300' },
      { value: 'over_300', label: 'Over 300' },
    ])
    expect(START_GRADES).toEqual(['JK', 'SK', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'])
  })

  it('shows the school year the server will start the school in', () => {
    expect(startSchoolYear(new Date('2026-12-29T12:00:00Z'))).toBe('2026–27')
    expect(startSchoolYear(new Date('2027-06-30T12:00:00Z'))).toBe('2026–27')
    // Still June 30 in Toronto.
    expect(startSchoolYear(new Date('2027-07-01T02:00:00Z'))).toBe('2026–27')
    expect(startSchoolYear(new Date('2027-07-01T12:00:00Z'))).toBe('2027–28')
    expect(startSchoolYear(new Date('2099-09-10T12:00:00Z'))).toBe('2099–00')
  })
})

describe('refusals', () => {
  it('gives a sentence for each code', () => {
    const fallback = 'server words'
    expect(startErrorText('CODE_WRONG', fallback)).toBe("That code isn't right. Check the email and try again.")
    expect(startErrorText('CODE_EXPIRED', fallback)).toBe('That code no longer works. Send a new one.')
    expect(startErrorText('ACCOUNT_EXISTS', fallback)).toBe('You already have a SchoolMule account. Sign in instead.')
    expect(startErrorText('SIGNUPS_FULL', fallback)).toBe("We've reached today's limit for new schools. Try again tomorrow, or book a demo.")
    expect(startErrorText('EMAIL_FAILED', fallback)).toBe("We couldn't send the email just now. Try again in a minute.")
    for (const code of ['GOOGLE_FAILED', 'GOOGLE_UNVERIFIED', 'SIGNUPS_CLOSED', 'TICKET_EXPIRED', 'LINK_TAKEN']) {
      expect(startErrorText(code, fallback), code).not.toBe(fallback)
    }
  })

  it('keeps the server’s words where they say more, and for a code it doesn’t know', () => {
    for (const code of ['TOO_MANY', 'BAD_NAME', 'BAD_INPUT', 'SOMETHING_NEW', null]) expect(startErrorText(code, 'server words')).toBe('server words')
  })

  it('counts the tries left on a code', () => {
    expect(wrongCodeText(3)).toBe("That code isn't right. 3 tries left.")
    expect(wrongCodeText(1)).toBe("That code isn't right. 1 try left.")
    expect(wrongCodeText(0)).toBe('That code no longer works. Send a new one.')
    expect(wrongCodeText(undefined)).toBe("That code isn't right. Check the email and try again.")
  })

  it('has no em dash in anything it says', () => {
    const codes = ['EMAIL_FAILED', 'CODE_WRONG', 'CODE_EXPIRED', 'GOOGLE_FAILED', 'GOOGLE_UNVERIFIED', 'ACCOUNT_EXISTS', 'SIGNUPS_CLOSED', 'SIGNUPS_FULL', 'TICKET_EXPIRED', 'LINK_TAKEN']
    for (const code of codes) expect(startErrorText(code, '')).not.toMatch(/—/)
  })
})
