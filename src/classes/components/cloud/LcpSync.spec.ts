import { describe, it, expect, beforeEach, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUploadPresigns: vi.fn(async (uris: string[]) =>
    Object.fromEntries(uris.map(u => [u, `https://upload/${u}`]))
  ),
  uploadToS3: vi.fn(async () => true),
  updateItem: vi.fn(async (row: unknown) => ({ data: row })),
  collectionDataQuery: vi.fn(async (): Promise<any[]> => []),
  getKeys: vi.fn(async (): Promise<string[]> => []),
}))

vi.mock('@/io/Storage', () => ({
  SetItem: vi.fn(),
  RemoveItem: vi.fn(),
  GetItem: vi.fn(),
  GetKeys: mocks.getKeys,
  GetAll: vi.fn(async () => []),
  saveAll: vi.fn(),
  storeRegistry: {},
}))

vi.mock('@/io/apis/account', () => ({
  getUploadPresigns: mocks.getUploadPresigns,
  uploadToS3: mocks.uploadToS3,
  updateItem: mocks.updateItem,
  getUserDataChanged: vi.fn(),
  bulkDelete: vi.fn(),
  cloudDelete: vi.fn(),
}))

vi.mock('@/user/api', () => ({
  collectionDataQuery: mocks.collectionDataQuery,
}))

const { getUploadPresigns, updateItem, uploadToS3, collectionDataQuery, getKeys } = mocks
import JSZip from 'jszip'
import { ContentPack, type IContentPack } from '@/classes/ContentPack'
import { parseContentPack } from '@/io/ContentPackParser'
import { ContentPackStore } from '@/features/compendium/store/ContentPackStore'
import { CompendiumStore } from '@/features/compendium/store'
import { AuthStore } from '@/user/store/AuthStore'
import { UserMetadataStore } from '@/user/store/UserMetadataStore'
import { CloudDataStore } from '@/user/store/CloudDataStore'
import { NotificationStore } from '@/user/store/NotificationStore'
import type { LcpRow } from './LcpSync'

type LcpSyncModule = typeof import('./LcpSync')
let lcp: LcpSyncModule

const CATALOG_ENTRY = {
  sortkey: 'massif_TEST_CATALOG',
  name: 'TEST CATALOG',
  game_id: 1,
  uri: 'test-catalog.lcp',
  version: '2.0.0',
}

const packData = (id: string, extra: Partial<IContentPack> = {}): IContentPack => ({
  id,
  active: true,
  manifest: { name: id.replace('_', ' '), author: 'Tester', version: '1.0.0', item_prefix: '' },
  data: {} as IContentPack['data'],
  ...extra,
})

const setPacks = (...packs: IContentPack[]) => {
  ContentPackStore().ContentPacks = packs.map(p => new ContentPack(p)) as any
}

const localPack = (id: string) =>
  (ContentPackStore().ContentPacks as unknown as ContentPack[]).find(p => p.ID === id)

const setRows = (...rows: LcpRow[]) => {
  CloudDataStore().CloudLcps = rows
}

const setLedger = (entries: Record<string, { fp: string; active: boolean; version: string }>) => {
  localStorage.setItem('cc_lcp_ledger_user-1', JSON.stringify(entries))
}

const ledger = () => JSON.parse(localStorage.getItem('cc_lcp_ledger_user-1') || '{}')

const hashOf = async (id: string) => lcp.sha256(lcp.packBlob(new ContentPack(packData(id))))

const blobRow = async (id: string, extra: Partial<LcpRow> = {}): Promise<LcpRow> => {
  const hash = await hashOf(id)
  return {
    sortkey: `lcp_${id}`,
    name: id,
    item_modified: 100,
    uri: `user-1/lcp/${hash}.json.gz`,
    hash,
    size: 50,
    pack_version: '1.0.0',
    active: true,
    ...extra,
  }
}

const writtenRows = () => vi.mocked(updateItem).mock.calls.map(c => c[0] as LcpRow)

