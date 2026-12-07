import { EffectSave } from './EffectSave'

interface IEffectResistData {
  resist?: string
  vulnerable?: string
  vulnerability?: string
  immunity?: string
  val?: string
  save?: string | { stat: string; aoe?: boolean }
  aoe?: boolean
  duration?: string
  target?: 'self' | 'ally' | 'enemy' | 'any'
  attack?: 'melee' | 'ranged' | 'tech'
}

const RESIST_VAL: Record<string, 'Vulnerability' | 'Immunity'> = {
  immunity: 'Immunity',
  vulnerability: 'Vulnerability',
}

class EffectResist {
  public readonly ResistType: 'Resistance' | 'Vulnerability' | 'Immunity' = 'Resistance'
  public readonly Resist: string
  public readonly AoE: boolean
  public readonly Duration: string
  public readonly Target: 'self' | 'ally' | 'enemy' | 'any'
  public readonly Save?: EffectSave
  public readonly Attack?: 'melee' | 'ranged' | 'tech'

  public constructor(data: IEffectResistData) {
    if (data.vulnerable || data.vulnerability) {
      this.ResistType = 'Vulnerability'
      this.Resist = (data.vulnerable || data.vulnerability) as string
    } else if (data.immunity) {
      this.ResistType = 'Immunity'
      this.Resist = data.immunity
    } else {
      this.ResistType = RESIST_VAL[data.val ?? ''] ?? 'Resistance'
      this.Resist = data.resist || (data as any).resistance || 'all'
    }
    this.AoE = data.aoe || false
    this.Duration = data.duration || 'End of Encounter'
    this.Target = data.target || 'any'
    if (data.save) this.Save = new EffectSave(data.save)
    if (data.attack) this.Attack = data.attack
  }
}

export { EffectResist }
export type { IEffectResistData }
