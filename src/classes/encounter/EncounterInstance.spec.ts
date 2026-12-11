import { describe, it, expect, beforeEach, vi } from 'vitest'
import { isReactive } from 'vue'
import { Encounter } from './Encounter'
import { EncounterInstance, applyPlayMode } from './EncounterInstance'
import { Placeholder } from './Placeholder'
import { makePilot, makeMech, makeNpc, makeEidolon } from '@/__tests__/factories'
import { Doodad } from '@/classes/npc/doodad/Doodad'
import { DamageType } from '@/classes/enums'
import { reduceEvents } from '@/classes/components/combat/log/telemetry'
import type { Pilot } from '@/classes/pilot/Pilot'

const makeEncounter = (name = 'Test Encounter') => {
  const e = new Encounter()
  e.Name = name
  return e
}

const withPilot = (name: string) => {
  const p = makePilot({ name, callsign: name.toUpperCase() })
  makeMech(p)
  return p
}

const placeholder = (side: 'ally' | 'enemy', name: string) =>
  new Placeholder({ id: `ph-${name}`, name, side, type: 'npc' })

let pilot: Pilot

beforeEach(() => {
  pilot = withPilot('test')
})

describe('EncounterInstance notes', () => {
  it('keeps clock and note edits made during the encounter', async () => {
    const encounter = makeEncounter()
    encounter.NarrativeController.AddClock({ title: 'Test Clock', segments: 4 })
    const instance = new EncounterInstance(undefined, encounter, [pilot])

    expect(isReactive(instance.Encounter.NarrativeController.Clocks[0])).toBe(true)

    instance.Encounter.NarrativeController.Clocks[0].Increment()
    instance.Encounter.NarrativeController.AddClock({ title: 'Test Clock 2' })
    instance.Encounter.Note = 'Test Note'
    await instance.SaveEncounterNotes()

    const reloaded = EncounterInstance.Deserialize(
      JSON.parse(JSON.stringify(EncounterInstance.Serialize(instance)))
    )
    const clocks = reloaded.Encounter.NarrativeController.Clocks
    expect(clocks.map(c => c.Title)).toEqual(['Test Clock', 'Test Clock 2'])
    expect(clocks[0].Progress).toBe(1)
    expect(reloaded.Encounter.Note).toBe('Test Note')
  })

  it('never writes its encounter copy over the library encounter', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    const write = vi.spyOn(instance.Encounter.SaveController as any, 'write')

    instance.Encounter.NarrativeController.AddClock()
    instance.Encounter.Note = 'Test Note'

    expect(write).not.toHaveBeenCalled()
  })
})

describe('EncounterInstance construction', () => {
  it('requires an encounter when there is no saved data', () => {
    expect(() => new EncounterInstance()).toThrow('requires encounter data')
  })

  it('starts on round 1', () => {
    const instance = new EncounterInstance(undefined, makeEncounter('Test Encounter'), [pilot])
    expect(instance.Round).toBe(1)
  })

  it('only picks up the encounter name once it has been saved and reloaded', () => {
    const instance = new EncounterInstance(undefined, makeEncounter('Test Encounter'), [pilot])
    expect(instance.Name).toBe('New Encounter')

    const reloaded = EncounterInstance.Deserialize(
      JSON.parse(JSON.stringify(EncounterInstance.Serialize(instance)))
    )
    expect(reloaded.Name).toBe('Test Encounter')
  })

  it('adds each pilot as an ally combatant', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    const [combatant] = instance.Combatants

    expect(instance.Combatants).toHaveLength(1)
    expect(combatant.type).toBe('pilot')
    expect(combatant.side).toBe('ally')
    expect(combatant.id).toBe(pilot.ID)
  })

  it('copies the pilot rather than instancing the roster object', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    const actor = instance.Combatants[0].actor

    expect(actor).not.toBe(pilot)
    expect(actor.IsEncounterInstance).toBe(true)
    expect(pilot.IsEncounterInstance).toBe(false)
  })

  it('carries only the active mech into the instance', () => {
    makeMech(pilot)
    makeMech(pilot)
    expect(pilot.Mechs).toHaveLength(3)

    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    expect(instance.Combatants[0].actor.Mechs).toHaveLength(1)
  })

  it('adds placeholders on their own side', () => {
    const instance = new EncounterInstance(
      undefined,
      makeEncounter(),
      [pilot],
      [placeholder('enemy', 'Test Placeholder 1')]
    )

    const ph = instance.Combatants.find(c => c.type === 'placeholder')
    expect(ph?.side).toBe('enemy')
  })

  it('indexes combatants in order', () => {
    const instance = new EncounterInstance(
      undefined,
      makeEncounter(),
      [pilot, withPilot('Bravo')],
      [placeholder('ally', 'Test Placeholder 3')]
    )

    expect(instance.Combatants.map(c => c.index)).toEqual([0, 1, 2])
  })

  it('does not carry combatant data over from the source encounter', () => {
    const encounter = makeEncounter()
    const instance = new EncounterInstance(undefined, encounter, [pilot])

    expect(instance.Encounter.Combatants).toHaveLength(0)
  })
})

