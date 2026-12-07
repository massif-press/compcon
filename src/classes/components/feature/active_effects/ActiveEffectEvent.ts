import { ActiveEffect } from './ActiveEffect'
import { EncounterInstance } from '@/classes/encounter/EncounterInstance'
import { CombatantData } from '@/classes/encounter/Encounter'
import { Damage } from '../../../Damage'
import { DamageType, WeaponType } from '../../../enums'
import { DamageEvent } from './effect_events/damageEvent'
import { ActiveEventTarget } from './effect_events/eventTarget'
import { ResistEvent } from './effect_events/resistEvent'
import { StatusEvent } from './effect_events/statusEvent'
import { OtherEvent } from './effect_events/otherEvent'
import { SpecialEvent } from './effect_events/specialEvent'
import { ActionSummary } from './EffectActionSummary'
import { withLogGroup } from '@/classes/components/combat/log/CombatLogRecorder'
import { itemRef } from '@/classes/components/combat/log/refs'
import { NpcWeapon } from '@/classes/npc/feature/NpcItem/NpcWeapon'
import { Bonus } from '../bonus/Bonus'

function isTargetable(combatant: CombatantData): boolean {
  if (!combatant?.actor) return false
  if (combatant.actor.CombatController?.IsDestroyed) return false
  if (combatant.reinforcement) return false
  const status = String(combatant.status ?? '').toUpperCase()
  return status !== 'DESTROYED' && status !== 'ROUTED' && status !== 'DISENGAGED'
}

class ActiveEffectEvent {
  public ID: string
  public Initiator: CombatantData
  public Effect: ActiveEffect
  public EncounterInstance: EncounterInstance
  public DamageEvents: DamageEvent[] = []
  public StatusEvents: StatusEvent[] = []
  public OtherEvents: OtherEvent[] = []
  public SpecialEvents: SpecialEvent[] = []
  public ResistEvents: ResistEvent[] = []
  private _targets: ActiveEventTarget[] = []
  private _aoe: boolean = false
  public Attack?: 'melee' | 'ranged' | 'tech'
  public TargetDefense?: 'edef' | 'evasion'
  public Save?: 'hull' | 'agi' | 'sys' | 'eng'
  public SaveHalf?: boolean
  public RemoveSpecialStatus?: string[]
  public Staged: boolean = false

  public Accuracy: number = 0
  public AttackBonus: number = 0

  public IsPcLocal: boolean = false
  public Weapon?: any

