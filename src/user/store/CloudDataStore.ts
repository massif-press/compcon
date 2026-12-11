import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import { getUserDataChanged, bulkDelete, cloudDelete } from '@/io/apis/account'
import { DbItemMetadata } from '@/classes/components/cloud/CloudController'
import type { dbItemMeta } from '@/classes/components/cloud/CloudController'
import type { CollectionMetadata } from '@/classes/components/cloud/ContentCollection'
import { getItemRegistration, allRegistrations } from '@/classes/components/cloud/ItemRegistry'
import { normalizeItemType, expandFilterTypes } from '@/classes/components/cloud/ItemTypeMap'
import { setServerTimeOffset } from '@/classes/components/cloud/fieldMerge'
import { AuthStore } from './AuthStore'
import { UserMetadataStore } from './UserMetadataStore'
import { NotificationStore } from './NotificationStore'
import { ContentCollectionStore } from '@/features/compendium/store'
import { NpcStore } from '@/features/gm/store/npc_store'
import { NarrativeStore } from '@/features/gm/store/narrative_store'
import logger from '../logger'
import type { LcpRow } from '@/classes/components/cloud/LcpSync'

export interface SyncableItem {
  ID: string
  Name: string
  ItemType: string
  CloudController: {
    Metadata: DbItemMetadata
    isSynced: boolean
    serverVersionChanged: boolean
    syncFromCloud(): Promise<void>
  }
  SaveController?: {
    IsDeleted: boolean
    IsRemote: boolean
    RemoteCode?: string
    DeleteTime?: number
  }
  IsCloudOnly?: boolean
}

let _isFirstMetadataLoad = true
let _metadataFetchInFlight: Promise<void> | null = null

