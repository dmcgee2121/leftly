import { Badge } from './ui'

/** Small "Plus" pill for features that need Leftly Plus. */
export function PlusBadge() {
  return (
    <Badge>
      <span aria-hidden="true">Plus</span>
      <span className="sr-only">Leftly Plus feature</span>
    </Badge>
  )
}
