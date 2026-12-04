// npm test -- tests/engine/gameplay/matchLog.test.ts
// - Formats card identifiers as 'cardId (Character Name)'.
// - Formats multiple card identifiers.
// - Logs actions in strict sequential order.
// - Logs revealed cards with card ID and name for identification.
// - Logs card effect text with its timing.
// - Reflects only public information with no hidden details on card draw.
// - Logs public plays, moves, attacks, and damage.
// - Returns structured entries for socket/gui consumers.
// - Logs structured public events through one consolidated API.

import { describe, expect, it } from 'vitest'

import { formatCard, formatCards, MatchLogger } from '../../../shared/src/matchLog.js'

describe('Match Logging System', () => {
  it("formats card identifiers as 'cardId (Character Name)'", () => {
    // JJK-1-038 is Yuji Itadori
    const formatted = formatCard('JJK-1-038')
    expect(formatted).toBe('JJK-1-038 (Yuji Itadori)')

    // Non-existent card fallback
    const fallback = formatCard('UNKNOWN-999')
    expect(fallback).toBe('UNKNOWN-999')
  })

  it('formats multiple card identifiers', () => {
    const formatted = formatCards(['JJK-1-038', 'JJK-1-036'])
    expect(formatted).toBe('JJK-1-038 (Yuji Itadori), JJK-1-036 (Kiyotaka Ijichi)')
  })

  it('logs actions in strict sequential order (Criterion 2)', () => {
    const logger = new MatchLogger()
    logger.append(1, 'First event')
    logger.append(1, 'Second event')
    logger.append(2, 'Third event')

    const history = logger.getHistory()
    expect(history).toEqual([
      'Turn 1 - First event',
      'Turn 1 - Second event',
      'Turn 2 - Third event',
    ])
  })

  it('logs revealed cards with card ID and name for identification (Criterion 3)', () => {
    const logger = new MatchLogger()
    logger.logReveal(2, 'Opponent', ['JJK-1-058'], 'trigger')

    const history = logger.getHistory()
    expect(history[0]).toContain('Opponent revealed JJK-1-058 (Masamichi Yaga) from trigger.')
  })

  it('logs card effect text with its timing (Criterion 4)', () => {
    const logger = new MatchLogger()
    logger.logEffect(3, 'JJK-1-036', 'main')

    const history = logger.getHistory()
    expect(history[0]).toBe(
      'Turn 3 - JJK-1-036 (Kiyotaka Ijichi) [main]: [Activate: Main] [Switch to Resting] [Once Per Turn] This character gains [Blue] energy generation until the end of the turn. At the end of the main phase, sideline this character.'
    )
  })

  it('reflects only public information with no hidden details on card draw (Criterion 5)', () => {
    const logger = new MatchLogger()
    logger.logDraw(1, 'Opponent', 1)
    logger.logDraw(1, 'You', 2)

    const history = logger.getHistory()
    expect(history[0]).toBe('Turn 1 - Opponent drew 1 card.')
    expect(history[1]).toBe('Turn 1 - You drew 2 cards.')
    // Make sure no private card IDs are leaked in draw actions
    expect(history[0]).not.toContain('JJK')
    expect(history[1]).not.toContain('JJK')
  })

  it('logs public plays, moves, attacks, and damage', () => {
    const logger = new MatchLogger()
    logger.logPlay(1, 'You', 'JJK-1-036', 'energy line')
    logger.logMove(2, 'You', 'JJK-1-036', 'front line')
    logger.logAttack(2, 'You', 'JJK-1-036', 'JJK-1-038')
    logger.logDamage(2, 'Opponent', 1)

    const history = logger.getHistory()
    expect(history[0]).toBe('Turn 1 - You played JJK-1-036 (Kiyotaka Ijichi) to the energy line.')
    expect(history[1]).toBe('Turn 2 - You moved JJK-1-036 (Kiyotaka Ijichi) to the front line.')
    expect(history[2]).toBe('Turn 2 - You attacked JJK-1-038 (Yuji Itadori) with JJK-1-036 (Kiyotaka Ijichi).')
    expect(history[3]).toBe('Turn 2 - Opponent took 1 damage.')
  })

  it('returns structured entries for socket/gui consumers', () => {
    const logger = new MatchLogger()
    logger.appendEntry(4, 'Ready for GUI.')

    expect(logger.getEntries()).toEqual([
      { id: 1, turn: 4, text: 'Ready for GUI.', message: 'Turn 4 - Ready for GUI.' },
    ])
  })

  it('logs structured public events through one consolidated API', () => {
    const logger = new MatchLogger()

    logger.logEvent({ type: 'draw', turn: 1, player: 'Opponent', count: 1 })
    logger.logEvent({
      type: 'reveal',
      turn: 2,
      player: 'You',
      cardIds: ['JJK-1-038'],
      reason: 'an effect',
    })

    expect(logger.getHistory()).toEqual([
      'Turn 1 - Opponent drew 1 card.',
      'Turn 2 - You revealed JJK-1-038 (Yuji Itadori) from an effect.',
    ])
  })
})