beforeEach(async () => {
  vi.clearAllMocks()
  vi.resetModules()
  localStorage.clear()
  lcp = await import('./LcpSync')
  AuthStore().Cognito = { userId: 'user-1', username: 'tester' }
  UserMetadataStore().UserMetadata.SyncSettings.includeLcps = true
  UserMetadataStore().UserMetadata.PatreonData = {
    profile: { tierData: { title: 'Diasporan' } },
  } as any
  vi.spyOn(UserMetadataStore(), 'setUserMetadata').mockResolvedValue()
  vi.spyOn(CompendiumStore(), 'refreshExtraContent').mockResolvedValue()
  vi.mocked(collectionDataQuery).mockResolvedValue([])
  getKeys.mockResolvedValue([])
  setPacks()
  setRows()
})

describe('decideLcpAction', () => {
  const state = { fp: 'TEST_HASH_A', active: true, version: '1.0.0' }
  const row = {
    sortkey: 'lcp_TEST_A',
    name: 'TEST A',
    item_modified: 1,
    hash: 'TEST_HASH_A',
    pack_version: '1.0.0',
  }
  const entry = { ...state }

  it('does nothing when in sync', () => {
    expect(lcp.decideLcpAction(state, row, entry)).toBe('none')
  })

  it('pushes a local change', () => {
    expect(lcp.decideLcpAction({ ...state, fp: 'TEST_HASH_B' }, row, entry)).toBe('push')
  })

  it('pulls a cloud change', () => {
    expect(lcp.decideLcpAction(state, { ...row, hash: 'TEST_HASH_B' }, entry)).toBe('pull')
  })

  it('prefers cloud when both changed', () => {
    const local = { ...state, fp: 'TEST_HASH_B' }
    expect(lcp.decideLcpAction(local, { ...row, hash: 'TEST_HASH_C' }, entry)).toBe('pull')
  })

  it('keeps the newer side on first sync', () => {
    const newer = { ...state, fp: 'TEST_HASH_B', version: '1.1.0' }
    const older = { ...state, fp: 'TEST_HASH_B', version: '0.9.0' }
    expect(lcp.decideLcpAction(newer, row, undefined)).toBe('push')
    expect(lcp.decideLcpAction(older, row, undefined)).toBe('pull')
    expect(lcp.decideLcpAction({ ...state, fp: 'TEST_HASH_B' }, row, undefined)).toBe('pull')
  })

  it('pushes a new local pack', () => {
    expect(lcp.decideLcpAction(state, undefined, undefined)).toBe('push')
  })

  it('pulls a new cloud pack', () => {
    expect(lcp.decideLcpAction(undefined, row, undefined)).toBe('pull')
  })

  it('tombstones a local delete', () => {
    expect(lcp.decideLcpAction(undefined, row, entry)).toBe('tombstone')
  })

  it('removes an unchanged pack deleted elsewhere', () => {
    expect(lcp.decideLcpAction(state, { ...row, deleted: 5 }, entry)).toBe('removeLocal')
  })

  it('re-pushes a pack changed after a remote delete', () => {
    const local = { ...state, fp: 'TEST_HASH_B' }
    expect(lcp.decideLcpAction(local, { ...row, deleted: 5 }, entry)).toBe('push')
  })

  it('forgets a pack gone everywhere', () => {
    expect(lcp.decideLcpAction(undefined, { ...row, deleted: 5 }, entry)).toBe('forget')
  })
})

describe('hashing', () => {
  it('is stable across a sync round trip', async () => {
    const zip = new JSZip()
    zip.file(
      'lcp_manifest.json',
      JSON.stringify({ name: 'TEST PACK', author: 'Tester', version: '1.0.0', item_prefix: 'tp' })
    )
    zip.file(
      'weapons.json',
      JSON.stringify([
        {
          id: 'mw_test_weapon',
          name: 'Test Weapon',
          mount: 'Main',
          type: 'Rifle',
          damage: [{ type: 'Kinetic', val: 2 }],
          range: [{ type: 'Range', val: 10 }],
        },
      ])
    )
    zip.file(
      'tags.json',
      JSON.stringify([{ id: 'tg_test_tag', name: 'Test Tag', description: 'TEST' }])
    )
    const original = new ContentPack(
      await parseContentPack(await zip.generateAsync({ type: 'binarystring' }))
    )
    original.GetIndexItems().forEach(item => void (item as { Name?: string }).Name)
    expect(original.Issues).toEqual([])
    expect(original.GetIndexItems().length).toBeGreaterThan(1)

    const synced = new ContentPack({ ...JSON.parse(lcp.packBlob(original)), active: true })
    expect(await lcp.sha256(lcp.packBlob(synced))).toBe(await lcp.sha256(lcp.packBlob(original)))
  })
})

