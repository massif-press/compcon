// as long as core names don't change (why would they?), we can use them as stable keys for weblate.
export function slug(s) {
  return (
    String(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'x'
  )
}

export const ALLOWLIST = {
  actions: ['name', 'terse', 'detail', 'trigger'],
  backgrounds: ['name', 'description'],
  core_bonuses: ['name', 'description', 'effect', 'mounted_effect'],
  environments: ['name', 'description'],
  frames: ['name', 'description'],
  manufacturers: ['name', 'description', 'quote'],
  mods: ['name', 'description', 'effect'],
  pilot_gear: ['name', 'description', 'effect'],
  reserves: ['name', 'description'],
  sitreps: ['name', 'description', 'objective', 'deployment', 'controlZone', 'extraction'],
  skills: ['name', 'description', 'detail'],
  statuses: ['name', 'terse', 'effects'],
  systems: ['name', 'description', 'effect'],
  tags: ['name', 'description'],
  talents: ['name', 'terse', 'description'],
  weapons: ['name', 'description', 'effect'],
  downtime_actions: ['name', 'terse', 'detail'],
  tables: ['title', 'description'],
}

export const LCP_FIELDS = {
  npc_classes: ['name', 'flavor', 'tactics', 'terse'],
  npc_templates: ['name', 'description', 'tactics'],
  npc_features: ['name', 'description', 'effect', 'trigger'],
  eidolon_layers: ['name', 'appearance', 'hints', 'rules', 'shard_detail'],
  eidolon_traits: ['name', 'detail'],
}

export function eidolonTraitId(name) {
  return `eidolon_trait_${slug(name)}`
}

export function bondPowerPrefix(origin, name) {
  return `${origin}.power_${slug(name)}`
}

const BOND_POWER_FIELDS = ['name', 'description', 'frequency', 'prerequisite']

export function bondPowerEntries(power, origin = power.origin) {
  return BOND_POWER_FIELDS.filter(f => power[f] != null && String(power[f]).trim()).map(f => [
    `${bondPowerPrefix(origin, power.name)}.${f}`,
    String(power[f]),
  ])
}

export function tableRowPrefix(tableId, row) {
  const s = row.title ? slug(row.title) : 'x'
  return `${tableId}.row_${s === 'x' ? `${row.min}_${row.max}` : s}`
}

export function tableRowEntries(table) {
  return (table.results ?? []).flatMap(row =>
    ['title', 'result']
      .filter(f => row[f] != null && String(row[f]).trim())
      .map(f => [`${tableRowPrefix(table.id, row)}.${f}`, String(row[f])])
  )
}

export function bondEntries(bond) {
  const out = []
  const add = (key, v) => {
    if (v != null && String(v).trim()) out.push([key, String(v)])
  }
  add(`${bond.id}.name`, bond.name)
  bond.major_ideals?.forEach((v, i) => add(`${bond.id}.major_ideal_${i}`, v))
  bond.minor_ideals?.forEach((v, i) => add(`${bond.id}.minor_ideal_${i}`, v))
  bond.questions?.forEach((q, i) => {
    add(`${bond.id}.question_${i}`, q.question)
    q.options?.forEach((v, j) => add(`${bond.id}.question_${i}_option_${j}`, v))
  })
  for (const p of bond.powers ?? []) out.push(...bondPowerEntries(p, bond.id))
  return out
}

// anything not is not emitted
const ARRAY_CONTAINERS = {
  traits: 'trait',
  ranks: 'rank',
  profiles: 'profile',
  actions: 'action',
  active_actions: 'active_action',
  passive_actions: 'passive_action',
  active_effects: 'active_effect',
  passive_effects: 'passive_effect',
  deployables: 'deployable',
  active_deployables: 'active_deployable',
  synergies: 'synergy',
  active_synergies: 'active_synergy',
  passive_synergies: 'passive_synergy',
  ammo: 'ammo',
  add_special: 'special',
  counters: 'counter',
  active_counters: 'counter',
}
const SINGLE_CONTAINERS = {
  core_system: 'core_system',
  bonus_damage: 'bonus_damage',
  table: 'table',
}

const EFFECT_FIELDS = ['on_attack', 'on_hit', 'on_crit', 'on_miss']
const EMIT_FIELDS = [
  'name',
  'description',
  'terse',
  'detail',
  'effect',
  'trigger',
  'active_name',
  'active_effect',
  'passive_name',
  'passive_effect',
]

const fieldText = v =>
  typeof v === 'string' ? v : v && typeof v === 'object' ? v.detail : undefined

export function nestedEntries(_collection, item) {
  const out = []
  if (!item || item.id == null) return out

  const emit = (obj, prefix, src = obj) => {
    const fields = {}
    for (const f of EMIT_FIELDS) {
      const t = fieldText(src[f])
      if (t != null && String(t).trim()) fields[f] = t
    }
    if (Object.keys(fields).length) out.push({ prefix, obj, fields })
  }

  const walk = (obj, prefix) => {
    for (const key in SINGLE_CONTAINERS) {
      const v = obj[key]
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const p = `${prefix}.${SINGLE_CONTAINERS[key]}`
        emit(v, p)
        if (key === 'table' && Array.isArray(v.results))
          for (const row of v.results)
            if (row && typeof row.text === 'string' && row.text.trim())
              out.push({
                prefix: `${p}.row_${row.min}_${row.max}`,
                obj: row,
                fields: { text: row.text },
              })
        walk(v, p)
      }
    }
    const seen = new Map()
    for (const key in ARRAY_CONTAINERS) {
      const arr = obj[key]
      if (!Array.isArray(arr)) continue
      arr.forEach((el, idx) => {
        if (!el || typeof el !== 'object') return
        let p
        if (el.id != null) {
          p = String(el.id)
        } else {
          const base = el.name
            ? `${ARRAY_CONTAINERS[key]}_${slug(el.name)}`
            : `${ARRAY_CONTAINERS[key]}_${idx}`
          const n = seen.get(base) || 0
          seen.set(base, n + 1)
          p = `${prefix}.${n ? `${base}_${n + 1}` : base}`
        }
        const actionEffect = key.endsWith('actions') && !el.detail && el.effect
        emit(el, p, actionEffect ? { ...el, detail: el.effect, effect: undefined } : el)
        walk(el, p)
      })
    }
    for (const key of EFFECT_FIELDS) {
      const v = obj[key]
      if (v == null) continue
      const p = `${prefix}.${key}`
      if (typeof v === 'string') {
        if (v.trim()) out.push({ prefix: p, obj: null, fields: { detail: v } })
      } else if (typeof v === 'object' && !Array.isArray(v)) {
        emit(v, p)
        walk(v, p)
      }
    }
  }

  walk(item, item.id)
  return out
}

