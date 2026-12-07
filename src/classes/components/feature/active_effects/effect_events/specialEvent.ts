import { EffectSpecial } from '../effect_subtype/EffectSpecial'
import { EffectDuration, EffectDurationText } from '../effect_subtype/EffectDuration'
import { i18n } from '@/i18n'

class SpecialEvent {
  public Attribute: string
  public Detail: string
  public Duration?: string

  constructor(es: EffectSpecial) {
    this.Attribute = es.Attribute
    this.Detail = es.Detail
    if (es.Duration) this.Duration = es.Duration
  }

  public ToJSON() {
    return {
      StatusName: this.Attribute,
      Duration:
        this.Duration && i18n.global.te(`enums.effectDuration.${this.Duration}`, 'en')
          ? EffectDurationText(this.Duration as EffectDuration)
          : this.Duration,
    }
  }
}

export { SpecialEvent }
