// npm test -- tests/engine/gameplay/enginePhases.test.ts
// - Enters the first player move phase when a character can move.
// - Skips the second player move phase when no character can move.
// - Allows a Step character in the front line to enter the move phase.
// - Enters attack when an active front-line character can attack.
// - Skips attack when no active character is available.
// - Switches active players after each turn and advances the round after player two.
// - Does not discard when hand has 8 or fewer cards.
// - Discards excess cards to the removal area until the hand has eight cards.
// - Discards specified cards first to removal down to 8.
// - Prompts the player to discard to removal when advancing from end phase with > 8 cards.

import { describe, expect, it } from 'vitest'

import type { Card, CardInstance } from '../../../shared/src/card.js'
import { Modifier } from '../../../shared/src/card.js'
import { createGame } from '../../../engine/src/game.js'
import { nextPhase } from '../../../engine/src/phases.js'
import { endTurn } from '../../../engine/src/gameActions.js'
import { processGameAction } from '../../../engine/src/actionProcessor.js'
import { getLegalGameActions } from '../../../engine/src/legalActions.js'

function createCharacter(instanceId: string, active = false): CardInstance {
  const card: Card = {
    id: instanceId,
    name: 'Test Character',
    type: 'Character',
    color: 'Blue',
    numericModifiers: new Map(),
    booleanModifiers: new Set(),
  }

  return {
    instanceId,
    card,
    active,
    faceUp: true,
    frozen: false,
    bp: 1000,
    apCost: 0,
    energyRequired: 0,
    energyGeneration: 0,
    statModifiers: [],
    location: [],
  }
}

function createTestGame() {
  const game = createGame([], [])
  game.firstPlayer = 'player1'
  game.secondPlayer = 'player2'
  game.activePlayer = 'player1'
  return game
}

