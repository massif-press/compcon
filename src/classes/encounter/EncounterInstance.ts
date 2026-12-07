import { markRaw, reactive } from 'vue'
import { i18n } from '@/i18n'
import logger from '@/user/logger'
import {
  CloudController,
  ICloudData,
  ICloudSyncable,
  ISaveData,
  ISaveable,
  SaveController,
} from '../components'
import {
  CombatantData,
  DESERIALIZE_ACTOR,
  Encounter,
  IEncounterData,
  isOutOfCombat,
  makeCombatant,
} from './Encounter'
import type { CombatantSide, CombatantType } from './Encounter'
import type { Unit } from '../npc/unit/Unit'
import type { Doodad } from '../npc/doodad/Doodad'
import { Deployable } from '../components/feature/deployable/Deployable'
import type { ICombatant } from '../components/combat/ICombatant'
import { ItemType } from '../enums'
import { Pilot, PilotData } from '../pilot/Pilot'
import { Placeholder } from './Placeholder'
import { NarrativeController } from '../narrative/NarrativeController'
import { deployToCombatant } from '../components/feature/deployable/DeployableInstance'
import { Eidolon } from '../npc/eidolon/Eidolon'
import { combatantRef } from '../components/combat/log/refs'
import { combatControllers } from '../components/combat/ActorIdentity'
import { buildStream } from '../components/combat/log/stream'
import { eventsFor, recordersFor } from '../components/combat/log/CombatLogRecorder'
import { commitOutcome } from '../components/combat/log/outcome'
import type { IOutcome } from '../components/combat/log/outcome'
import type { ILogStream } from '../components/combat/log/events'
import type { InstanceLayouts } from '@/features/active_mode/layoutOptions'
import type { TurnWizardClosePolicy } from '@/features/active_mode/turnWizard'

type PlayMode = 'full' | 'simple'

interface IEncounterInstanceData {
  itemType: 'EncounterInstance'
  id: string
  combatants: any[]
  round: number
  save: ISaveData
  cloud: ICloudData
  encounter: IEncounterData
  isActive?: boolean
  autosave?: boolean
  play_mode?: PlayMode
  layout?: InstanceLayouts
  turn_wizard_close?: TurnWizardClosePolicy
  simple_tickbars?: boolean
  force_complex_tickbars?: boolean
  layout_columns?: boolean
  max_masonry_columns?: number
}

function applyPlayMode(actor: any, mode: PlayMode, layouts?: InstanceLayouts): void {
  const roots = [
    actor?.CombatController,
    ...(actor?.Layers ?? []).map((l: any) => l.CombatController),
  ]
  const trackMovement = layouts?.[mode]?.trackMovement ?? true
  for (const cc of roots) {
    if (!cc) continue
    cc.ManualPlay = mode === 'simple'
    cc.TrackMovement = trackMovement
  }
  if (mode !== 'simple') return
  for (const cc of [...roots, actor?.ActiveMech?.CombatController]) if (cc) cc.PendingChecks = []
}

function hasPendingMeltdown(c: CombatantData): boolean {
  return [c.actor?.CombatController, c.actor?.ActiveMech?.CombatController].some(
    cc => !!cc?.TimedEffectController.Pending('self_destruct', 'reactor_meltdown')
  )
}

class EncounterInstance implements ISaveable, ICloudSyncable {
  public readonly ItemType: ItemType = ItemType.EncounterInstance
  public readonly DataType: string = 'savedata'
  public readonly StorageType: string = 'active_encounters'
  public readonly Name: string = 'encounter_instance'

  public Combatants: CombatantData[] = []
  public Encounter!: Encounter
  public Autosave: boolean = true
  public PlayMode: PlayMode = 'full'
  public Layout?: InstanceLayouts
  public TurnWizardClose?: TurnWizardClosePolicy
  public SimpleTickbars: boolean = false
  public ForceComplexTickbars: boolean = false
  public LayoutColumns: boolean = true
  public MaxMasonryColumns: number = 1

  private _id: string
  private _round: number = 0
  private _cachedEncounterData: IEncounterData | null = null

  public IsActive: boolean = false
  public IsArchived: boolean = false

  public SaveController: SaveController
  public CloudController: CloudController

  public RollHistory: string[] = []

