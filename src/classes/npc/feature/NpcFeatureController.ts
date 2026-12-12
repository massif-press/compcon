import { CompendiumStore } from '@/features/compendium/store'
import { Unit } from '../unit/Unit'
import { INpcFeatureData, NpcFeature, NpcFeatureType } from './NpcFeature'
import { IFeatureContainer } from '@/classes/components/feature/IFeatureContainer'
import { NpcClass } from '../class/NpcClass'
import { NpcTemplate } from '../template/NpcTemplate'
import { NpcFeatureFactory } from './NpcFeatureFactory'
import type { IControllerStatic } from '@/classes/ISerializable'
import Tag from '../../Tag'
import { assertController } from '../../utility/assertController'
const PER_NPC_FEATURE_KEYS = ['isUsed', 'flavorName', 'flavorDescription'] as const

function sourceFeatureData(data: INpcFeatureData): INpcFeatureData {
  const out = { ...(data as any) }
  PER_NPC_FEATURE_KEYS.forEach(k => delete out[k])
  return out as INpcFeatureData
}

interface INpcFeatureSaveData {
  is_instance?: boolean
  instance?: boolean
  features: { id: string; instanceId?: string; data: INpcFeatureData }[]
}

class NpcFeatureController implements IFeatureContainer {
  public readonly Parent: Unit
  private _selectedFeatures: NpcFeature[] = []
  private _unloadedFeatures: { index: number; raw: INpcFeatureSaveData['features'][number] }[] = []

  public constructor(parent: Unit) {
    this.Parent = parent
  }

  private get isInstance(): boolean {
    return this.Parent.IsInstance
  }

  get FeatureSource(): any[] {
    return this.Features
  }

  public get BaseClassFeatures(): NpcFeature[] {
    if (!this.Parent.NpcClassController.Class || this.isInstance) return []
    return (this.Parent.NpcClassController.Class as NpcClass).BaseFeatures.filter(
      x => !x.Deprecated
    )
  }

  public get BaseTemplateFeatures(): NpcFeature[] {
    if (!this.Parent.NpcTemplateController.Templates || this.isInstance) return []
    return this.Parent.NpcTemplateController.Templates.flatMap(x => x.BaseFeatures).filter(
      x => !x.Deprecated
    )
  }

  public get BaseFeatures(): NpcFeature[] {
    return this.BaseClassFeatures.concat(this.BaseTemplateFeatures)
  }

  public get Features(): NpcFeature[] {
    return this._selectedFeatures
  }

  public get BarrageWeapons(): NpcFeature[] {
    return this.Features.filter(x => x.FeatureType === NpcFeatureType.Weapon)
  }

  public get SkirmishWeapons(): NpcFeature[] {
    return this.BarrageWeapons.filter(x => !(x as any).IsSuperheavy)
  }

  public set Features(features: NpcFeature[]) {
    this._selectedFeatures = features
    this.Parent.SaveController.save()
  }

  public get AvailableFeatures(): NpcFeature[] {
    let classFeatures = [] as NpcFeature[]

    if (this.Parent.NpcClassController.HasClass) {
      classFeatures = (this.Parent.NpcClassController.Class as NpcClass)!.OptionalFeatures
      classFeatures = classFeatures.concat(
        (this.Parent.NpcClassController.Class as NpcClass)!.BaseFeatures.filter(
          x => !this.Features.some(y => y.ID === x.ID)
        )
      ) // Include base features that have been removed
    }

    const templateFeatures = this.Parent.NpcTemplateController.Templates.flatMap(
      x => x.OptionalFeatures
    )

    return classFeatures
      .concat(templateFeatures)
      .filter(x => !this.Features.some(y => y.ID === x.ID))
  }

  public AddFeature(feat: NpcFeature): void {
    this._selectedFeatures.push(
      NpcFeatureFactory.Build(sourceFeatureData(feat.ItemData as INpcFeatureData))
    )
    this.Parent.SaveController.save()
  }

  public GetModifiers(feat: NpcFeature): NpcFeature[] {
    return this.Features.filter(x => x.Mod === feat.ID)
  }

  public get Passives(): NpcFeature[] {
    return this.Features.filter(x => x.Passive)
  }

