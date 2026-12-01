// Maps a budget category name to a generic icon (LFT-034).
import { icons } from './iconSet'

/** Picks a generic icon for a budget category by name. Unknown (custom) categories get a tag. */
export function CategoryIcon({ category }: { category: string }) {
  const name = category.toLowerCase()
  if (/hous|rent|mortgage|home/.test(name)) return icons.home
  if (/util|electric|water|gas bill|power/.test(name)) return icons.bolt
  if (/subscr|stream|entertain|music|video/.test(name)) return icons.play
  if (/transport|auto|car|fuel|gas|commut/.test(name)) return icons.car
  if (/food|grocer|dining|restaurant|eat/.test(name)) return icons.food
  if (/debt|credit|loan|card/.test(name)) return icons.card
  if (/insur/.test(name)) return icons.shield
  if (/personal|health|self/.test(name)) return icons.person
  if (/shop|retail/.test(name)) return icons.bag
  return icons.tag
}