  constructor(
    data?: IEncounterInstanceData,
    encounter?: Encounter,
    pilots: Pilot[] = [],
    placeholders: Placeholder[] = []
  ) {
    this.Name = i18n.global.t('classes.newEncounter')
    this._id = data?.id || crypto.randomUUID()
    this._round = data?.round || 1
    this.IsActive = data?.isActive || false
    this.Layout = data?.layout
    this.TurnWizardClose = data?.turn_wizard_close
    this.SimpleTickbars = data?.simple_tickbars || false
    this.ForceComplexTickbars = data?.force_complex_tickbars || false
    this.LayoutColumns = data?.layout_columns ?? true
    this.MaxMasonryColumns = data?.max_masonry_columns || 1

    if (data) {
      if (data.combatants)
        this.Combatants = data.combatants.map(c => Encounter.DeserializeCombatant(c))
      else this.Combatants = []
      this.Encounter = Encounter.Deserialize(data.encounter)
      this.Name = this.Encounter.Name
      this.Autosave = data.autosave ?? true
    } else {
      if (!encounter) {
        throw new Error(
          'EncounterInstance constructor requires encounter data if no serialized data is provided.'
        )
      }
      const eData = Encounter.Serialize(encounter)
      delete eData.combatants
      this.Encounter = Encounter.Deserialize(eData)

      this.Combatants = [
        ...encounter.Combatants.map(c =>
          Encounter.DeserializeCombatant(Encounter.SerializeCombatant(c))
        ),
        ...pilots.map(p => {
          const pData = p.Serialize() as PilotData
          pData.mechs = [pData.mechs[0]]
          const actor = Pilot.Deserialize(pData)

          return makeCombatant(actor, 'pilot', {
            id: p.ID,
            index: -1,
            number: -1,
            side: 'ally',
            status: undefined,
            pilotStatus: undefined,
            mechStatus: undefined,
          })
        }),
        ...placeholders.map(ph =>
          makeCombatant(ph, 'placeholder', {
            id: ph.ID,
            index: -1,
            number: -1,
            side: ph.Side,
            status: undefined,
            pilotStatus: undefined,
            mechStatus: undefined,
          })
        ),
      ]

      this.Combatants.sort((a, b) => a.index - b.index)

      const playerCount = pilots.length + placeholders.length
      this.Combatants = this.Combatants.filter(c => !c.playerCount || c.playerCount <= playerCount)

      this.StampLogContext()
      this.ApplyPassiveResistances()

      this.Combatants.forEach((combatant, index) => {
        combatant.index = index
        if (combatant.type === 'pilot') {
          combatant.actor.SetStats()
        } else if (combatant.actor instanceof Eidolon) {
          this.PrepareEidolon(combatant)
          return
        } else {
          combatant.actor.CombatController.StatController.applyRegisteredCustomStats()
        }
        if (combatant.actor.FeatureController?.BonusController)
          combatant.actor.FeatureController.BonusController.applyToStats(
            combatant.actor.CombatController.StatController,
            this
          )
        combatant.actor.CombatController.StatController.resetCurrentStats()
      })
    }

    this._cachedEncounterData = markRaw(Encounter.Serialize(this.Encounter))
    this.Encounter.IsInstance = true
    markRaw(this.Encounter)
    this.Encounter.NarrativeController = reactive(
      this.Encounter.NarrativeController
    ) as NarrativeController

    this.Combatants.forEach(c => {
      c.actor.IsEncounterInstance = true
      this._markStaticControllers(c.actor)
    })

    // TODO: this is a fix for previously missed .number property on combatants, can be removed soon
    const seen = [] as string[]
    this.Combatants.filter(x => !x.number || x.number === 1).forEach((c: any) => {
      seen.push(c.actor.Name)
      c.number = seen.filter(x => x === c.actor.Name).length
    })

    this.SaveController = new SaveController(this)
    this.CloudController = new CloudController(this)
    this.SetPlayMode(data?.play_mode ?? 'full')
  }

  public SetPlayMode(mode: PlayMode): void {
    this.PlayMode = mode
    for (const c of this.Combatants) applyPlayMode(c.actor, mode, this.Layout)
  }

  private _markStaticControllers(actor: any): void {
    const staticKeys = [
      'SkillsController',
      'TalentsController',
      'MechSkillsController',
      'LicenseController',
      'BondController',
      'CoreBonusController',
      'PortraitController',
      'BrewController',
      'CloudController',
      'NarrativeController',
      'FolderController',
      'NpcClassController',
    ]
    for (const key of staticKeys) {
      if (actor[key]) markRaw(actor[key])
    }
    // Mark static controllers on any loaded mechs
    if (actor.Mechs) {
      for (const mech of actor.Mechs) {
        if (mech?.PortraitController) markRaw(mech.PortraitController)
      }
    }
  }

