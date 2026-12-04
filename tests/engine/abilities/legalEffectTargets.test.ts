// npm test -- tests/engine/abilities/legalEffectTargets.test.ts
// - Returns only eligible targets for the UI to highlight.
// - Rejects an invalid target without changing card locations.
// - Resolves a selected legal target and moves it to the opponent's hand.

import { describe, expect, it } from 'vitest'

import type { Card, CardInstance, CardType } from '../../../shared/src/card.js'
import type { Ability } from '../../../shared/src/abilityTypes.js'
import { onPlay, oppFront, bounce } from '../../../shared/src/abilityShortcuts.js'
import { createGame } from '../../../engine/src/game.js'
import { resolveCardEffects } from '../../../engine/src/effectResolver.js'

function createCard(
  instanceId: string,
  type: CardType = 'Character',
  bp = 1000,
  abilities?: Ability[],
): CardInstance {
  const card: Card = {
    id: instanceId,
    name: instanceId,
    type,
    color: type === 'AP' ? null : 'Blue',
    numericModifiers: new Map(),
    booleanModifiers: new Set(),
    abilities,
    baseBp: bp,
  }

  return {
    instanceId,
    card,
    active: false,
    faceUp: true,
    frozen: false,
    bp,
    apCost: 0,
    energyRequired: 0,
    energyGeneration: 0,
    statModifiers: [],
    location: [],
  }
}

function createTargetingGame() {
  const game = createGame([], [])
  const source = createCard('source', 'Character', 1000, [
    onPlay([oppFront({ bp: { max: 4000 } }), bounce]),
  ])
  const legalTarget = createCard('legal-target', 'Character', 4000)
  const tooStrongTarget = createCard('too-strong-target', 'Character', 4001)
  const nonCharacter = createCard('non-character', 'Event', 1000)

  source.location = game.player1.frontLine
  game.player1.frontLine.push(source)
  for (const target of [legalTarget, tooStrongTarget, nonCharacter]) {
    target.location = game.player2.frontLine
    game.player2.frontLine.push(target)
  }

  return { game, source, legalTarget, tooStrongTarget, nonCharacter }
}

describe('legal effect targets', () => {
  it('returns only eligible targets for the UI to highlight', () => {
    const { game, source, legalTarget } = createTargetingGame()

    const [resolution] = resolveCardEffects(game, 'player1', source, 'onPlay')

    expect(resolution).toMatchObject({
      status: 'requiresTarget',
      targetInstanceIds: [legalTarget.instanceId],
      minimumTargets: 0,
      maximumTargets: 1,
      optional: true,
    })
  })

  it('rejects an invalid target without changing card locations', () => {
    const { game, source, legalTarget, tooStrongTarget, nonCharacter } = createTargetingGame()

    const [resolution] = resolveCardEffects(
      game,
      'player1',
      source,
      'onPlay',
      { targetInstanceIds: [tooStrongTarget.instanceId] },
    )

    expect(resolution.status).toBe('invalidChoice')
    expect(game.player2.frontLine).toEqual([legalTarget, tooStrongTarget, nonCharacter])
    expect(game.player2.hand).toHaveLength(0)
  })

  it('resolves a selected legal target and moves it to the opponent hand', () => {
    const { game, source, legalTarget, tooStrongTarget, nonCharacter } = createTargetingGame()

    const [resolution] = resolveCardEffects(
      game,
      'player1',
      source,
      'onPlay',
      { targetInstanceIds: [legalTarget.instanceId] },
    )

    expect(resolution.status).toBe('resolved')
    expect(game.player2.frontLine).toEqual([tooStrongTarget, nonCharacter])
    expect(game.player2.hand).toEqual([legalTarget])
    expect(legalTarget.location).toBe(game.player2.hand)
  })
})