describe('compression', () => {
  it('round trips gzip', async () => {
    const text = JSON.stringify({ id: 'TEST_A', data: 'x'.repeat(1000) })
    const zipped = await lcp.gzip(text)
    expect(zipped.size).toBeLessThan(text.length)
    expect(await lcp.gunzip(zipped)).toBe(text)
  })
})

describe('syncLcps uploads', () => {
  it('uploads a new pack', async () => {
    setPacks(packData('TEST_A'))
    await lcp.syncLcps()

    const hash = await hashOf('TEST_A')
    expect(uploadToS3).toHaveBeenCalledOnce()
    expect(writtenRows()[0]).toMatchObject({
      sortkey: 'lcp_TEST_A',
      uri: `user-1/lcp/${hash}.json.gz`,
      hash,
      active: true,
    })
    expect(writtenRows()[0].size).toBeGreaterThan(0)
    expect(ledger().TEST_A.fp).toBe(hash)
  })

  it('skips transfers when in sync', async () => {
    setPacks(packData('TEST_A'))
    setRows(await blobRow('TEST_A'))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })
    vi.stubGlobal('fetch', vi.fn())

    await lcp.syncLcps()
    expect(getUploadPresigns).not.toHaveBeenCalled()
    expect(updateItem).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('pushes an active toggle without upload', async () => {
    setPacks(packData('TEST_A', { active: false }))
    setRows(await blobRow('TEST_A'))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })

    await lcp.syncLcps()
    expect(uploadToS3).not.toHaveBeenCalled()
    expect(writtenRows()[0]).toMatchObject({ active: false, size: 50 })
  })

  it('tombstones a locally deleted pack', async () => {
    setRows(await blobRow('TEST_A'))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })

    await lcp.syncLcps()
    expect(writtenRows()[0]).toMatchObject({ sortkey: 'lcp_TEST_A', size: 0 })
    expect(writtenRows()[0].deleted).toBeGreaterThan(0)
    expect(writtenRows()[0].uri).toBeUndefined()
    expect(ledger().TEST_A).toBeUndefined()
  })

  it('skips upload when storage is full', async () => {
    setPacks(packData('TEST_A'))
    CloudDataStore().CloudSizeMap = { x: CloudDataStore().MaxCloudStorage + 1 }

    await lcp.syncLcps()
    expect(uploadToS3).not.toHaveBeenCalled()
    expect(NotificationStore().CloudNotifications[0].type).toBe('error')
  })

  it('ignores a stored pack that failed to load', async () => {
    getKeys.mockResolvedValue(['TEST_A'])
    setRows(await blobRow('TEST_A'))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })

    await lcp.syncLcps()
    expect(updateItem).not.toHaveBeenCalled()
    expect(ledger().TEST_A).toBeDefined()
  })

  it('disables itself below tier 1', async () => {
    UserMetadataStore().UserMetadata.PatreonData = {} as any
    setPacks(packData('TEST_A'))

    await lcp.syncLcps()
    expect(updateItem).not.toHaveBeenCalled()
    expect(UserMetadataStore().SyncSettings.includeLcps).toBe(false)
    expect(UserMetadataStore().setUserMetadata).toHaveBeenCalled()
  })
})

describe('syncLcps downloads', () => {
  const serve = async (id: string, body = lcp.packBlob(new ContentPack(packData(id)))) => {
    const zipped = await lcp.gzip(body)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(zipped))
    )
  }

  it('installs a new cloud pack', async () => {
    setRows(await blobRow('TEST_A', { active: false }))
    await serve('TEST_A')

    await lcp.syncLcps()
    expect(localPack('TEST_A')?.Active).toBe(false)
    expect(ledger().TEST_A.fp).toBe(await hashOf('TEST_A'))
    expect(CompendiumStore().refreshExtraContent).toHaveBeenCalledOnce()
  })

  it('rejects a hash mismatch', async () => {
    setRows(await blobRow('TEST_A'))
    await serve('TEST_A', JSON.stringify({ id: 'TEST_A', manifest: {}, data: { tampered: [] } }))

    await lcp.syncLcps()
    expect(localPack('TEST_A')).toBeUndefined()
    expect(NotificationStore().CloudNotifications[0].type).toBe('error')
  })

  it('removes a pack deleted elsewhere', async () => {
    setPacks(packData('TEST_A'))
    setRows(await blobRow('TEST_A', { deleted: 500 }))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })

    await lcp.syncLcps()
    expect(localPack('TEST_A')).toBeUndefined()
    expect(ledger().TEST_A).toBeUndefined()
  })

  it('applies a cloud active toggle', async () => {
    setPacks(packData('TEST_A'))
    setRows(await blobRow('TEST_A', { active: false }))
    setLedger({ TEST_A: { fp: await hashOf('TEST_A'), active: true, version: '1.0.0' } })
    vi.stubGlobal('fetch', vi.fn())

    await lcp.syncLcps()
    expect(fetch).not.toHaveBeenCalled()
    expect(localPack('TEST_A')?.Active).toBe(false)
  })
})