const HAS_MARKUP = /<[a-zA-Z/]/
const BARE_AMP = /&(?!#\d+;|#x[0-9a-fA-F]+;|[a-zA-Z][a-zA-Z0-9]*;)/g
const VOID_TAG =
  /<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b([^<>]*?)\s*\/?>/gi

export function normalizeMarkup(str) {
  const s = String(str)
  if (!HAS_MARKUP.test(s)) return s
  return s.replace(BARE_AMP, '&amp;').replace(VOID_TAG, (_, tag, attrs) => `<${tag}${attrs}/>`)
}

const VOID_NAMES = new Set(
  'area base br col embed hr img input link meta param source track wbr'.split(' ')
)
const TAG = /<(\/?)([a-zA-Z][\w-]*)([^<>]*?)(\/?)>/g
const ATTRS = /^(\s+[A-Za-z_:][\w.:-]*\s*=\s*("[^"]*"|'[^']*'))*\s*$/

export function markupFault(str) {
  const s = String(str)
  if (!HAS_MARKUP.test(s)) return null
  if (BARE_AMP.test(s)) {
    BARE_AMP.lastIndex = 0
    return 'bare & (not an entity)'
  }
  if (/<[^<>]*$/.test(s)) return 'unterminated tag'
  if (s.replace(TAG, '').includes('<')) return 'bare < (not a tag)'
  const stack = []
  let m
  TAG.lastIndex = 0
  while ((m = TAG.exec(s))) {
    const [, close, tag, attrs, selfClose] = m
    if (!ATTRS.test(attrs) || (close && (attrs.trim() || selfClose)))
      return `<${close}${tag}> malformed attributes`
    if (VOID_NAMES.has(tag.toLowerCase())) {
      if (!selfClose) return `<${tag}> not self-closed`
      continue
    }
    if (selfClose) continue
    if (close) {
      if (!stack.length) return `stray </${tag}>`
      const open = stack.pop()
      if (open !== tag) return `</${tag}> closes <${open}>`
    } else stack.push(tag)
  }
  return stack.length ? `unclosed <${stack[stack.length - 1]}>` : null
}

export function listPrefix(list) {
  return `list_${list}`
}

export function listEntries(lists) {
  return Object.entries(lists ?? {}).flatMap(([name, items]) =>
    Array.isArray(items)
      ? items.flatMap((v, i) =>
          typeof v === 'string' && v.trim() ? [[`${listPrefix(name)}.item_${i}`, v]] : []
        )
      : []
  )
}

// glossary has no id and is rendered directly
export function glossaryId(name) {
  return `glossary_${String(name).replace(/\W/g, '')}`
}

export const keyPrefixes = new WeakMap()

export function stampContentKeys(data) {
  if (!data) return
  for (const arr of Object.values(data)) {
    if (!Array.isArray(arr)) continue
    for (const item of arr)
      for (const obj of [item, ...(item?.features ?? []), ...(item?.shards?.features ?? [])])
        for (const e of nestedEntries(null, obj)) if (e.obj) keyPrefixes.set(e.obj, e.prefix)
  }
}
