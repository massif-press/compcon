import { describe, it, expect, beforeEach } from 'vitest'
import { localize, localizeNested } from './localize'
import { enumLabel } from './enumLabel'
import { keyPrefixes } from './contentKeys'
import { LocalizationStore } from '@/stores/localization'
import { ItemType } from '@/classes/enums'

beforeEach(() => {
  LocalizationStore().catalog = {}
})

describe('localize', () => {
  it('falls back when the catalog has no entry', () => {
    expect(localize('mf_everest', 'name', 'Everest')).toBe('Everest')
  })

  it('returns the catalog entry when there is one', () => {
    LocalizationStore().catalog = { 'mf_everest.name': 'Everest (DE)' }

    expect(localize('mf_everest', 'name', 'Everest')).toBe('Everest (DE)')
  })

  it('keys on both id and field', () => {
    LocalizationStore().catalog = { 'mf_everest.description': 'Beschreibung' }

    expect(localize('mf_everest', 'name', 'Everest')).toBe('Everest')
    expect(localize('mf_everest', 'description', 'desc')).toBe('Beschreibung')
  })
})

describe('localizeNested', () => {
  it('falls back for an object with no registered prefix', () => {
    expect(localizeNested({}, 'detail', 'fallback')).toBe('fallback')
  })

  it('uses the prefix registered for the object', () => {
    const obj = {}
    keyPrefixes.set(obj, 'mf_everest')
    LocalizationStore().catalog = { 'mf_everest.detail': 'Detail (DE)' }

    expect(localizeNested(obj, 'detail', 'fallback')).toBe('Detail (DE)')
  })
})

describe('enumLabel', () => {
  it('passes through an empty value', () => {
    expect(enumLabel('itemType', '')).toBe('')
    expect(enumLabel('itemType', null)).toBe('')
    expect(enumLabel('itemType', undefined)).toBe('')
  })

  it('falls back to the raw value when there is no translation key', () => {
    expect(enumLabel('not_a_kind', 'Whatever')).toBe('Whatever')
  })

  it('translates a known enum value', () => {
    const label = enumLabel('itemType', ItemType.Frame)
    expect(label).toBeTruthy()
  })
})

describe('downtime action tables', () => {
  it('translates each result row through its stamped key', async () => {
    const { stampContentKeys } = await import('./contentKeys')
    const { DowntimeAction } = await import('@/classes/DowntimeAction')
    const data = {
      downtime_actions: [
        {
          id: 'dt_test',
          name: 'Test Action',
          terse: '',
          detail: '',
          table: {
            detail: 'Roll',
            die: 'd20',
            results: [
              { min: 1, max: 9, text: 'Low' },
              { min: 10, max: 20, text: 'High' },
            ],
          },
        },
      ],
    }
    stampContentKeys(data)
    LocalizationStore().catalog = { 'dt_test.table.row_1_9.text': 'Bajo' }

    const rows = new DowntimeAction(data.downtime_actions[0] as any).Table!.results
    expect(rows.map(r => r.text)).toEqual(['Bajo', 'High'])
    expect(data.downtime_actions[0].table.results[0].text).toBe('Low')
  })
})

describe('compendium lists', () => {
  it('translates list entries by index and falls back to English', async () => {
    const { CompendiumStore } = await import('@/features/compendium/store')
    const english = CompendiumStore().Lists.quirks
    LocalizationStore().catalog = { 'list_quirks.item_0': 'Peculiaridad de prueba' }

    const quirks = CompendiumStore().Lists.quirks
    expect(quirks[0]).toBe('Peculiaridad de prueba')
    expect(quirks[1]).toBe(english[1])
  })
})
