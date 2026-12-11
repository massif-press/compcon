#!/usr/bin/env node
/* eslint-disable no-undef */
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {
  nestedEntries,
  tableRowEntries,
  glossaryId,
  listEntries,
  ALLOWLIST,
  normalizeMarkup,
  markupFault,
} from '../src/i18n/contentKeys.mjs'

export { ALLOWLIST }

const _require = createRequire(import.meta.url)

export function buildContent() {
  const data = _require('@massif/lancer-data')
  const { version } = _require('@massif/lancer-data/package.json')
  const catalogs = {}

  for (const [collection, fields] of Object.entries(ALLOWLIST)) {
    const items = data[collection] ?? []
    const catalog = {}

    for (const item of items) {
      if (!item.id) {
        console.warn(`[${collection}] item without id skipped:`, item.name ?? '?')
        continue
      }
      for (const field of fields) {
        const val = item[field]
        if (val == null || val === '') continue
        const str = Array.isArray(val)
          ? val.join('\n')
          : typeof val === 'object'
            ? (val.detail ?? '') // on_hit/on_crit/on_attack
            : String(val)
        if (!str.trim()) continue
        catalog[`${item.id}.${field}`] = normalizeMarkup(str)
      }

      for (const { prefix, fields } of nestedEntries(collection, item)) {
        for (const [field, val] of Object.entries(fields)) {
          const str = Array.isArray(val) ? val.join('\n') : String(val)
          if (str.trim()) catalog[`${prefix}.${field}`] = normalizeMarkup(str)
        }
      }

      if (collection === 'tables')
        for (const [key, val] of tableRowEntries(item)) catalog[key] = normalizeMarkup(val)
    }

    catalogs[collection] = {
      items: items.length,
      catalog: Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b))),
    }
  }

  // glossary: id-less top-level collection, keyed by name (matches Glossary.vue's `glossary_<name>`)
  const glossary = data.glossary ?? []
  const gcat = {}
  for (const g of glossary) {
    if (!g?.name) continue
    if (String(g.name).trim()) gcat[`${glossaryId(g.name)}.name`] = normalizeMarkup(g.name)
    if (g.description && String(g.description).trim())
      gcat[`${glossaryId(g.name)}.description`] = normalizeMarkup(g.description)
  }
  catalogs.glossary = {
    items: glossary.length,
    catalog: Object.fromEntries(Object.entries(gcat).sort(([a], [b]) => a.localeCompare(b))),
  }

  const lcat = Object.fromEntries(listEntries(data.lists).map(([k, v]) => [k, normalizeMarkup(v)]))
  catalogs.lists = {
    items: Object.keys(lcat).length,
    catalog: Object.fromEntries(Object.entries(lcat).sort(([a], [b]) => a.localeCompare(b))),
  }

  return { version, catalogs }
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const outDir = resolve(root, 'content/en')
  const metaPath = resolve(root, 'content/_meta.json')
  mkdirSync(outDir, { recursive: true })

  const { version, catalogs } = buildContent()
  const meta = {
    lancerDataVersion: version,
    extractedAt: new Date().toISOString(),
    collections: {},
  }

  const merged = {}
  for (const [collection, { items, catalog }] of Object.entries(catalogs)) {
    Object.assign(merged, catalog)
    const keyCount = Object.keys(catalog).length
    meta.collections[collection] = { items, keys: keyCount }
    console.log(
      `  ${collection.padEnd(18)} ${items.toString().padStart(3)} items  ${keyCount.toString().padStart(4)} keys`
    )
  }

  const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(`${outDir}/lancer-data.json`, JSON.stringify(sorted, null, 2) + '\n')

  const faults = Object.entries(sorted)
    .map(([k, v]) => [k, markupFault(v)])
    .filter(([, f]) => f)
  if (faults.length) {
    console.warn(`\n${faults.length} string(s) still unparseable as XML (fix upstream):`)
    for (const [k, f] of faults) console.warn(`  ${k}: ${f}`)
  }
  writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')
  console.log(
    `\nDone. lancer-data ${version} -> content/en/lancer-data.json (${Object.keys(sorted).length} keys)`
  )
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