describe('EncounterInstance.getTargetsSorted', () => {
  const build = () =>
    new EncounterInstance(
      undefined,
      makeEncounter(),
      [pilot, withPilot('Bravo')],
      [placeholder('enemy', 'Test Placeholder 2'), placeholder('ally', 'Test Placeholder 3')]
    )

  it('puts the requested side first', () => {
    const targets = build().getTargetsSorted('enemy', 'ally')
    expect(targets[0].side).toBe('enemy')
  })

  it('flips sides when the origin is an enemy', () => {
    const targets = build().getTargetsSorted('enemy', 'enemy')
    expect(targets[0].side).toBe('ally')
  })

  it('puts self first when asked for self', () => {
    const instance = build()
    const targets = instance.getTargetsSorted('self', 'ally', pilot.ID)
    expect(targets[0].id).toBe(pilot.ID)
  })

  it('falls back to enemy for an unknown target type', () => {
    const targets = build().getTargetsSorted('nonsense' as 'enemy', 'ally')
    expect(targets[0].side).toBe('enemy')
  })

  it('sorts same-side targets by name', () => {
    const allies = build()
      .getTargetsSorted('ally', 'ally')
      .filter(t => t.side === 'ally')
      .map(t => t.actor.Name)

    expect(allies).toEqual([...allies].sort((a, b) => a.localeCompare(b)))
  })

  it('includes deployables under their owner side', () => {
    const instance = build()
    const owner = instance.Combatants[0]
    owner.deployables.push({ ID: 'dep-1', Name: 'Turret' } as never)

    const targets = instance.getTargetsSorted('ally', 'ally')
    expect(targets.some(t => t.id === 'dep-1')).toBe(true)
  })
})

describe('EncounterInstance.EndRound', () => {
  it('advances the round', async () => {
    vi.useFakeTimers()
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    instance.Autosave = false

    const done = instance.EndRound()
    await vi.runAllTimersAsync()
    await done

    expect(instance.Round).toBe(2)
    vi.useRealTimers()
  })
})

describe('EncounterInstance.Serialize/Deserialize', () => {
  it('round-trips an instance', () => {
    const instance = new EncounterInstance(undefined, makeEncounter('Test Encounter'), [pilot])
    instance.Round = 4

    const back = EncounterInstance.Deserialize(
      JSON.parse(JSON.stringify(EncounterInstance.Serialize(instance)))
    )

    expect(back.ID).toBe(instance.ID)
    expect(back.Round).toBe(4)
    expect(back.Combatants).toHaveLength(1)

    const once = EncounterInstance.Serialize(back)
    const twice = EncounterInstance.Serialize(
      EncounterInstance.Deserialize(JSON.parse(JSON.stringify(once)))
    )
    expect(twice).toEqual(once)
  })

  it('keeps actor instance ids stable across saves and reloads', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])

    const first = EncounterInstance.Serialize(instance).combatants[0].actor.instanceId
    const second = EncounterInstance.Serialize(instance).combatants[0].actor.instanceId

    expect(first).toBeTruthy()
    expect(second).toBe(first)

    const reloaded = EncounterInstance.Deserialize(
      JSON.parse(JSON.stringify(EncounterInstance.Serialize(instance)))
    )
    expect(EncounterInstance.Serialize(reloaded).combatants[0].actor.instanceId).toBe(first)
    expect(EncounterInstance.Serialize(reloaded).combatants[0].id).toBe(pilot.ID)
  })

  it('normalizes optional combatant fields on load', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    const loaded = EncounterInstance.Deserialize(
      JSON.parse(JSON.stringify(EncounterInstance.Serialize(instance)))
    )

    const combatant = EncounterInstance.Serialize(loaded).combatants[0]
    expect(combatant.playerCount).toBe(1)
    expect(combatant.reinforcement).toBe(false)
    expect(combatant.reinforcementTurn).toBe(0)
  })

  it('returns an empty object rather than throwing on a null instance', () => {
    expect(EncounterInstance.Serialize(null as never)).toEqual({})
  })

  it('refuses to deserialize nothing', () => {
    expect(() => EncounterInstance.Deserialize(null as never)).toThrow('Cannot deserialize')
  })

  it('clones with a fresh id and identical contents', () => {
    const instance = new EncounterInstance(undefined, makeEncounter('Test Encounter'), [pilot])
    const clone = instance.Clone()

    expect(clone.ID).not.toBe(instance.ID)
    expect(clone.Combatants).toHaveLength(instance.Combatants.length)
  })
})