  public Deploy(deployable: Deployable, combatant: CombatantData): void {
    deployToCombatant(deployable, combatant)
  }

  public get PlayerCount(): number {
    return this.Combatants.filter(
      c =>
        c.type === 'pilot' ||
        (c.type === 'placeholder' && c.side === 'ally' && c.actor.PlaceholderType === 'pilot')
    ).length
  }

  public get HostileCount(): number {
    return this.Combatants.filter(
      c => c.side === 'ally' && ['pilot', 'placeholder', 'unit'].includes(c.type)
    ).length
  }

  public AddFromRoster(rosterItem: Unit | Doodad | Eidolon, side: CombatantSide): CombatantData {
    const type = rosterItem.ItemType.toLowerCase() as CombatantType
    const actor = DESERIALIZE_ACTOR[type](JSON.parse(JSON.stringify(rosterItem.CreateInstance())))

    const combatant = makeCombatant(actor, type, {
      id: actor.ID,
      index: this.Combatants.length,
      number: this.Combatants.filter(c => c.actor.Name === actor.Name).length + 1,
      side,
    })
    combatant.actor.IsEncounterInstance = true
    this._markStaticControllers(combatant.actor)
    this.Combatants.push(combatant)
    return combatant
  }

  public PrepareEidolon(combatant: CombatantData): void {
    ;(combatant.actor as unknown as Eidolon).PrepareForEncounter(
      this.PlayerCount,
      this.HostileCount,
      this
    )
  }

  public ScaleEidolons(): void {
    for (const c of this.Combatants) {
      if (c.actor instanceof Eidolon) c.actor.ScaleToEncounter(this.PlayerCount, this.HostileCount)
    }
  }

  public ApplyPassiveResistances(): void {
    for (const c of this.Combatants) {
      combatControllers(c.actor).forEach(cc => cc.ApplyPassiveResistances())
    }
  }

  public RenewID(): void {
    this._id = crypto.randomUUID()
    this.CloudController.ResetIdentity()
    this.SaveController.RemoteCode = ''
    this.SaveController.RemoteAuthor = ''
    this.SaveController.RemoteCollection = ''
    this.StampLogContext()
  }

  public StampLogContext(source: 'gm' | 'self' = 'gm'): void {
    for (const c of this.Combatants) {
      for (const log of recordersFor(c.actor)) {
        log.EncounterId = this.ID
        log.Source = source
        log.CampaignId = (this as any).Campaign || undefined
        log.Side = c.side
      }
    }
  }

  public RecordEncounterStart(): void {
    for (const c of this.Combatants) {
      c.actor.CombatController.Record('encounter.start', { name: this.Name })
    }
  }

  public get Stream(): ILogStream {
    const events = this.Combatants.flatMap(c => eventsFor(c.actor))
    const tagged = events.find(e => e.campaignId || e.missionId)
    return buildStream(
      {
        encounterId: this.ID,
        encounterName: this.Encounter.Name,
        campaignId: tagged?.campaignId,
        missionId: tagged?.missionId,
        start: this.Created,
        rounds: this.Round,
      },
      this.Combatants.map(combatantRef),
      events
    )
  }

  public EndEncounter(result = '', outcomes: Record<string, IOutcome> = {}): void {
    for (const c of this.Combatants) if (outcomes[c.id]) commitOutcome(c, outcomes[c.id])
    for (const c of this.Combatants) {
      combatControllers(c.actor).forEach(cc => cc.EndEncounter())
      c.actor.CombatController.Record('encounter.end', { result, rounds: this.Round })
    }
  }

  public static AlternateSides(
    combatants: { side: string }[],
    previousSide?: string
  ): { side: string }[] {
    const allies = combatants.filter(c => c.side !== 'enemy')
    const enemies = combatants.filter(c => c.side === 'enemy')
    const startWithEnemies = previousSide !== undefined && previousSide !== 'enemy'

    const first = startWithEnemies ? enemies : allies
    const second = startWithEnemies ? allies : enemies

    const longer = first.length >= second.length ? first : second
    return longer.flatMap((_, i) => [first[i], second[i]]).filter(Boolean)
  }

  private _lastSide?: string

