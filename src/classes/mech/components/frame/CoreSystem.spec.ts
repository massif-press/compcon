import { describe, it, expect } from 'vitest'
import { CoreSystem, type ICoreData } from './CoreSystem'

const base = {
  name: 'Test Core',
  active_name: 'Test Active',
  activation: 'Quick',
} as unknown as ICoreData

describe('CoreSystem has passive/active', () => {
  it('counts actions and deployables without effect text', () => {
    const core = new CoreSystem({
      ...base,
      passive_actions: [{ name: 'Test Passive Action', activation: 'Quick', detail: 'x' }],
      deployables: [{ name: 'Test Drone', type: 'Drone', detail: 'x' }],
    } as unknown as ICoreData)

    expect(core.HasPassive).toBe(true)
    expect(core.HasActive).toBe(true)
  })

  it('is false with nothing to show', () => {
    const core = new CoreSystem(base)

    expect(core.HasPassive).toBe(false)
    expect(core.HasActive).toBe(false)
  })
})