describe('EncounterInstance play mode', () => {
  const reload = (i: EncounterInstance) =>
    EncounterInstance.Deserialize(JSON.parse(JSON.stringify(EncounterInstance.Serialize(i))))

  it('defaults to full', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    expect(instance.PlayMode).toBe('full')
    expect(instance.Combatants[0].actor.CombatController.Automated).toBe(true)
  })

  it('keeps simple mode across a reload', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    instance.SetPlayMode('simple')
    const reloaded = reload(instance)

    expect(reloaded.PlayMode).toBe('simple')
    const actor = reloaded.Combatants[0].actor
    expect(actor.CombatController.Automated).toBe(false)
    expect(actor.ActiveMech!.CombatController.Automated).toBe(false)
  })

  it('keeps its own layout and wizard policy across a reload', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    expect(reload(instance).Layout).toBeUndefined()

    instance.Layout = { full: { density: 'compact' } as any }
    instance.TurnWizardClose = 'undo'
    const reloaded = reload(instance)

    expect(reloaded.Layout).toEqual({ full: { density: 'compact' } })
    expect(reloaded.Layout).not.toBe(instance.Layout)
    expect(reloaded.TurnWizardClose).toBe('undo')
  })

  it('stamps every eidolon layer', () => {
    const layer = () => ({ CombatController: { ManualPlay: false, PendingChecks: [] } })
    const layers = [layer(), layer()]
    const eidolon = { CombatController: layers[0].CombatController, Layers: layers }

    applyPlayMode(eidolon, 'simple')
    expect(layers.every(l => l.CombatController.ManualPlay)).toBe(true)
  })

  it('clears pending checks when switched to simple', () => {
    const instance = new EncounterInstance(undefined, makeEncounter(), [pilot])
    const mech = instance.Combatants[0].actor.ActiveMech!
    mech.CombatController.AddPendingCheck('structure')

    instance.SetPlayMode('simple')
    expect(mech.CombatController.PendingChecks).toEqual([])
  })
})

describe('EncounterInstance player counts', () => {
  it('gates reinforcements on every pilot and placeholder, and counts players more narrowly', () => {
    const encounter = makeEncounter()
    encounter.AddCombatant(makeNpc('Test NPC 1'))
    encounter.Combatants[0].playerCount = 2

    const instance = new EncounterInstance(
      undefined,
      encounter,
      [pilot],
      [placeholder('enemy', 'Test Placeholder 1')]
    )

    expect(instance.Combatants.some(c => c.type === 'unit')).toBe(true)
    expect(instance.PlayerCount).toBe(1)
  })
})

describe('EncounterInstance.AddFromRoster', () => {
  const instanceWith = () => new EncounterInstance(undefined, makeEncounter(), [pilot])

  const rosterItems = [
    ['unit', () => makeNpc('Test NPC 1')],
    ['doodad', () => Object.assign(new Doodad(), { Name: 'Test Doodad 1' })],
    ['eidolon', () => makeEidolon()],
  ] as const

  it.each(rosterItems)('adds a %s as a copy that remembers its roster entry', (type, make) => {
    const rosterItem = make()
    const instance = instanceWith()

    const combatant = instance.AddFromRoster(rosterItem, 'enemy')

    expect(combatant.type).toBe(type)
    expect(instance.Combatants).toContain(combatant)
    expect(combatant.actor.ID).not.toBe(rosterItem.ID)
    expect((combatant.actor as { OriginId?: string }).OriginId).toBe(rosterItem.ID)
    expect(combatant.id).toBe(combatant.actor.ID)
  })

  it.each(rosterItems)('adds a %s as an instance that never saves to the roster', (_type, make) => {
    const combatant = instanceWith().AddFromRoster(make(), 'enemy')
    const reloaded = Encounter.DeserializeCombatant(
      JSON.parse(JSON.stringify(Encounter.SerializeCombatant(combatant)))
    )

    const isInstance = (c: typeof combatant) => (c.actor as { IsInstance?: boolean }).IsInstance

    expect(isInstance(combatant)).toBe(true)
    expect(combatant.actor.IsEncounterInstance).toBe(true)
    expect(isInstance(reloaded)).toBe(true)
  })

  it('numbers a second copy of the same roster entry', () => {
    const rosterItem = makeNpc('Test NPC 1')
    const instance = instanceWith()

    instance.AddFromRoster(rosterItem, 'enemy')

    expect(instance.AddFromRoster(rosterItem, 'enemy').number).toBe(2)
  })

  it('joins the copy to its log and its roster entry in the stream', () => {
    const rosterItem = makeNpc('Test NPC 1')
    const instance = instanceWith()
    const combatant = instance.AddFromRoster(rosterItem, 'enemy')
    combatant.actor.SetStats()

    combatant.actor.CombatController.TakeDamage(DamageType.Kinetic, 2)

    const stream = instance.Stream
    const ref = stream.participants.find(p => p.originId === rosterItem.ID)!
    expect(ref.id).toBe(combatant.id)
    expect(reduceEvents(stream.events, ref.id).totalTaken).toBe(2)
  })
})
