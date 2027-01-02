import type { Related } from '../article/ArticlePage'

// "Read next" cards, so a page's card reads the same wherever it is shown.

export const TO = {
  start: {
    href: '/guides/start-a-private-school-in-ontario',
    title: 'How to start a private school in Ontario',
    text: 'The five-student rule, the Notice of Intention, the $300 fee and the Ministry’s first visit.',
  },
  checklist: {
    href: '/guides/new-school-records-checklist',
    title: 'Records checklist for a new school',
    text: 'One page to print: what a new private school needs on file in its first month.',
  },
  reportCards: {
    href: '/guides/ontario-private-school-report-cards',
    title: 'Ontario report cards for private schools',
    text: 'What you must do, what you can choose, and when public schools send theirs home.',
  },
  cost: {
    href: '/guides/school-management-software-cost',
    title: 'What school software costs a small school',
    text: 'Published prices from nine companies, for schools of 40, 100 and 200 students.',
  },
  compare: {
    href: '/compare',
    title: 'Compare SchoolMule',
    text: 'Next to DreamClass, Gradelink, Edsby, and Google Classroom with spreadsheets.',
  },
  newSchools: {
    href: '/for/new-schools',
    title: 'SchoolMule for new schools',
    text: 'Attendance, marks, report cards and student files, ready before your first day.',
  },
  privateSchools: {
    href: '/for/private-schools',
    title: 'SchoolMule for private schools',
    text: 'What it does for a small Ontario school, and which schools it doesn’t suit.',
  },
  gradebook: {
    href: '/features/gradebook',
    title: 'The gradebook',
    text: 'Weighted categories, marks that save as you type, and what an empty box really means.',
  },
  makeReportCards: {
    href: '/features/report-cards',
    title: 'Report cards, a whole class at once',
    text: 'Made from your teachers’ marks and comments, in your own design, and emailed home.',
  },
  registration: {
    href: '/features/registration',
    title: 'Online registration',
    text: 'Your own form, one link for families, and a student record for each child you accept.',
  },
  spreadsheets: {
    href: '/compare/google-classroom-and-spreadsheets',
    title: 'SchoolMule, or Google Classroom and spreadsheets',
    text: 'What each one does for a small school, and when the free way is enough.',
  },
  timetable: {
    href: '/timetable-generator',
    title: 'Free timetable generator',
    text: 'Describe your week in your own words and get a timetable with no clashes, ready to print.',
  },
  pricing: {
    href: '/pricing',
    title: 'SchoolMule’s prices',
    text: 'Three prices by the size of your school, in Canadian dollars. Free for 30 days.',
  },
} satisfies Record<string, Related>