  constructor(initiator: CombatantData, effect: ActiveEffect, instance: EncounterInstance) {
    this.ID = crypto.randomUUID()
    this.IsPcLocal = instance.ItemType === 'PilotSheet'
    this.Initiator = initiator
    this.Effect = effect
    this.Attack = effect.Attack
    this.TargetDefense = effect.TargetDefense
    this.EncounterInstance = instance
    this._aoe = effect.IsAoE

    this.Accuracy = effect.Accuracy || 0
    this.AttackBonus = effect.AttackBonus || 0

    if (this.Attack)
      this.Accuracy += Bonus.AccuracyFor(
        ['attack', this.Attack === 'tech' ? 'tech_attack' : this.Attack],
        initiator.actor.CombatController?.MechScaleBonuses
      )

    if (this.Attack === 'ranged' || this.Attack === 'melee') {
      this.AttackBonus +=
        initiator.actor.CombatController?.ActiveActor.CombatController?.AttackBonus || 0
    } else if (this.Attack === 'tech') {
      this.AttackBonus +=
        initiator.actor.CombatController?.ActiveActor.CombatController?.TechAttackBonus || 0
    }

    const npcFeatures = initiator.actor.NpcFeatureController?.Features
    if (npcFeatures?.length) {
      const tier = initiator.actor.CombatController.Tier
      const matchingFeature = npcFeatures.find(
        (f: any) => f.ID === effect.ID || f.Actions?.some((a: any) => a.ID === effect.ID)
      )
      if (matchingFeature) {
        if (typeof (matchingFeature as NpcWeapon).Accuracy === 'function')
          this.Accuracy += (matchingFeature as NpcWeapon).Accuracy(tier) || 0
        if (typeof (matchingFeature as NpcWeapon).AttackBonus === 'function')
          this.AttackBonus += (matchingFeature as NpcWeapon).AttackBonus(tier) || 0
      }
    }

    this.RemoveSpecialStatus = effect.RemoveSpecial

    if (effect.Save) {
      this.Save = effect.Save.Stat
    }

    const tier = this.Initiator.actor.CombatController.Tier

    const improvised = effect.ID.startsWith('act_improvised_attack')
      ? (initiator.actor.CombatController?.MechScaleBonuses as Bonus[] | undefined)?.find(
          b =>
            b.ID === 'damage' &&
            b.Overwrite &&
            b.Replace &&
            b.WeaponTypes.includes(WeaponType.Improvised)
        )
      : undefined

    if (effect.Damage)
      this.DamageEvents = effect.Damage.map(
        d =>
          new DamageEvent(
            improvised
              ? new Damage({ ...Damage.Serialize(d), val: improvised.Value as string })
              : d,
            tier
          )
      )
    if (this.DamageEvents[0]) {
      this.SaveHalf = effect.Damage[0].SaveHalf
      this.Save = effect.Damage[0].Save?.Stat ?? this.Save
    }

    if (effect.BonusDamage && this.DamageEvents[0] && this.DamageEvents[0].BonusDamageEvent) {
      this.DamageEvents[0].BonusDamageEvent.DamageRollString = String(effect.BonusDamage.Value)
    }

    if ((effect as any).Activation === 'Invade') {
      this.DamageEvents.push(new DamageEvent(new Damage({ type: DamageType.Heat, val: 2 }), tier))
    }

    if (effect.AddStatus?.length) {
      this.StatusEvents = effect.AddStatus.map(s => new StatusEvent(s))
      this.Save = effect.AddStatus[0].Save?.Stat ?? this.Save
    }

    if (effect.AddSpecial?.length) {
      this.SpecialEvents = effect.AddSpecial.map(s => new SpecialEvent(s))
      this.Save = effect.AddSpecial[0].Save?.Stat ?? this.Save
    }

    if (effect.AddOther?.length) {
      this.OtherEvents = effect.AddOther.map(o => new OtherEvent(o))
      this.Save = effect.AddOther[0].Save?.Stat ?? this.Save
    }

    if (effect.AddResist?.length) {
      this.ResistEvents = effect.AddResist.map(r => new ResistEvent(r))
      this.Save = effect.AddResist[0].Save?.Stat ?? this.Save
    }

    if (this.TargetType === 'self')
      this._targets = [new ActiveEventTarget(this, this.Initiator, effect)]
    else if (this.IsPcLocal)
      this._targets = [new ActiveEventTarget(this, null as unknown as CombatantData, effect)]
    else this._targets = [null as unknown as ActiveEventTarget]

    if (effect.IsAutoSelfResist) this.SetTarget(initiator, 0)
  }

  public get IsSelfOnly(): boolean {
    return this.Effect.IsAutoSelfResist
  }

  private get _allEvents(): (
    | DamageEvent
    | StatusEvent
    | OtherEvent
    | SpecialEvent
    | ResistEvent
  )[] {
    return [
      ...this.DamageEvents,
      ...this.StatusEvents,
      ...this.OtherEvents,
      ...this.SpecialEvents,
      ...this.ResistEvents,
    ]
  }

  public get IsPassive(): boolean {
    return !this._allEvents.length && !this.Save && !this.Attack
  }

  public SetCrit() {
    if (this.AoE) return
    if (this.DamageEvents.length) {
      this.DamageEvents[0].IsCrit = true
      if (this.DamageEvents[0].DamageRollString.includes('d'))
        this.DamageEvents[0].DamageRolledValue = undefined
    }
  }

