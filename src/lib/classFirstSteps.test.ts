import { describe, it, expect } from 'vitest'
import { classFirstSteps } from './classFirstSteps'

const cls = (grade: string, studentCount = 12) => ({ grade, studentCount })

describe('classFirstSteps', () => {
  it('asks for students, then for something to mark', () => {
    expect(classFirstSteps(cls('3', 0), false)).toEqual(['students', 'assessment'])
    expect(classFirstSteps(cls('3'), false)).toEqual(['assessment'])
  })

  it('goes once both are there', () => {
    expect(classFirstSteps(cls('3'), true)).toEqual([])
  })

  it('never asks Kindergarten for an assessment, and says nothing it was not told', () => {
    expect(classFirstSteps(cls('JK'), false)).toEqual([])
    expect(classFirstSteps(cls('SK', 0), false)).toEqual(['students'])
    expect(classFirstSteps(cls('3'), undefined)).toEqual([])
  })
})
