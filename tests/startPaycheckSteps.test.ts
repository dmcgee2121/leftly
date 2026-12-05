import { describe, expect, it } from 'vitest'
import { startPaycheckDatesProblem, startPaycheckSteps } from '../src/lib/startPaycheckSteps'

describe('start new pay period steps', () => {
  it('goes dates, coming in, what carries over, then review', () => {
    expect(startPaycheckSteps.map((step) => step.title)).toEqual(['Dates', 'Coming in to this paycheck', 'What carries over', 'Review and start'])
  })

  it('asks for a paycheck amount above $0 and sensible dates before moving on', () => {
    expect(startPaycheckDatesProblem('2200', '2026-12-18', '2026-12-31')).toBe('')
    expect(startPaycheckDatesProblem('0', '2026-12-18', '2026-12-31')).toBe('Enter a paycheck amount greater than $0.')
    expect(startPaycheckDatesProblem('', '2026-12-18', '2026-12-31')).toBe('Enter a paycheck amount greater than $0.')
    expect(startPaycheckDatesProblem('2200', '', '2026-12-31')).toBe('Start date and end date are required.')
    expect(startPaycheckDatesProblem('2200', '2026-12-31', '2026-12-18')).toBe('End date must be after the start date.')
  })
})
