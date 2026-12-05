// The small steps of "Start new pay period", one at a time. Only wording and checks live here; no money math.
export const startPaycheckSteps = [
  { id: 'dates', title: 'Dates' },
  { id: 'coming-in', title: 'Coming in to this paycheck' },
  { id: 'carry-over', title: 'What carries over' },
  { id: 'review', title: 'Review and start' },
] as const

export type StartPaycheckStepId = (typeof startPaycheckSteps)[number]['id']

/** The plain-language problem with the paycheck amount or dates, or '' when they are fine to continue with. */
export function startPaycheckDatesProblem(incomeText: string, startDate: string, endDate: string): string {
  const income = Number(incomeText)
  if (!Number.isFinite(income) || income <= 0) return 'Enter a paycheck amount greater than $0.'
  if (!startDate || !endDate) return 'Start date and end date are required.'
  if (endDate < startDate) return 'End date must be after the start date.'
  return ''
}
