import { ref } from 'vue'
import semver from 'semver'
import { GetKeys } from '@/io/Storage'
import { getUploadPresigns, updateItem, uploadToS3 } from '@/io/apis/account'
import { collectionDataQuery } from '@/user/api'
import type { ContentPack, ContentPackCatalogSource, IContentPack } from '@/classes/ContentPack'
import { ContentPackStore } from '@/features/compendium/store/ContentPackStore'
import { AuthStore } from '@/user/store/AuthStore'
import { UserMetadataStore } from '@/user/store/UserMetadataStore'
import { CloudDataStore } from '@/user/store/CloudDataStore'
import { NotificationStore } from '@/user/store/NotificationStore'
import { getPatreonTierValue } from '@/user/store/SyncService'
import { forEachPooled } from './CloudSyncOrchestrator'
import logger from '@/user/logger'
import { i18n } from '@/i18n'

export type LcpRow = {
  sortkey: string
  name: string
  item_modified: number
  uri?: string
  hash?: string
  size?: number
  pack_version?: string
  active?: boolean
  catalog?: ContentPackCatalogSource
  deleted?: number
}

type CatalogEntry = {
  sortkey: string
  name?: string
  title?: string
  game_id: string | number
  uri?: string
}

export type LcpLedgerEntry = { fp: string; active: boolean; version: string }
export type LcpState = { fp: string; active: boolean; version: string }
export type LcpAction = 'none' | 'push' | 'pull' | 'tombstone' | 'removeLocal' | 'forget'

const SORTKEY_PREFIX = 'lcp_'

const ledger = ref<Record<string, LcpLedgerEntry>>({})
let ledgerUser: string | null = null
const hashCache = new WeakMap<ContentPack, string>()
const skippedCatalog = new Set<string>()
let catalogRequest: Promise<CatalogEntry[]> | null = null

export const lcpSortkey = (packId: string) => `${SORTKEY_PREFIX}${packId}`
const installedPacks = () => ContentPackStore().ContentPacks as unknown as ContentPack[]
export const packIdFromSortkey = (sortkey: string) => sortkey.slice(SORTKEY_PREFIX.length)

export function lcpSyncEnabled(): boolean {
  return !!UserMetadataStore().SyncSettings?.includeLcps && getPatreonTierValue() >= 1
}