export const CloudDataStore = defineStore('cloudData', {
  state: () => ({
    CloudItems: [] as dbItemMeta[],
    CloudArchives: [] as dbItemMeta[],
    CloudImages: [] as dbItemMeta[],
    CloudLcps: [] as LcpRow[],
    UserPublishedCollections: [] as dbItemMeta[],
    RemoteCollections: [] as CollectionMetadata[],
    LastQuery: 0,
    CloudSizeMap: {} as Record<string, number>,
    SyncVersion: 0,
  }),
  getters: {
    CloudStorageUsed(): number {
      return Object.values(this.CloudSizeMap).reduce((a: number, b: number) => a + b, 0)
    },
    MaxCloudStorage(): number {
      const tier =
        UserMetadataStore().UserMetadata?.PatreonData?.profile?.tierData?.title?.toLowerCase() ?? ''
      let baseMbVal = 250
      if (tier === 'diasporan') baseMbVal = 1000
      else if (tier === 'cosmopolitan') baseMbVal = 5000
      else if (tier === 'lancer' || tier === 'nhp' || tier === 'monist') baseMbVal = 10000
      return baseMbVal * 1024 * 1024
    },
    CollectionPublishLimit(): number {
      if (window.location.hostname === 'localhost') return -1
      const tier =
        UserMetadataStore().UserMetadata?.PatreonData?.profile?.tierData?.title?.toLowerCase() ?? ''
      if (tier === 'diasporan') return 3
      if (tier === 'cosmopolitan' || tier === 'lancer' || tier === 'nhp' || tier === 'monist')
        return -1
      return 0
    },
    CloudStorageFull(): boolean {
      return this.CloudStorageUsed > this.MaxCloudStorage
    },
    UserCollections() {
      const data = ContentCollectionStore().ContentCollections
      data.forEach(c => {
        const meta = this.UserPublishedCollections.find(x => x.sortkey.split('_')[1] === c.ID)
        if (meta) c.Metadata = meta as any
      })
      return data
    },
    SyncItemTypes(): string[] {
      return expandFilterTypes(UserMetadataStore().UserMetadata.SyncSettings.itemTypes)
    },
  },
  actions: {
    resetLastQuery(): void {
      this.LastQuery = 0
      this.CloudItems = []
      this.CloudArchives = []
      this.CloudImages = []
      this.CloudLcps = []
      this.UserPublishedCollections = []
      this.CloudSizeMap = {}
      _isFirstMetadataLoad = true
    },
    buildLocalIndex(): Map<string, SyncableItem> {
      const index = new Map<string, SyncableItem>()
      for (const [type, reg] of allRegistrations()) {
        for (const item of reg.getAll()) {
          const key = `${type}_${item.ID}`
          if (!index.has(key)) index.set(key, item as SyncableItem)
        }
      }
      return index
    },
    getLocalItem(sortkey: string, index?: Map<string, SyncableItem>): SyncableItem | undefined {
      const parts = sortkey.split('_')
      const datatype = parts[0]
      if (
        datatype === 'meta' ||
        datatype === 'archive' ||
        datatype === 'image' ||
        datatype === 'collection' ||
        datatype === 'lcp'
      )
        return undefined
      const rawType = parts[1]
      const id = parts.slice(2).join('_')
      const normalized = normalizeItemType(rawType)

      const reg = getItemRegistration(normalized)
      if (reg) {
        if (index) return index.get(`${normalized}_${id}`)
        return reg.getAll().find((item: any) => item.ID === id) as SyncableItem | undefined
      }

      if (normalized === 'npc') {
        return NpcStore().Npcs.find((n: any) => n.ID === id) as SyncableItem | undefined
      }
      if (normalized === 'collectionitem' || normalized === 'narrative') {
        return NarrativeStore().CollectionItems.find((n: any) => n.ID === id) as
          | SyncableItem
          | undefined
      }

      logger.error('getLocalItem / unknown item type:', rawType)
      return undefined
    },
    setCloudDataItem(item: any): void {
      if (item.sortkey === 'meta') return

      const datatype = item.sortkey.split('_')[0]
      let arrType = ''
      switch (datatype) {
        case 'savedata':
          arrType = 'CloudItems'
          break
        case 'archive':
          arrType = 'CloudArchives'
          break
        case 'image':
          arrType = 'CloudImages'
          break
        case 'lcp':
          arrType = 'CloudLcps'
          break
        case 'collection': {
          const localOwnedCollection = ContentCollectionStore().ContentCollections.find(
            x => x.ID === item.sortkey.split('_')[1]
          )
          if (localOwnedCollection) {
            localOwnedCollection.Metadata = item
          } else {
            logger.info('Unable to find local collection:', item)
          }
          arrType = 'UserPublishedCollections'
          break
        }
      }

      const idx = (this as any)[arrType].findIndex((i: any) => i.sortkey === item.sortkey)
      if (idx > -1) (this as any)[arrType][idx] = { ...(this as any)[arrType][idx], ...item }
      else (this as any)[arrType].push(item)
    },
    async setMetadataFromDynamo(): Promise<void> {
      if (_metadataFetchInFlight) return _metadataFetchInFlight
      _metadataFetchInFlight = this._setMetadataFromDynamoImpl()
      try {
        await _metadataFetchInFlight
      } finally {
        _metadataFetchInFlight = null
      }
    },
    async _setMetadataFromDynamoImpl(): Promise<void> {
      const authStore = AuthStore()
      const umStore = UserMetadataStore()
      const notifStore = NotificationStore()

      if (this.LastQuery === 0 && authStore.Cognito.userId) {
        const stored = localStorage.getItem(`cc_last_query_${authStore.Cognito.userId}`)
        if (stored) this.LastQuery = parseInt(stored, 10) || 0
      }
      const doFullFetch = this.LastQuery === 0 || _isFirstMetadataLoad
      _isFirstMetadataLoad = false

      if (doFullFetch) {
        this.CloudArchives = []
        this.CloudItems = []
        this.CloudImages = []
        this.CloudLcps = []
        this.UserPublishedCollections = []

        const result = await getUserDataChanged(authStore.Cognito.userId!, 0)
        this.LastQuery = result.serverTime
        setServerTimeOffset(result.serverTime)
        if (authStore.Cognito.userId) {
          localStorage.setItem(`cc_last_query_${authStore.Cognito.userId}`, String(this.LastQuery))
        }
        const newSizeMap: Record<string, number> = {}
        const localIndex = this.buildLocalIndex()
        result.items.forEach((item: any) => {
          if (item.sortkey.startsWith('lcp_')) {
            this.setCloudDataItem(item)
            if (!item.deleted && item.size) newSizeMap[item.sortkey] = item.size
            return
          }
          if (item.deleted) {
            const localItem = this.getLocalItem(item.sortkey, localIndex)
            if (localItem) {
              toRaw(localItem).CloudController.Metadata = item
              const raw = toRaw(localItem) as any
              if (raw.SaveController && !raw.SaveController.IsDeleted) {
                raw.SaveController.DeleteTime = item.deleted
                raw.SaveController.saveSilent?.()
                notifStore.addCloudNotification(
                  `"${item.name}" was deleted on another device.`,
                  'warning'
                )
              }
            }
            return
          }
          const localItem = this.getLocalItem(item.sortkey, localIndex)
          if (item.size && !isNaN(item.size)) newSizeMap[item.sortkey] = item.size
          if (localItem) {
            toRaw(localItem).CloudController.Metadata = item
          } else {
            this.setCloudDataItem(item)
          }
        })
        this.CloudSizeMap = newSizeMap
      } else {
        const result = await getUserDataChanged(authStore.Cognito.userId!, this.LastQuery)
        this.LastQuery = result.serverTime
        setServerTimeOffset(result.serverTime)
        if (authStore.Cognito.userId) {
          localStorage.setItem(`cc_last_query_${authStore.Cognito.userId}`, String(this.LastQuery))
        }

        result.items.forEach((item: any) => {
          if (item.sortkey.startsWith('lcp_')) {
            this.setCloudDataItem(item)
            if (!item.deleted && item.size) this.CloudSizeMap[item.sortkey] = item.size
            else delete this.CloudSizeMap[item.sortkey]
            return
          }
          const localItem = this.getLocalItem(item.sortkey)
          if (item.deleted) {
            delete this.CloudSizeMap[item.sortkey]
            this.CloudItems = this.CloudItems.filter(x => x.sortkey !== item.sortkey)
            if (localItem) {
              toRaw(localItem).CloudController.Metadata = item
              const raw = toRaw(localItem) as any
              if (raw.SaveController && !raw.SaveController.IsDeleted) {
                raw.SaveController.DeleteTime = item.deleted
                raw.SaveController.saveSilent?.()
                notifStore.addCloudNotification(
                  `"${item.name}" was deleted on another device.`,
                  'warning'
                )
              }
            }
            return
          }
          if (item.size && !isNaN(item.size)) {
            this.CloudSizeMap[item.sortkey] = item.size
          } else {
            delete this.CloudSizeMap[item.sortkey]
          }
          if (localItem) {
            toRaw(localItem).CloudController.Metadata = item
          } else {
            this.setCloudDataItem(item)
          }
        })
      }

      const { RemoteItemStore } = await import('./RemoteItemStore')
      await RemoteItemStore().setMetadataForRemotes()

      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      umStore.UserMetadata // touch to keep reactive

      this.SyncVersion++
    },
    async permDeleteFlaggedItems(): Promise<number> {
      const umStore = UserMetadataStore()
      const flagged = [...this.CloudItems, ...this.CloudLcps].filter(x => x.deleted)

      const BULK_SIZE = 25
      for (let i = 0; i < flagged.length; i += BULK_SIZE) {
        const batch = flagged.slice(i, i + BULK_SIZE)
        const sortkeys = batch.map(item => item.sortkey)
        const uris = batch.flatMap(item => (item.uri ? [item.uri] : []))
        try {
          const result = await bulkDelete(umStore.UserMetadata.UserID, sortkeys, uris)
          if (result.unprocessed > 0) {
            logger.warn(`permDeleteFlaggedItems: ${result.unprocessed} unprocessed items`)
          }
        } catch (e) {
          logger.error(
            'permDeleteFlaggedItems: bulk delete failed, falling back to individual deletes',
            e
          )
          await Promise.allSettled(
            batch.map((item: any) =>
              cloudDelete(umStore.UserMetadata.UserID, item.sortkey, item.uri)
            )
          )
        }
      }

      const deletedSortkeys = new Set(flagged.map(x => x.sortkey))
      this.CloudItems = this.CloudItems.filter(x => !deletedSortkeys.has(x.sortkey))
      this.CloudLcps = this.CloudLcps.filter(x => !deletedSortkeys.has(x.sortkey))

      return flagged.length
    },
    async deleteAllCloudData(): Promise<void> {
      const umStore = UserMetadataStore()
      const allItems = [
        ...this.CloudItems,
        ...this.CloudArchives,
        ...this.CloudImages,
        ...this.CloudLcps,
      ]

      const BULK_SIZE = 25
      for (let i = 0; i < allItems.length; i += BULK_SIZE) {
        const batch = allItems.slice(i, i + BULK_SIZE)
        const sortkeys = batch.map(item => item.sortkey)
        const uris = batch.flatMap(item => (item.uri ? [item.uri] : []))

        try {
          const result = await bulkDelete(umStore.UserMetadata.UserID, sortkeys, uris)
          if (result.unprocessed > 0) {
            logger.warn(`Bulk delete had ${result.unprocessed} unprocessed items`)
          }
        } catch (e) {
          logger.error('Bulk delete failed, falling back to individual deletes:', e)
          await Promise.allSettled(
            batch.map((item: any) =>
              cloudDelete(umStore.UserMetadata.UserID, item.sortkey, item.uri)
            )
          )
        }
      }

      this.CloudItems = []
      this.CloudArchives = []
      this.CloudImages = []
      this.CloudLcps = []
      this.UserPublishedCollections = []
      umStore.UserMetadata.RemoteItems = []
      await umStore.setUserMetadata()
    },
  },
})
