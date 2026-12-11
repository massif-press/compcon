import type { FrameTrait } from '@/classes/mech/components/frame/FrameTrait'

const LONG_TRAIT_CHARS = 300

export function traitCols(t: FrameTrait): string {
  const long = t.Description.replace(/<[^>]*>/g, '').length > LONG_TRAIT_CHARS
  return long || t.Actions.length || t.Deployables.length ? '12' : ''
}
