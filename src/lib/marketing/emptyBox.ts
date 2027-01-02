import { computeAssessmentForStudent, computeClassGrade, buildScoreLookup, type EngineAssessment, type EngineScoreRow } from '@/lib/gradeEngine'

// The gradebook page's worked example: one student, two quizzes marked and a
// third box left empty in each of the three ways. The app's own grade engine
// does the sums, so the page can't say something the gradebook doesn't do.

const category = (id: string, weight: number): EngineAssessment => ({ assessment_id: id, weight_points: weight, is_parent: true })
const piece = (id: string, parent: string, max = 20): EngineAssessment => ({ assessment_id: id, parent_assessment_id: parent, max_score: max, weight_points: 1 })

const QUIZZES = category('quizzes', 25)
const WORK: EngineAssessment[] = [
  QUIZZES, piece('q1', 'quizzes'), piece('q2', 'quizzes'), piece('q3', 'quizzes'),
  category('homework', 15), piece('h1', 'homework'),
  category('projects', 20), piece('p1', 'projects'),
  category('tests', 40), piece('t1', 'tests', 50),
]
const MARKS: EngineScoreRow[] = [
  { assessment_id: 'q1', score: 18 },
  { assessment_id: 'q2', score: 16 },
  { assessment_id: 'h1', score: 18 },
  { assessment_id: 'p1', score: 17 },
  { assessment_id: 't1', score: 40 },
]

export type EmptyBox = 'blank' | 'missing' | 'excused'

const percent = (n: number | null) => `${(n ?? 0).toFixed(1)}%`

/** What the third quiz does to the quiz average and to the whole mark. */
export function emptyBoxSums(box: EmptyBox): { quizzes: string; term: string } {
  const marks = box === 'blank' ? MARKS : [...MARKS, { assessment_id: 'q3', score: null, status: box }]
  return {
    quizzes: percent(computeAssessmentForStudent(QUIZZES, WORK, buildScoreLookup(marks)).pct),
    term: percent(computeClassGrade(WORK, marks).pct),
  }
}