  public UnsetCrit() {
    if (this.DamageEvents.length) {
      this.DamageEvents[0].IsCrit = false
    }
  }

  public get Grit(): number {
    return this.Initiator.actor.CombatController.RootActor.StatController.getMax('grit') || 0
  }

  public get Targets(): ActiveEventTarget[] {
    return this._targets
  }

  public set Targets(val: ActiveEventTarget[]) {
    this._targets = val
  }

  public SetTarget(target: CombatantData, index: number) {
    this._targets[index] = new ActiveEventTarget(this, target, this.Effect)
  }

  public get LocalTargetIsSelf(): boolean {
    return (
      this._targets[0]?.Combatant?.actor.CombatController.RootActor.ID ===
      this.Initiator.actor.CombatController.RootActor.ID
    )
  }

  public set LocalTargetIsSelf(val: boolean) {
    this._targets[0] = new ActiveEventTarget(
      this,
      val ? this.Initiator : (null as unknown as CombatantData),
      this.Effect
    )
  }

  public AddTarget() {
    if (this.IsPcLocal)
      this._targets.push(new ActiveEventTarget(this, null as unknown as CombatantData, this.Effect))
    else this._targets.push(null as unknown as ActiveEventTarget)
  }

  public RemoveTarget(index: number) {
    if (this._targets.length === 1) {
      this._targets[index] = null as unknown as ActiveEventTarget
    } else {
      this._targets.splice(index, 1)
    }
  }

  public get AvailableTargets(): CombatantData[] {
    const availableTargets = this.EncounterInstance.getTargetsSorted(
      this.TargetType,
      this.Initiator.side,
      this.Initiator.id
    )

    if (this.IsSelfOnly) return [this.Initiator]

    const targetable = availableTargets.filter(isTargetable)

    if (this.TargetType === 'self' && !targetable.some(t => t.id === this.Initiator.id)) {
      return [this.Initiator, ...targetable]
    }
    return targetable
  }

  public get AttackStat() {
    switch (this.Attack) {
      case 'melee':
        return 'Evasion'
      case 'ranged':
        return 'Evasion'
      case 'tech':
        return 'E-Defense'
      default:
        return ''
    }
  }

  public get AoE(): boolean {
    return this._aoe
  }

  public set AoE(val: boolean) {
    if (!val && this._targets.length > 1) {
      this._targets = [this._targets[0]]
    }
    this._aoe = val
  }

  public get AoeIcon(): string {
    const aoe = this.AoE
    if (!aoe) {
      return 'cc:range'
    }
    const aoeType = this.Effect.Range[0]?.Type || 'generic'
    return Damage.getAoeIcon(aoeType)
  }

  public get TargetType(): 'ally' | 'enemy' | 'self' {
    let out = 'enemy' as 'ally' | 'enemy' | 'self' | 'any'
    if (this.Effect.AddStatus && this.Effect.AddStatus.length) {
      out = this.Effect.AddStatus[0].Target
    }
    if (this.Effect.AddOther && this.Effect.AddOther.length) {
      out = this.Effect.AddOther[0].Target
    }
    if (this.Effect.AddResist && this.Effect.AddResist.length) {
      out = this.Effect.AddResist[0].Target
    }
    if (this.Effect.AddSpecial && this.Effect.AddSpecial.length) {
      out = this.Effect.AddSpecial[0].Target
    }
    if (out === 'any') out = 'enemy'
    return out
  }

  public get Ready(): boolean {
    if (this.IsPassive) return true
    let ready
    if (!this._targets || !this._targets.length || !this._targets[0]) return false
    ready = this._targets.every(t => !!t)
    if (this.Save || this.Attack)
      ready =
        this._targets.every(t => (t.AttackRolledValue || t.SaveRolledValue) !== undefined) && ready
    ready = this.DamageEvents.every(d => d.DamageRolledValue !== undefined) && ready

    return ready
  }

