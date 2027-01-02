// What a high school tells us on /high-school, as the message we receive.

export interface HighSchoolAnswers {
  school: string
  role: string
  credits: string
  terms: string
  students: string
  now: string
}

export function highSchoolMessage(a: HighSchoolAnswers): string {
  const lines: [string, string][] = [
    ['School', a.school],
    ['Role', a.role],
    ['Grants OSSD credits', a.credits],
    ['Year', a.terms],
    ['Students, high school grades', a.students],
  ]
  return [
    'From the high school page.',
    '',
    ...lines.filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim()}`),
    '',
    'What they use now, and the worst part of it:',
    a.now.trim(),
  ].join('\n')
}