  public get AllTags(): Tag[] {
    return this.Features.flatMap(x => x.Tags)
  }

  public RemoveFeature(feat: NpcFeature): void {
    const idx = this._selectedFeatures.findIndex(x => x.ID === feat.ID)
    if (idx > -1) {
      this._selectedFeatures.splice(idx, 1)
      this.Parent.CloudController.stampTombstone(`features.${feat.ID}`)
      this.Parent.SaveController.save()
    }
  }

  public ReorderFeature(from: number, to: number): void {
    const item = this._selectedFeatures.splice(from, 1)[0]
    this._selectedFeatures.splice(to, 0, item)
    this.Parent.SaveController.save()
  }

  public ClearFeatures(): void {
    this._selectedFeatures = []
    this._unloadedFeatures = []
  }

  public ResetFeatures() {
    this._selectedFeatures = []
    this._unloadedFeatures = []

    if (this.Parent.NpcClassController.HasClass)
      (this.Parent.NpcClassController.Class as NpcClass).BaseFeatures.forEach(f => {
        this._selectedFeatures.push(
          NpcFeatureFactory.Build(sourceFeatureData(f.ItemData as INpcFeatureData))
        )
      })

    this.Parent.NpcTemplateController.Templates.forEach(t => {
      ;(t as NpcTemplate).BaseFeatures.forEach(f => {
        this._selectedFeatures.push(
          NpcFeatureFactory.Build(sourceFeatureData(f.ItemData as INpcFeatureData))
        )
      })
    })
    this.Parent.SaveController.save()
  }

  public static Serialize(parent: Unit, target: any) {
    const features = [] as { id: string; instanceId?: string; data: INpcFeatureData }[]
    parent.NpcFeatureController.Features.forEach(x => {
      const combatModifiedData = {
        ...(x.ItemData as any),
        isUsed: x.Used,
        flavorName: x.FlavorName || undefined,
        flavorDescription: x.FlavorDescription || undefined,
      }

      features.push({
        id: x.ID,
        instanceId: x.InstanceID,
        data: combatModifiedData as INpcFeatureData,
      })
    })
    parent.NpcFeatureController._unloadedFeatures.forEach(x => features.splice(x.index, 0, x.raw))
    target.features = features
  }

  public static Deserialize(parent: Unit, data: INpcFeatureSaveData) {
    assertController(parent.NpcFeatureController, 'NpcFeatureController')

    parent.NpcFeatureController._selectedFeatures = []
    parent.NpcFeatureController._unloadedFeatures = []
    let error: unknown
    data.features?.forEach((x, index) => {
      try {
        const id = typeof x === 'string' ? x : x.id
        if (CompendiumStore().has('NpcFeatures', id)) {
          const ref = CompendiumStore().referenceByID('NpcFeatures', id) as NpcFeature
          const clone = NpcFeatureFactory.Build<NpcFeature>(
            sourceFeatureData(ref.ItemData as INpcFeatureData)
          )
          if (x.instanceId) clone.InstanceID = x.instanceId
          clone.Used = x.data?.isUsed || false
          if ((x.data as any)?.flavorName) clone.Name = (x.data as any).flavorName
          if ((x.data as any)?.flavorDescription)
            clone.FlavorDescription = (x.data as any).flavorDescription
          parent.NpcFeatureController._selectedFeatures.push(clone)
        } else if (!!x.data && Object.keys(x.data).length) {
          const built = NpcFeatureFactory.Build<NpcFeature>(x.data)
          if (x.instanceId) built.InstanceID = x.instanceId
          built.Used = (x.data as any)?.isUsed || false
          if ((x.data as any)?.flavorName) built.Name = (x.data as any).flavorName
          if ((x.data as any)?.flavorDescription)
            built.FlavorDescription = (x.data as any).flavorDescription
          parent.NpcFeatureController._selectedFeatures.push(built)
        }
      } catch (e) {
        error ??= e
        parent.NpcFeatureController._unloadedFeatures.push({ index, raw: x })
      }
    })
    if (error) throw error
  }
}

NpcFeatureController satisfies IControllerStatic<Unit, INpcFeatureSaveData>
export { NpcFeatureController }
export type { INpcFeatureSaveData }
