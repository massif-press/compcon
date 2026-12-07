import { describe, it, expect } from 'vitest'
import { ActiveEventTarget } from './eventTarget'

const target = (over: any = {}) => {
  const t = Object.create(ActiveEventTarget.prototype) as any
  Object.assign(t, {
    AttackType: 'ranged',
    TargetDefenseValue: 12,
    MissedFromInvisibility: false,
    HitResultOverride: undefined,
    ...over,
  })
  return t
}

describe('the hit result override', () => {
  it('reads the roll against the real defense when nothing is overridden', () => {
    expect(target({ AttackRolledValue: 12 }).HitResult).toBe('hit')
    expect(target({ AttackRolledValue: 11 }).HitResult).toBe('miss')
    expect(target({ AttackRolledValue: 20 }).HitResult).toBe('crit')
  })

  it('forces a hit without touching the defense value it is compared against', () => {
    const t = target({ AttackRolledValue: 7 })
    t.OverrideHitResult('hit')

    expect(t.HitResult).toBe('hit')
    expect(t.TargetDefenseValue).toBe(12)
  })

  it('keeps a natural twenty a crit on a forced hit', () => {
    const t = target({ AttackRolledValue: 20 })
    t.OverrideHitResult('hit')
    expect(t.HitResult).toBe('crit')
  })

  it('forces a miss even on a natural twenty', () => {
    const t = target({ AttackRolledValue: 20 })
    t.OverrideHitResult('miss')

    expect(t.HitResult).toBe('miss')
    expect(t.TargetDefenseValue).toBe(12)
  })

  it('goes back to the roll when the override is cleared', () => {
    const t = target({ AttackRolledValue: 7 })
    t.OverrideHitResult('hit')
    t.OverrideHitResult(undefined)

    expect(t.HitResult).toBe('miss')
  })

  it('lets invisibility win over a forced hit', () => {
    const t = target({ AttackRolledValue: 20, MissedFromInvisibility: true })
    t.OverrideHitResult('hit')
    expect(t.HitResult).toBe('miss')
  })
})

describe('effects behind a passed save', () => {
  const saving = (rolled: number, over: any = {}) => {
    const calls: string[] = []
    const cc: any = {
      RootActor: { ID: 'test-target' },
      SetResistance: () => calls.push('resist'),
      SetCustomStatus: () => calls.push('special'),
      StatController: { getCurrent: () => 0, setCurrentStat: () => calls.push('other') },
    }
    cc.ActiveActor = { CombatController: cc }
    const t = target({
      Event: { Save: 'hull', Initiator: { actor: { CombatController: {} } } },
      _combatant: { actor: { CombatController: cc } },
      SaveTarget: 10,
      _saveRolledValue: rolled,
    })
    Object.assign(t.Event, over.Attack ? { Attack: over.Attack } : {})
    if (over.AttackRolledValue !== undefined) t._attackRolledValue = over.AttackRolledValue
    if (over.TargetDefenseValue !== undefined) t.TargetDefenseValue = over.TargetDefenseValue
    t.ApplyOther({ Type: 'overshield', Value: 2 })
    t.ApplySpecial({ Attribute: 'Test', Detail: 'x', Duration: 'end_of_turn' })
    t.ApplyResist({ ResistType: 'kinetic', Resist: true })
    return calls
  }

  it('skips other, special, and resist effects when the target passes', () => {
    expect(saving(12)).toEqual([])
  })

  it('applies them when the target fails', () => {
    expect(saving(8)).toEqual(['other', 'special', 'resist'])
  })

  it('skips them on a missed attack', () => {
    expect(saving(8, { Attack: 'tech', AttackRolledValue: 5, TargetDefenseValue: 12 })).toEqual([])
  })
})

describe('applying a status', () => {
  const withActor = (over: any = {}, attack: string | null = 'tech') => {
    const added: string[] = []
    const cc = { RootActor: { ID: 'test-target' }, AddStatus: (id: string) => added.push(id) }
    const t = target({
      Event: {
        Attack: attack,
        Initiator: { actor: { CombatController: { RootActor: { ID: 'test-attacker' } } } },
      },
      _combatant: { actor: { CombatController: cc } },
      ...over,
    })
    return { t, added }
  }
  const status = (skip = false) => ({ Status: { ID: 'impaired' }, Skip: skip }) as any

  it('applies on a hit', () => {
    const { t, added } = withActor({ AttackRolledValue: 15 })
    t.ApplyStatus(status())
    expect(added).toEqual(['impaired'])
  })

  it('skips a status set to none', () => {
    const { t, added } = withActor({ AttackRolledValue: 15 })
    t.ApplyStatus(status(true))
    expect(added).toEqual([])
  })

  it('skips on a missed attack', () => {
    const { t, added } = withActor({ AttackRolledValue: 5 })
    t.ApplyStatus(status())
    expect(added).toEqual([])
  })

  it('still applies when nothing was rolled or the effect is not an attack', () => {
    const unrolled = withActor({})
    unrolled.t.ApplyStatus(status())
    expect(unrolled.added).toEqual(['impaired'])

    const noAttack = withActor({ AttackRolledValue: 5 }, null)
    noAttack.t.ApplyStatus(status())
    expect(noAttack.added).toEqual(['impaired'])
  })

  it('skips when the target passes the save and applies when it fails', () => {
    const saved = withActor({ SaveTarget: 10 }, null)
    saved.t.Event.Save = 'hull'
    saved.t._saveRolledValue = 12
    saved.t.ApplyStatus(status())
    expect(saved.added).toEqual([])

    const failed = withActor({ SaveTarget: 10 }, null)
    failed.t.Event.Save = 'hull'
    failed.t._saveRolledValue = 8
    failed.t.ApplyStatus(status())
    expect(failed.added).toEqual(['impaired'])
  })
})