describe('syncLcps catalog packs', () => {
  const catalogSource = {
    sortkey: CATALOG_ENTRY.sortkey,
    game_id: CATALOG_ENTRY.game_id,
    item_uri: CATALOG_ENTRY.uri,
  }
  const catalogRow: LcpRow = {
    sortkey: 'lcp_TEST_CATALOG',
    name: 'TEST CATALOG',
    item_modified: 100,
    pack_version: '2.0.0',
    active: true,
    catalog: catalogSource,
    size: 0,
  }

  const mockDownloadLcp = async (impl: () => Promise<void>) => {
    const { UserStore } = await import('@/user/store')
    return vi.spyOn(UserStore(), 'downloadLcp').mockImplementation(impl)
  }

  it('writes a reference row for a tagged pack', async () => {
    setPacks(packData('TEST_CATALOG', { catalog: catalogSource }))

    await lcp.syncLcps()
    expect(getUploadPresigns).not.toHaveBeenCalled()
    expect(writtenRows()[0]).toMatchObject({ catalog: catalogSource, size: 0 })
    expect(writtenRows()[0].uri).toBeUndefined()
  })

  it('backfills tags by name', async () => {
    vi.mocked(collectionDataQuery).mockResolvedValue([CATALOG_ENTRY])
    setPacks(packData('TEST_CATALOG'))

    await lcp.syncLcps()
    expect(uploadToS3).not.toHaveBeenCalled()
    expect(localPack('TEST_CATALOG')?.Catalog).toEqual(catalogSource)
    expect(writtenRows()[0].catalog).toEqual(catalogSource)
  })

  it('installs from the catalog', async () => {
    vi.mocked(collectionDataQuery).mockResolvedValue([CATALOG_ENTRY])
    setRows({ ...catalogRow, active: false })
    const download = await mockDownloadLcp(async () => {
      setPacks(packData('TEST_CATALOG', { catalog: catalogSource }))
    })

    await lcp.syncLcps()
    expect(download).toHaveBeenCalledWith(CATALOG_ENTRY)
    expect(localPack('TEST_CATALOG')?.Active).toBe(false)
  })

  it('notifies once when not entitled', async () => {
    vi.mocked(collectionDataQuery).mockResolvedValue([CATALOG_ENTRY])
    setRows(catalogRow)
    const download = await mockDownloadLcp(async () => {
      throw new Error('HTTP error! status: 403')
    })

    await lcp.syncLcps()
    await lcp.syncLcps()
    expect(download).toHaveBeenCalledOnce()
    expect(NotificationStore().CloudNotifications).toHaveLength(1)
    expect(ledger().TEST_CATALOG).toBeUndefined()
  })

  it('skips a missing catalog entry', async () => {
    setRows(catalogRow)
    const download = await mockDownloadLcp(async () => {})

    await expect(lcp.syncLcps()).resolves.toBeUndefined()
    expect(download).not.toHaveBeenCalled()
  })
})

describe('lcpPendingCount', () => {
  it('counts unsynced packs', async () => {
    setPacks(packData('TEST_A'), packData('TEST_B'))
    setRows(await blobRow('TEST_C'))
    setLedger({ TEST_B: { fp: await hashOf('TEST_B'), active: true, version: '1.0.0' } })
    expect(lcp.lcpPendingCount()).toBe(2)
  })

  it('is zero when disabled', () => {
    UserMetadataStore().UserMetadata.SyncSettings.includeLcps = false
    setPacks(packData('TEST_A'))
    expect(lcp.lcpPendingCount()).toBe(0)
  })
})
