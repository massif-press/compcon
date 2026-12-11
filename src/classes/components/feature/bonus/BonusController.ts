import { toRaw } from 'vue'
import { Bonus } from './Bonus'
import { IFeatureController } from '../IFeatureController'
import { StatController } from '../../combat/stats/StatController'
import { StatKey, Stats } from '../../combat/stats/Stats'
import coreEntries from './bonus_dictionary'

const CHILD_PREFIXES = ['drone_', 'deployable_']
const CORE_IDS = new Set(coreEntries.map(x => x.id))
const UNSUMMED_IDS = ['overcharge', 'sizes']

class BonusController {
  private readonly _parent: IFeatureController
  private _flags: Record<string, boolean> = {}

  public constructor(parent: IFeatureController) {
    this._parent = parent
  }

  public get Bonuses(): Bonus[] {
    return this._parent.FeatureController.Bonuses
  }

  public getFor(statId: string): Bonus[] {
    const key = Stats.cleanKey(statId)
    return this.Bonuses.filter(b => Stats.cleanKey(b.ID) === key)
  }

  public evaluate(bonus: Bonus): number {
    return Bonus.Evaluate(bonus, this._parent)
  }

  public sum(statId: string, base: number = 0): number {
    return Bonus.Resolve(base, this.getFor(statId), b => this.evaluate(b))
  }

  public sizes(base: number | number[] = []): number[] {
    const all = this.getFor(StatKey.SIZES)
    const set = all.filter(b => b.Overwrite || b.Replace)
    const vals = (set.length ? set : all).flatMap(b => [b.Value].flat().map(Number))
    return [...new Set((set.length ? [] : [base].flat()).concat(vals))].sort((a, b) => a - b)
  }

  public contributors(statId: string): { name: string; val: number }[] {
    return Bonus.Contributors(statId, this._parent)
  }

  public applyToStats(
    statController: StatController,
    encounter?: { Combatants: { type: string }[] }
  ): void {
    const bonuses = this.Bonuses
    const pilot = !!(this._parent as any).PilotStatController

    const isStat = (b: Bonus) => {
      if (!CORE_IDS.has(b.ID)) return true
      const key = Stats.cleanKey(b.ID)
      return !pilot && (key in Stats.DefaultStats || statController.getMax(key) !== undefined)
    }

    const statIds = [
      ...new Set(
        bonuses
          .filter(
            b =>
              !b.PerPc &&
              !b.IsFlag &&
              !CHILD_PREFIXES.some(p => b.ID.startsWith(p)) &&
              !UNSUMMED_IDS.includes(b.ID) &&
              isStat(b)
          )
          .map(b => Stats.cleanKey(b.ID))
      ),
    ]

    for (const statId of statIds) {
      const base = statController.getMax(statId) ?? 0
      statController.setMax(statId, this.sum(statId, base))
    }

    if (bonuses.some(b => b.ID === StatKey.SIZES && isStat(b)))
      statController.setMax(StatKey.SIZES, this.sizes(statController.getMax(StatKey.SIZES)))

    if (encounter) {
      const pcCount = encounter.Combatants.filter(c => c.type === 'pilot').length
      bonuses
        .filter(b => b.PerPc)
        .forEach(bonus => {
          if (pcCount >= Number(bonus.Value)) {
            const statId = bonus.ID.replace('_pct', '')
            statController.setMax(statId, (statController.getMax(statId) ?? 0) + 1)
          }
        })
    }

    this._buildFlags()
  }

  public applyChildBonuses(childStats: StatController, prefix: string): void {
    const prefixed = this.Bonuses.filter(
      b => b.ID.startsWith(prefix) && !b.IsFlag && !b.ID.endsWith('_resist')
    )
    if (!prefixed.length) return

    const statIds = [...new Set(prefixed.map(b => b.ID.slice(prefix.length)))]

    for (const statId of statIds) {
      const forStat = prefixed.filter(b => b.ID === prefix + statId)
      const base = childStats.getMax(statId) ?? 0
      childStats.setMax(
        statId,
        Bonus.Resolve(base, forStat, b => this.evaluate(b))
      )
    }
  }

  public static readonly ITEM_BONUS_IDS = new Set([
    'range',
    'damage',
    'limited_bonus',
    'knockback',
    'threat',
    'add_weapon_type',
    'attack',
    'melee',
    'accuracy',
    'min_range',
    'min_damage',
    'no_mods',
    'deployable_hp',
    'deployable_size',
    'deployable_charges',
    'deployable_armor',
    'deployable_evasion',
    'deployable_edef',
    'deployable_heatcap',
    'deployable_repcap',
    'deployable_sensor_range',
    'deployable_tech_attack',
    'deployable_save',
    'deployable_speed',
    'deployable_resist',
    'drone_hp',
    'drone_size',
    'drone_charges',
    'drone_armor',
    'drone_evasion',
    'drone_edef',
    'drone_heatcap',
    'drone_repcap',
    'drone_sensor_range',
    'drone_tech_attack',
    'drone_save',
    'drone_speed',
    'drone_resist',
  ])

  public static filterForItem(actor: any, item: any): any[] {
    if (!actor?.FeatureController) return []

    const itemBonuses = new Set(item.Bonuses)
    const hasWeaponTypes = Array.isArray(item.WeaponTypes) && item.WeaponTypes.length > 0

    const deployables: any[] = item.Deployables ?? []
    const hasDrones = deployables.some((d: any) => d.Type?.toLowerCase() === 'drone')
    const hasDeployables = deployables.some((d: any) => d.Type?.toLowerCase() !== 'drone')
    const inIntegratedWeaponMount =
      !!actor.MechLoadoutController?.ActiveLoadout?.IntegratedWeaponMount?.Weapons?.some(
        (w: any) => toRaw(w) === toRaw(item)
      )

    return actor.FeatureController.Bonuses.filter((b: any) => {
      if (itemBonuses.has(b)) return false
      if (!BonusController.ITEM_BONUS_IDS.has(b.ID)) return false
      if (b.ID.startsWith('drone_') && !hasDrones) return false
      if (b.ID.startsWith('deployable_') && !hasDeployables) return false
      if (b.ID === 'no_mods') return inIntegratedWeaponMount
      if (b.WeaponTypes.length || b.WeaponSizes.length || b.DamageTypes.length) {
        if (!hasWeaponTypes || !item.Size) return false
        if (
          b.WeaponTypes.length &&
          !b.WeaponTypes.some((wt: string) => item.WeaponTypes.includes(wt))
        )
          return false
        if (b.WeaponSizes.length && !b.WeaponSizes.some((ws: string) => item.Size === ws))
          return false
        if (
          b.DamageTypes.length &&
          !b.DamageTypes.some((dt: string) => item.DamageType?.some((x: string) => x === dt))
        )
          return false
      }
      return true
    })
  }

  public get Flags(): Record<string, boolean> {
    return { ...this._flags }
  }

  public hasFlag(id: string): boolean {
    return this._flags[id] === true
  }

  private _buildFlags(): void {
    this._flags = {}
    this.Bonuses.filter(b => b.IsFlag).forEach(b => {
      this._flags[b.ID] = true
    })
  }
}

export { BonusController }