export function packBlob(pack: ContentPack): string {
  const { id, manifest, data } = pack.Serialize()
  return JSON.stringify({ id, manifest, data })
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function gzip(text: string): Promise<Blob> {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
}

export function gunzip(blob: Blob): Promise<string> {
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

const catalogFp = (catalog: ContentPackCatalogSource, version: string) =>
  `catalog:${catalog.sortkey}:${version}`

export const rowFp = (row: LcpRow) =>
  row.catalog ? catalogFp(row.catalog, row.pack_version ?? '') : (row.hash ?? '')

async function localFp(pack: ContentPack): Promise<string> {
  if (pack.Catalog) return catalogFp(pack.Catalog, pack.Version)
  let hash = hashCache.get(pack)
  if (!hash) {
    hash = await sha256(packBlob(pack))
    hashCache.set(pack, hash)
  }
  return hash
}

export function decideLcpAction(
  local: LcpState | undefined,
  row: LcpRow | undefined,
  entry: LcpLedgerEntry | undefined
): LcpAction {
  const live = row && !row.deleted ? row : undefined
  const sameAsEntry = (state: { fp: string; active: boolean }) =>
    !!entry && state.fp === entry.fp && state.active === entry.active

  if (local && live) {
    const cloud = { fp: rowFp(live), active: live.active ?? true }
    if (local.fp === cloud.fp && local.active === cloud.active) return 'none'
    if (!entry && local.fp !== cloud.fp)
      return isNewer(local.version, live.pack_version) ? 'push' : 'pull'
    return !sameAsEntry(local) && sameAsEntry(cloud) ? 'push' : 'pull'
  }
  if (local) return row?.deleted && sameAsEntry(local) ? 'removeLocal' : 'push'
  if (live) return entry?.fp === rowFp(live) ? 'tombstone' : 'pull'
  return 'forget'
}

function isNewer(version: string, than: string | undefined): boolean {
  const a = semver.coerce(version)
  const b = semver.coerce(than ?? '')
  return !!a && (!b || semver.gt(a, b))
}

function ledgerStorageKey(userId: string) {
  return `cc_lcp_ledger_${userId}`
}

function loadLedger(): Record<string, LcpLedgerEntry> {
  const userId = AuthStore().Cognito.userId ?? ''
  if (ledgerUser !== userId) {
    ledgerUser = userId
    try {
      ledger.value = JSON.parse(localStorage.getItem(ledgerStorageKey(userId)) || '{}')
    } catch {
      ledger.value = {}
    }
  }
  return ledger.value
}

function saveLedger() {
  if (ledgerUser) localStorage.setItem(ledgerStorageKey(ledgerUser), JSON.stringify(ledger.value))
}

function loadCatalog(): Promise<CatalogEntry[]> {
  catalogRequest ??= collectionDataQuery().catch((e: unknown) => {
    catalogRequest = null
    throw e
  })
  return catalogRequest
}

async function backfillCatalogTags(packs: ContentPack[]) {
  const untagged = packs.filter(p => !p.Catalog)
  if (!untagged.length) return
  const catalog = await loadCatalog()
  let changed = false
  for (const pack of untagged) {
    const entry = catalog.find(
      e => e.uri && (e.name === pack.Manifest.name || e.title === pack.Manifest.name)
    )
    if (!entry) continue
    pack.SetCatalog({ sortkey: entry.sortkey, game_id: entry.game_id, item_uri: entry.uri! })
    hashCache.delete(pack)
    changed = true
  }
  if (changed) await ContentPackStore().saveUserData()
}

async function writeRow(row: LcpRow) {
  const res = await updateItem(row)
  if (res?.error) throw new Error(res.error)
  if (res?.data) CloudDataStore().setCloudDataItem(res.data)
}

async function pushPack(pack: ContentPack, fp: string, existing: LcpRow | undefined) {
  const row: LcpRow = {
    sortkey: lcpSortkey(pack.ID),
    name: pack.Name,
    pack_version: pack.Version,
    active: pack.Active,
    item_modified: Date.now(),
  }
  if (pack.Catalog) {
    await writeRow({ ...row, catalog: pack.Catalog, size: 0 })
    return
  }
  const uri = `${AuthStore().Cognito.userId}/lcp/${fp}.json.gz`
  let size = existing?.size ?? 0
  if (existing?.uri !== uri) {
    if (CloudDataStore().CloudStorageFull) throw new Error('Cloud storage full')
    const body = await gzip(packBlob(pack))
    const presign = (await getUploadPresigns([uri]))[uri]
    if (!presign) throw new Error('No presign returned.')
    if (!(await uploadToS3(body, presign, 'application/gzip'))) throw new Error('Upload failed.')
    size = body.size
  }
  await writeRow({ ...row, uri, hash: fp, size })
}

async function fetchBlobPack(row: LcpRow): Promise<IContentPack> {
  const url = `${import.meta.env.VITE_APP_USERDATA_DISTRIBUTOR || ''}/${row.uri}`
  const res = await fetch(url, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`LCP download failed: ${res.status}`)
  const text = await gunzip(await res.blob())
  if ((await sha256(text)) !== row.hash) throw new Error(`LCP hash mismatch: ${row.sortkey}`)
  return { ...JSON.parse(text), active: row.active ?? true }
}

async function installCatalogPack(row: LcpRow): Promise<boolean> {
  const sortkey = row.catalog!.sortkey
  if (skippedCatalog.has(sortkey)) return false
  try {
    const entry = (await loadCatalog()).find(e => e.sortkey === sortkey)
    if (!entry) throw new Error(`Catalog entry not found: ${sortkey}`)
    const { UserStore } = await import('@/user/store')
    await UserStore().downloadLcp(entry)
    return true
  } catch (e) {
    skippedCatalog.add(sortkey)
    logger.warn(`LcpSync: unable to install catalog pack ${row.name}`, e)
    NotificationStore().addCloudNotification(
      i18n.global.t('notify.lcp.syncNotEntitled', { name: row.name }),
      'warning'
    )
    return false
  }
}

export function lcpPendingCount(): number {
  if (!lcpSyncEnabled()) return 0
  const entries = loadLedger()
  const packs = installedPacks().filter(p => !p.Missing)
  const localIds = new Set(packs.map(p => p.ID))
  const pending = new Set<string>()
  for (const p of packs) {
    const e = entries[p.ID]
    if (!e || e.active !== p.Active || e.version !== p.Version) pending.add(p.ID)
  }
  for (const id of Object.keys(entries)) if (!localIds.has(id)) pending.add(id)
  for (const row of CloudDataStore().CloudLcps) {
    const id = packIdFromSortkey(row.sortkey)
    const e = entries[id]
    const changed = row.deleted
      ? !!e && localIds.has(id)
      : !e || rowFp(row) !== e.fp || (row.active ?? true) !== e.active
    if (changed) pending.add(id)
  }
  return pending.size
}

export async function eligibleUploadBytes(): Promise<number> {
  await backfillCatalogTags(installedPacks())
  const rows = new Map(CloudDataStore().CloudLcps.map(r => [packIdFromSortkey(r.sortkey), r]))
  let total = 0
  for (const pack of installedPacks()) {
    if (pack.Catalog || pack.Missing) continue
    const row = rows.get(pack.ID)
    if (row && !row.deleted && row.hash === (await localFp(pack))) continue
    total += (await gzip(packBlob(pack))).size
  }
  return total
}

export async function syncLcps(): Promise<void> {
  const umStore = UserMetadataStore()
  if (!umStore.SyncSettings?.includeLcps) return
  if (getPatreonTierValue() < 1) {
    logger.info('LcpSync: Patreon tier insufficient, disabling LCP sync')
    umStore.SyncSettings.includeLcps = false
    await umStore.setUserMetadata()
    return
  }

  const store = ContentPackStore()
  await backfillCatalogTags(installedPacks())

  const entries = loadLedger()
  const rows = new Map(CloudDataStore().CloudLcps.map(r => [packIdFromSortkey(r.sortkey), r]))
  const packs = new Map(installedPacks().map(p => [p.ID, p]))
  const storedIds = new Set((await GetKeys('content')) as string[])
  const ids = [...new Set([...packs.keys(), ...rows.keys(), ...Object.keys(entries)])]

  const toInstall: IContentPack[] = []
  const toRemove: string[] = []
  const catalogInstalls: LcpRow[] = []
  const activeChanges: { id: string; active: boolean }[] = []
  let failures = 0

  await forEachPooled(ids, async id => {
    const pack = packs.get(id)
    if (pack?.Missing || (!pack && storedIds.has(id))) return
    const row = rows.get(id)
    try {
      const local = pack
        ? { fp: await localFp(pack), active: pack.Active, version: pack.Version }
        : undefined
      const action = decideLcpAction(local, row, entries[id])
      const record = (state: LcpState) => {
        entries[id] = { fp: state.fp, active: state.active, version: state.version }
      }

      if (action === 'none') record(local!)
      else if (action === 'push') {
        await pushPack(pack!, local!.fp, row && !row.deleted ? row : undefined)
        record(local!)
      } else if (action === 'pull') {
        const cloud = {
          fp: rowFp(row!),
          active: row!.active ?? true,
          version: row!.pack_version ?? '',
        }
        if (local?.fp === cloud.fp) activeChanges.push({ id, active: cloud.active })
        else if (row!.catalog) {
          catalogInstalls.push(row!)
          return
        } else toInstall.push(await fetchBlobPack(row!))
        record(cloud)
      } else if (action === 'tombstone') {
        await writeRow({
          sortkey: row!.sortkey,
          name: row!.name,
          item_modified: Date.now(),
          deleted: Date.now(),
          size: 0,
        })
        delete entries[id]
      } else if (action === 'removeLocal') {
        toRemove.push(id)
        delete entries[id]
      } else delete entries[id]
    } catch (e) {
      failures++
      logger.error(`LcpSync: failed to sync ${row?.name ?? pack?.Name ?? id}`, e)
    }
  })

  for (const row of catalogInstalls) {
    if (!(await installCatalogPack(row))) continue
    const id = packIdFromSortkey(row.sortkey)
    activeChanges.push({ id, active: row.active ?? true })
    entries[id] = { fp: rowFp(row), active: row.active ?? true, version: row.pack_version ?? '' }
  }

  const touched = toInstall.length + toRemove.length + activeChanges.length > 0
  for (const id of toRemove) await store.deleteContentPack(id, true)
  if (toInstall.length) await store.installContentPacks(toInstall)
  for (const { id, active } of activeChanges) {
    store.ContentPacks.find(p => p.ID === id)?.SetActive(active)
  }
  for (const pack of toInstall.filter(p => !p.active)) {
    store.ContentPacks.find(p => p.ID === pack.id)?.SetActive(false)
  }
  if (touched) {
    await store.saveUserData()
    const { CompendiumStore } = await import('@/features/compendium/store')
    await CompendiumStore().refreshExtraContent()
  }

  ledger.value = { ...entries }
  saveLedger()

  if (failures) {
    NotificationStore().addCloudNotification(
      i18n.global.t('notify.lcp.syncFailed', { n: failures }, failures),
      'error'
    )
  }
}