describe('engine phase progression', () => {
  it('enters the first player move phase when a character can move', () => {
    const game = createTestGame()
    const character = createCharacter('player1-energy')
    character.location = game.player1.energyLine
    game.player1.energyLine.push(character)
    game.gamePhase = 'drawFirstPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('moveFirstPlayer')
    nextPhase(game)
    expect(game.gamePhase).toBe('mainFirstPlayer')
  })

  it('skips the second player move phase when no character can move', () => {
    const game = createTestGame()
    game.gamePhase = 'drawSecondPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('mainSecondPlayer')
  })

  it('allows a Step character in the front line to enter the move phase', () => {
    const game = createTestGame()
    const character = createCharacter('player1-step')
    character.card.booleanModifiers.add(Modifier.Step)
    character.location = game.player1.frontLine
    game.player1.frontLine.push(character)
    game.gamePhase = 'drawFirstPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('moveFirstPlayer')
  })

  it('enters attack when an active front-line character can attack', () => {
    const game = createTestGame()
    const attacker = createCharacter('player1-attacker', true)
    attacker.location = game.player1.frontLine
    game.player1.frontLine.push(attacker)
    game.gamePhase = 'mainFirstPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('attackFirstPlayer')
    nextPhase(game)
    expect(game.gamePhase).toBe('endFirstPlayer')
  })

  it('skips attack when no active character is available', () => {
    const game = createTestGame()
    game.gamePhase = 'mainSecondPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('endSecondPlayer')
  })

  it('switches active players after each turn and advances the round after player two', () => {
    const game = createTestGame()
    game.gamePhase = 'endFirstPlayer'

    nextPhase(game)

    expect(game.gamePhase).toBe('drawSecondPlayer')
    expect(game.activePlayer).toBe('player2')
    expect(game.turn).toBe(2)
    expect(game.round).toBe(1)

    game.gamePhase = 'endSecondPlayer'
    nextPhase(game)

    expect(game.gamePhase).toBe('drawFirstPlayer')
    expect(game.activePlayer).toBe('player1')
    expect(game.turn).toBe(3)
    expect(game.round).toBe(2)
  })

  describe('endTurn hand limit discard', () => {
    it.each(['apDraw', 'advancePhase'] as const)(
      'stays in draw after the previous player discards, then enters main after %s',
      (type) => {
        const game = createTestGame()
        game.gamePhase = 'endFirstPlayer'
        for (let index = 0; index < 9; index++) {
          const card = createCharacter(`hand-${index}`)
          card.location = game.player1.hand
          game.player1.hand.push(card)
        }
        for (const id of ['extra-draw', 'turn-draw']) {
          const card = createCharacter(id)
          card.location = game.player2.deck
          game.player2.deck.push(card)
        }
        const apCard = createCharacter('ap', true)
        apCard.card.type = 'AP'
        apCard.location = game.player2.ap
        game.player2.ap.push(apCard)
        const attacker = createCharacter('attacker', true)
        attacker.location = game.player2.frontLine
        game.player2.frontLine.push(attacker)

        expect(processGameAction(game, 'player1', { type: 'advancePhase' }).ok).toBe(true)
        expect(processGameAction(game, 'player1', {
          type: 'resolveEffect',
          choice: { targetInstanceIds: ['hand-0'] },
        }).ok).toBe(true)
        expect(game.gamePhase).toBe('drawSecondPlayer')
        expect(game.player2.hand).toHaveLength(1)
        expect(getLegalGameActions(game, 'player2').apDraw).toBe(true)

        expect(processGameAction(game, 'player2', { type }).ok).toBe(true)
        expect(game.gamePhase).toBe('mainSecondPlayer')
        expect(game.player2.hand).toHaveLength(type === 'apDraw' ? 2 : 1)
        expect(apCard.active).toBe(type !== 'apDraw')
        game.apDrawAvailable = true // A stale flag must never offer or accept AP Draw in Main.
        expect(getLegalGameActions(game, 'player2').apDraw).toBe(false)
        expect(processGameAction(game, 'player2', { type: 'apDraw' }).ok).toBe(false)
      },
    )

    it('does not discard when hand has 8 or fewer cards', () => {
      const game = createTestGame()
      for (let i = 0; i < 8; i++) {
        const card = createCharacter(`card-${i}`)
        card.location = game.player1.hand
        game.player1.hand.push(card)
      }
      endTurn(game.player1, game)
      expect(game.player1.hand).toHaveLength(8)
      expect(game.player1.removal).toHaveLength(0)
      expect(game.player1.sideline).toHaveLength(0)
    })

    it('discards excess cards to removal (not sideline) down to 8 when hand exceeds 8', () => {
      const game = createTestGame()
      for (let i = 0; i < 11; i++) {
        const card = createCharacter(`card-${i}`)
        card.location = game.player1.hand
        game.player1.hand.push(card)
      }
      endTurn(game.player1, game)
      expect(game.player1.hand).toHaveLength(8)
      expect(game.player1.removal).toHaveLength(3)
      expect(game.player1.sideline).toHaveLength(0)
      expect(game.player1.removal.map(c => c.instanceId)).toEqual(['card-10', 'card-9', 'card-8'])
      for (const card of game.player1.removal) {
        expect(card.location).toBe(game.player1.removal)
      }
    })

    it('discards specified cards first to removal down to 8', () => {
      const game = createTestGame()
      for (let i = 0; i < 10; i++) {
        const card = createCharacter(`card-${i}`)
        card.location = game.player1.hand
        game.player1.hand.push(card)
      }
      endTurn(game.player1, game, ['card-2', 'card-5'])
      expect(game.player1.hand).toHaveLength(8)
      expect(game.player1.removal).toHaveLength(2)
      expect(game.player1.removal.map(c => c.instanceId)).toEqual(['card-2', 'card-5'])
      expect(game.player1.hand.find(c => c.instanceId === 'card-2')).toBeUndefined()
      expect(game.player1.hand.find(c => c.instanceId === 'card-5')).toBeUndefined()
    })

    it('prompts the player to discard to removal when advancing from end phase with > 8 cards', () => {
      const game = createTestGame()
      game.gamePhase = 'endFirstPlayer'
      const nextDraw = createCharacter("next-draw")
      nextDraw.location = game.player2.deck
      game.player2.deck.push(nextDraw)
      for (let i = 0; i < 11; i++) {
        const card = createCharacter(`card-${i}`)
        card.location = game.player1.hand
        game.player1.hand.push(card)
      }

      // Advance phase should NOT immediately finish turn, but queue discard prompt
      const result = processGameAction(game, 'player1', { type: 'advancePhase' })
      expect(result.ok).toBe(true)
      expect(game.effects?.pending).toBeDefined()
      expect(game.effects?.pending?.message).toBe('Choose 3 cards from your hand to place in your removal area')
      expect(game.effects?.pending?.minimumTargets).toBe(3)
      expect(game.effects?.pending?.maximumTargets).toBe(3)
      expect(game.effects?.pending?.choiceController).toBe('player1')
      expect(game.gamePhase).toBe('endFirstPlayer')

      // Submit chosen cards to discard
      const resolveResult = processGameAction(game, 'player1', {
        type: 'resolveEffect',
        choice: { targetInstanceIds: ['card-1', 'card-4', 'card-9'] }
      })
      expect(resolveResult.ok).toBe(true)
      expect(game.player1.hand).toHaveLength(8)
      expect(game.player1.removal).toHaveLength(3)
      expect(game.player1.sideline).toHaveLength(0)
      expect(game.player1.removal.map(c => c.instanceId)).toEqual(['card-1', 'card-4', 'card-9'])
      expect(game.player1.hand.find(c => c.instanceId === 'card-1')).toBeUndefined()
      expect(game.player1.hand.find(c => c.instanceId === 'card-4')).toBeUndefined()
      expect(game.player1.hand.find(c => c.instanceId === 'card-9')).toBeUndefined()

      // Turn advanced to player 2
      expect(game.activePlayer).toBe('player2')
      expect(game.gamePhase).toBe('mainSecondPlayer')
    })

    it('sets rested blockers active at the start of their owner next turn while keeping frozen cards rested', () => {
      const game = createTestGame()
      game.round = 2
      game.turn = 3
      game.gamePhase = 'endFirstPlayer'
      const nextDraw = createCharacter('next-draw')
      nextDraw.location = game.player2.deck
      game.player2.deck.push(nextDraw)

      const blocker = createCharacter('blocker')
      blocker.active = false
      blocker.location = game.player2.frontLine
      game.player2.frontLine.push(blocker)

      const frozen = createCharacter('frozen')
      frozen.active = false
      frozen.frozen = true
      frozen.location = game.player2.frontLine
      game.player2.frontLine.push(frozen)

      const result = processGameAction(game, 'player1', { type: 'advancePhase' })
      expect(result.ok).toBe(true)
      expect(game.activePlayer).toBe('player2')
      expect(blocker.active).toBe(true)
      expect(frozen.active).toBe(false)
      expect(frozen.frozen).toBe(false)
    })
  })
})
