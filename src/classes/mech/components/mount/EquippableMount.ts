import * as _ from 'lodash-es'
import { MountType, FittingSize } from '../../../enums'
import { MechLoadout } from '../loadout/MechLoadout'
import Mount, { IMountData } from './Mount'
import WeaponSlot from './WeaponSlot'
import { CoreBonus, ICoreBonusData } from '../../../pilot/components/corebonus/CoreBonus'
import { CompendiumStore } from '@/features/compendium/store'

class EquippableMount extends Mount {
  private _bonuses: CoreBonus[]
  private _lock_target?: Mount | null

  public constructor(mtype: MountType, parent: MechLoadout) {
    super(mtype, parent)
    this._bonuses = []
  }

  public Lock(target?: Mount): void {
    this.lock = true
    this._lock_target = target
    this.Clear()
  }

  public Unlock(): void {
    this.lock = false
    this._lock_target = null
    this.save()
  }

  public get LockTarget(): Mount | null {
    return this._lock_target || null
  }

  public Clear(): void {
    this.Slots.forEach(s => {
      s.UnequipWeapon()
    })
    this.save()
  }

  public AddCoreBonus(cb: CoreBonus): void {
    if (this._bonuses.some(x => x.ID === cb.ID)) return
    this._bonuses.push(cb)
    if (cb.ID === 'cb_mount_retrofitting') {
      this._name_override = 'Retrofitted Mount'
      this.extra = []
      this.slots = [
        new WeaponSlot(FittingSize.Main, this),
        new WeaponSlot(FittingSize.Auxiliary, this),
      ]
    }
    this.save()
  }

  public RemoveCoreBonus(cb: CoreBonus): void {
    const index = this._bonuses.findIndex(x => _.isEqual(x, cb))
    if (index > -1) {
      this._bonuses.splice(index, 1)
      if (cb.ID === 'cb_mount_retrofitting') {
        this._name_override = ''
        this.generateSlots(this.Type)
      }
    }
    this.save()
  }

  public ClearBonuses(): void {
    this._bonuses = []
    this.generateSlots(this.Type)
    this.save()
  }

  public get Bonuses(): CoreBonus[] {
    return this._bonuses
  }

  public static Serialize(m: EquippableMount): IMountData {
    return {
      mount_type: m.Type,
      lock: m.IsLocked,
      slots: m.slots.map(x => WeaponSlot.Serialize(x)),
      extra: m.extra.map(x => WeaponSlot.Serialize(x)),
      bonus_effects: m.Bonuses.map(x => x.ItemData as ICoreBonusData),
    }
  }

  public static Deserialize(mountData: IMountData, parent: MechLoadout): EquippableMount {
    const m = new EquippableMount(mountData.mount_type as MountType, parent)
    m.slots = mountData.slots.map(x => WeaponSlot.Deserialize(x, m))
    m.extra = mountData.extra.map(x => WeaponSlot.Deserialize(x, m))
    m._bonuses = (mountData.bonus_effects || []).map(x => {
      const id = typeof x === 'string' ? x : x.id
      if (id && CompendiumStore().has('CoreBonuses', id))
        return CompendiumStore().referenceByID('CoreBonuses', id) as CoreBonus
      return new CoreBonus(x as ICoreBonusData)
    })
    m.lock = mountData.lock
    // retrofit state isn't serialized directly; rebuild it so a Flex mount doesn't regain its extra Aux slot
    if (m._bonuses.some(x => x.ID === 'cb_mount_retrofitting')) {
      m._name_override = 'Retrofitted Mount'
      m.extra = []
    }
    return m
  }
}

export default EquippableMount
