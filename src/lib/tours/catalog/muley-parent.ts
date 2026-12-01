// Parents: Muley, the assistant. Written now, held back: no school has Muley
// on for parents yet, so `from` is far ahead and the tour is neither offered
// nor listed. When parents are switched on, set `from` to that day.
// Like the staff tour, the notice and the first question are theirs to do.
import { defineTour } from '../defineTour'

export default defineTour({
  id: 'muley-parent',
  version: 1,
  audience: { roles: ['PARENT'], when: ['muley'] },
  offer: {
    kind: 'feature',
    from: '2099-01-01T05:00:00.000Z',
    title: 'Meet Muley',
    blurb: 'Ask how your children are doing, what is due and what is coming up.',
  },
  steps: [
    {
      id: 'open',
      kind: 'click',
      target: 'muley.launcher',
      optional: true,
      platforms: ['web'],
      title: 'Meet Muley, your assistant',
      body: 'Ask how your children are doing, what is due, or what is coming up at school. Open it here, on any page.',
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
      body: 'Muley sees only what the school shares with you, and can’t change anything. It can be wrong: check what matters.',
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