  public async EndRound(): Promise<void> {
    for (const c of this.Combatants) {
      if (isOutOfCombat(c) && !hasPendingMeltdown(c)) continue
      c.actor.CombatController.EndRound(this)
      if (c.actor.ActiveMech) c.actor.ActiveMech.CombatController.EndRound(this, true)
    }
    this._lastSide = EncounterInstance.AlternateSides(this.Combatants, this._lastSide).at(-1)?.side
    this._round += 1
    if (this.Autosave) {
      await this.Save()
    }
  }

  public async Save(): Promise<void> {
    await this.SaveController.save()
  }

  public async SaveEncounterNotes(): Promise<void> {
    if (this._cachedEncounterData) {
      NarrativeController.Serialize(this.Encounter, this._cachedEncounterData)
      this._cachedEncounterData.note = this.Encounter.Note
    }
    await this.Save()
  }

  public get Created(): number {
    return this.SaveController.Created
  }

  public get Updated(): number {
    return this.SaveController.LastModified
  }

  public get ID(): string {
    return this._id
  }

  public get Round(): number {
    return this._round
  }

  public set Round(value: number) {
    this._round = value
  }

  public getTargetsSorted(
    targetType: 'ally' | 'enemy' | 'self',
    originSide: 'ally' | 'enemy' | 'neutral',
    self_id?: string
  ): CombatantData[] {
    if (!['ally', 'enemy', 'self'].includes(targetType)) targetType = 'enemy'
    let targetSide = targetType
    if (originSide === 'enemy') {
      if (targetType === 'ally') targetSide = 'enemy'
      else if (targetType === 'enemy') targetSide = 'ally'
    }

    const allTargets: CombatantData[] = []

    this.Combatants.forEach(combatant => {
      allTargets.push(combatant)

      combatant.deployables.forEach(deployable => {
        allTargets.push(
          makeCombatant(deployable as unknown as ICombatant, 'placeholder', {
            id: deployable.ID,
            index: -1,
            number: -1,
            side: combatant.side, // Inherit parent's side
            status: undefined,
            pilotStatus: undefined,
            mechStatus: undefined,
          })
        )
      })
    })

    return allTargets.sort((a, b) => {
      if (targetType === 'self' && self_id) {
        if (a.id === self_id) return -1
        if (b.id === self_id) return 1
      }

      if (a.side !== b.side) {
        if (a.side === targetSide) return -1
        if (b.side === targetSide) return 1

        return a.side.localeCompare(b.side)
      }

      return a.actor.Name.localeCompare(b.actor.Name)
    })
  }

  public static Serialize(instance: EncounterInstance): IEncounterInstanceData {
    if (!instance) {
      logger.error('Attempted to serialize null EncounterInstance')
      return {} as IEncounterInstanceData
    }

    const data = {
      itemType: 'EncounterInstance',
      id: instance.ID,
      combatants: instance.Combatants.map(c => Encounter.SerializeCombatant(c)),
      round: instance._round,
      encounter: instance._cachedEncounterData ?? Encounter.Serialize(instance.Encounter),
      isActive: instance.IsActive,
      autosave: instance.Autosave,
      play_mode: instance.PlayMode,
      layout: instance.Layout && JSON.parse(JSON.stringify(instance.Layout)),
      turn_wizard_close: instance.TurnWizardClose,
      simple_tickbars: instance.SimpleTickbars,
      force_complex_tickbars: instance.ForceComplexTickbars,
      layout_columns: instance.LayoutColumns,
      max_masonry_columns: instance.MaxMasonryColumns,
    } as IEncounterInstanceData

    SaveController.Serialize(instance, data)
    CloudController.Serialize(instance, data)

    return data as IEncounterInstanceData
  }

  public Serialize(): IEncounterInstanceData {
    return EncounterInstance.Serialize(this)
  }

  public Clone(): EncounterInstance {
    const data = JSON.parse(JSON.stringify(EncounterInstance.Serialize(this)))
    data.id = crypto.randomUUID()
    return EncounterInstance.Deserialize(data)
  }

  public static Deserialize(data: IEncounterInstanceData): EncounterInstance {
    if (!data) {
      throw new Error('Cannot deserialize null EncounterInstance')
    }
    const instance = new EncounterInstance(data)
    SaveController.Deserialize(instance, data.save)
    CloudController.Deserialize(instance, data.cloud)
    return instance
  }
}

export { EncounterInstance, applyPlayMode }
export type { IEncounterInstanceData, PlayMode }
