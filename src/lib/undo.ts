/** Put a deleted item back where it was. If the list changed since, clamp the index; never duplicate. */
export function reinsertAt<T extends { id: string }>(list: T[], item: T, index: number): T[] {
  if (list.some((entry) => entry.id === item.id)) {
    return list
  }
  const position = Math.max(0, Math.min(index, list.length))
  return [...list.slice(0, position), item, ...list.slice(position)]
}

export const UNDO_TIMEOUT_MS = 6000
