// ai.js — the Pyre Warden's brain. Two jobs, both deliberately readable:
//  1. `planIntent` telegraphs, before the player's turn, the suit and lane
//     of the Warden's strongest planned play, so the player can counter it.
//  2. `choosePlays` picks the actual plays after the player ends the turn,
//     scoring every (card, lane) pair the way a decent human would: win
//     lanes, exploit advantage, punish empty lanes, keep chains going.
// Pure functions over plain state — no DOM, no timers.

import { beats, effectivePower } from './cards.js';

/**
 * Score one candidate play. `lanes[i]` is { player: card|null, ai: card|null }.
 * Higher is better for the Warden.
 */
function scorePlay(card, lane, lastSuit, playerLife = Infinity) {
  const foe = lane.player;
  const mine = effectivePower(card, foe);
  let score = mine;

  if (!foe) {
    // An unopposed card hits life for its full power next resolution.
    score += mine * 1.6;
    // Lethal awareness: a play that can end the game outranks everything.
    if (mine >= playerLife) score += 100;
  } else {
    const theirs = effectivePower(foe, card);
    if (beats(card.suit, foe.suit)) score += 6;          // doubling is king
    if (beats(foe.suit, card.suit)) score -= 7;          // never feed a counter
    if (mine > theirs) score += (mine - theirs) * 1.8;   // winning the lane
    else if (mine === theirs) score += 1;                // a block still helps
    else score -= (theirs - mine) * 0.7;                 // losing slowly
  }

  if (lastSuit === card.suit) score += 4;                // chain combo +2
  // Slight thrift: prefer spending a cheap card for the same effect, but
  // never so much that the Warden hoards its dragon forever.
  score -= card.cost * 0.4;
  return score;
}

/**
 * Choose up to `energy` worth of plays. Returns [{ card, laneIndex }] in the
 * order they should be revealed. The hand and lanes are not mutated; the
 * caller applies the plays. `rng` adds a whisper of unpredictability among
 * near-equal plays so rematches do not feel scripted.
 */
export function choosePlays(hand, lanes, energy, lastSuit, rng = Math.random, playerLife = Infinity) {
  const plays = [];
  const remaining = [...hand];
  const taken = new Set(lanes.map((l, i) => (l.ai ? i : -1)).filter((i) => i >= 0));
  let budget = energy;
  let chainSuit = lastSuit;

  for (;;) {
    let best = null;
    for (const card of remaining) {
      if (card.cost > budget) continue;
      for (let i = 0; i < lanes.length; i++) {
        if (taken.has(i)) continue;
        const score = scorePlay(card, lanes[i], chainSuit, playerLife) + rng() * 1.5;
        if (!best || score > best.score) best = { card, laneIndex: i, score };
      }
    }
    // Stop when nothing is worth playing: a weak card into a lost lane is
    // better kept for next turn's chain.
    if (!best || best.score < 2.5) break;
    plays.push({ card: best.card, laneIndex: best.laneIndex });
    remaining.splice(remaining.indexOf(best.card), 1);
    taken.add(best.laneIndex);
    budget -= best.card.cost;
    chainSuit = best.card.suit;
  }
  return plays;
}

/**
 * The telegraph shown during the player's turn: the suit and target lane of
 * the Warden's best affordable play against the CURRENT board. It is honest
 * — `choosePlays` re-scores after the player moves, so countering the shown
 * lane really can change the plan — but it is never a lie about the hand:
 * the suit shown is always a card the Warden actually holds.
 * Returns { suit, laneIndex, power } or null when it cannot play at all.
 */
export function planIntent(hand, lanes, energy) {
  let best = null;
  for (const card of hand) {
    if (card.cost > energy) continue;
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i].ai) continue;
      const score = scorePlay(card, lanes[i], null);
      if (!best || score > best.score) {
        best = { suit: card.suit, laneIndex: i, power: card.power, score };
      }
    }
  }
  return best;
}
