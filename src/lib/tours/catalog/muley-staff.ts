// Teachers and admins: Muley, the assistant. Offered once on the home page,
// and listed under ?, only while Muley is switched on for them
// (audience.when 'muley'). The notice and the first question are theirs to do:
// Continue records that they read what goes to OpenAI, and a starter sends a
// real question, so neither has "Do it for me". Steps that are already done
// (Muley open, the notice read) skip themselves.
import { defineTour } from '../defineTour'

export default defineTour({
  id: 'muley-staff',
  version: 1,
  audience: { roles: ['TEACHER', 'ADMIN'], when: ['muley'] },
  offer: {
    kind: 'feature',
    from: '2026-11-30T05:00:00.000Z',
    title: 'Meet Muley',
    blurb: 'Your assistant: ask about your classes, and try it once.',
  },
  steps: [
    {
      id: 'open',
      kind: 'click',
      target: 'muley.launcher',
      optional: true,
      platforms: ['web'],
      title: 'Meet Muley, your assistant',
      body: 'Ask about your classes, marks and attendance, or where anything is in SchoolMule. Open it here, on any page.',
    },
    {
      id: 'notice',
      kind: 'click',
      // Continue alone: a click on the words, Privacy policy or Not now leaves the step waiting.
      target: 'muley.notice.continue',
      realAction: true,
      optional: true,
      platforms: ['web'],
      title: 'Read this once',
      body: 'It says what Muley sends to OpenAI and what it never sends. Press Continue when you have read it; you won’t see it again.',
    },
    {
      id: 'try',
      kind: 'click',
      // Not optional: the starters show only once the server has recorded Continue, which can take a moment.
      target: 'muley.starters',
      realAction: true,
      platforms: ['web'],
      title: 'Try a first question',
      body: 'Pick one of these. You can also type your own question in the box below.',
    },
    {
      id: 'answer',
      kind: 'look',
      target: 'muley.answer',
      platforms: ['web'],
      title: 'Muley’s answer',
      body: 'Muley reads with your own access, so it sees only what you can. Tables in an answer are read only. It can be wrong: check what matters.',
    },
    {
      id: 'save',
      kind: 'look',
      target: 'muley.footer',
      platforms: ['web'],
      title: 'Changes wait for you',
      body: 'Where your school allows it, Muley can get attendance and marks ready for you to check, and nothing changes until you press Save.',
    },
    {
      id: 'history',
      kind: 'look',
      target: 'muley.history',
      platforms: ['web'],
      title: 'Earlier conversations',
      body: 'Your conversations are kept here. Open one to pick it up again, or start a new one with the pencil.',
    },
  ],
})