  public get Summary(): string {
    return new ActionSummary(ActionSummary.fromActiveEffectEvent(this)).Summarize(
      this.Initiator.actor.ID
    )
  }

  public get ShortSummary(): string {
    return new ActionSummary(ActionSummary.fromActiveEffectEvent(this)).Summarize(
      this.Initiator.actor.ID
    )
  }

  public Apply(target: ActiveEventTarget) {
    withLogGroup(() => this._apply(target))
  }

  private _apply(target: ActiveEventTarget) {
    this.RecordAction([target])
    this.DamageEvents.forEach(de => {
      target.ApplyDamage(de)
    })
    this.StatusEvents.forEach(se => {
      target.ApplyStatus(se)
    })
    this.OtherEvents.forEach(oe => {
      target.ApplyOther(oe)
    })
    this.SpecialEvents.forEach(spe => {
      target.ApplySpecial(spe)
    })
    this.ResistEvents.forEach(re => {
      target.ApplyResist(re)
    })
    this.RemoveSpecialStatus?.forEach(status => {
      target.RemoveSpecialStatus(status)
    })
    this.ConsumeLockOn(target)
  }

  public RecordAction(targets: ActiveEventTarget[]) {
    const cc = this.Initiator.actor.CombatController
    const raw = (this.Effect as any).Origin
    const origin = raw?.CombatController ? undefined : raw
    const action = {
      id: origin?.ID ?? this.Effect.ID,
      name: origin?.Name ?? this.Effect.Name,
    }
    const activation = String(origin?.Activation ?? '')
    cc.Record('action', {
      action,
      activation,
      free: ['free', 'none'].includes(activation.toLowerCase()),
      heat: Number(origin?.HeatCost) || undefined,
    })
    if (!this.Attack) return
    const weapon = this.Weapon ? itemRef(this.Weapon) : undefined
    targets.forEach(t => {
      if (!t) return
      if (
        t.AttackRolledValue === undefined &&
        t.HitResultOverride === undefined &&
        !t.MissedFromInvisibility
      )
        return
      cc.Record('attack', {
        action,
        weapon,
        attackType: this.Attack as string,
        targetId: t.Combatant?.actor?.CombatController?.RootActor?.ID,
        rolled: t.AttackRolledValue,
        defense: t.TargetDefense ?? '',
        defenseValue: t.TargetDefenseValue ?? 0,
        result: (t.HitResult || 'miss') as 'hit' | 'miss' | 'crit',
        overridden: !!t.HitResultOverride,
        missedFromInvisibility: t.MissedFromInvisibility,
      })
    })
  }

  public ApplyAll() {
    withLogGroup(() => this._applyAll())
  }

  private _applyAll() {
    this.RecordAction(this.Targets)
    this.Targets.forEach(t => {
      if (!t) return
      if (!t.Combatant) {
        if (this.IsPcLocal) this.DamageEvents.forEach(de => t.ApplyDamage(de))
        return
      }
      this.DamageEvents.forEach(de => {
        t.ApplyDamage(de)
      })
      this.StatusEvents.forEach(se => {
        t.ApplyStatus(se)
      })
      this.OtherEvents.forEach(oe => {
        t.ApplyOther(oe)
      })
      this.SpecialEvents.forEach(spe => {
        t.ApplySpecial(spe)
      })
      this.ResistEvents.forEach(re => {
        t.ApplyResist(re)
      })
      this.RemoveSpecialStatus?.forEach(status => {
        t.RemoveSpecialStatus(status)
      })
      this.ConsumeLockOn(t)
    })
  }

  public ConsumeLockOn(target: ActiveEventTarget): void {
    if (!this.Attack || !target.ConsumingLockOn) return
    if (target.AttackRolledValue === undefined && !target.MissedFromInvisibility) return
    target.ConsumingLockOn = false
    this.Initiator.actor.CombatController.ConsumeLockOnAgainst?.(
      target.Combatant?.actor?.CombatController
    )
  }
}

export { ActiveEffectEvent }
