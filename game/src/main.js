// main.js — Emberfall Duel's referee: game state, turn flow, combat
// resolution, mouse/keyboard input, and the deterministic ?shot= states used
// to capture the entry's screenshots from the game's own rendering code.
// Card data lives in cards.js, the Warden in ai.js, DOM in render.js,
// sound in audio.js.

import { SUITS, buildDeck, counterSuit, effectivePower, makeCard } from './cards.js';
import { choosePlays, planIntent } from './ai.js';
import { renderTitle, renderTable, renderEnd } from './render.js';
import { sfx, unlockAudio, toggleMute, isMuted } from './audio.js';

const stage = document.getElementById('stage');
const START_LIFE = 20;
const HAND_SIZE = 5;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let gameId = 0; // bumped on restart so stale async turn flow bails out
let state = null;

function freshState() {
  return {
    screen: 'title',
    phase: 'player', // 'player' | 'ai' | 'resolving'
    turn: 1,
    playerLife: START_LIFE,
    aiLife: START_LIFE,
    maxEnergy: 3,
    energy: 3,
    deck: buildDeck(),
    aiDeck: buildDeck(),
    hand: [],
    aiHand: [],
    lanes: [{ player: null, ai: null }, { player: null, ai: null }, { player: null, ai: null }],
    selectedId: null,
    chainSuit: null,
    chainCount: 0,
    intent: null,
    toast: null,
    verdicts: null,
    justPlayedId: null,
    shakingId: null,
    justDrew: false,
    stats: { damageDealt: 0, bestChain: 0 },
  };
}

function draw(deck, hand, upTo = HAND_SIZE) {
  while (hand.length < upTo) {
    if (deck.length === 0) deck.push(...buildDeck());
    hand.push(deck.pop());
  }
}

function hintText() {
  if (state.phase === 'ai') return 'The Warden answers your plays…';
  if (state.phase === 'resolving') return 'Lanes clash!';
  const selected = state.hand.find((c) => c.id === state.selectedId);
  if (selected) {
    return `Playing <b>${selected.name}</b> — click a glowing lane (Q / W / E).`;
  }
  if (state.intent) {
    const s = SUITS[state.intent.suit];
    const counter = SUITS[counterSuit(state.intent.suit)];
    return `Warden intends <b style="color:${s.glow}">${s.name}</b> into Lane ${state.intent.laneIndex + 1} — a <b style="color:${counter.glow}">${counter.name}</b> card there hits it for double.`;
  }
  return 'Click a card (or press 1–5), then a lane. Same suit back-to-back chains for bonus power.';
}

function view() {
  return {
    phase: state.phase,
    turn: state.turn,
    playerLife: state.playerLife,
    aiLife: state.aiLife,
    energy: state.energy,
    maxEnergy: state.maxEnergy,
    hand: state.hand,
    aiHandCount: state.aiHand.length,
    lanes: state.lanes,
    selectedId: state.selectedId,
    chainSuit: state.chainSuit,
    chainCount: state.chainCount,
    intent: state.intent,
    toast: state.toast,
    verdicts: state.verdicts,
    justPlayedId: state.justPlayedId,
    shakingId: state.shakingId,
    justDrew: state.justDrew,
    hint: hintText(),
  };
}

function drawTable() {
  renderTable(stage, view(), { onCard: pickCard, onLane: playToLane, onEndTurn: endTurn });
  addMuteButton();
}

function addMuteButton() {
  if (document.body.classList.contains('shot')) return;
  const btn = document.createElement('button');
  btn.className = 'mute-btn';
  btn.type = 'button';
  btn.textContent = isMuted() ? '🔇' : '🔊';
  btn.title = 'Toggle sound (M)';
  btn.addEventListener('click', () => { toggleMute(); btn.textContent = isMuted() ? '🔇' : '🔊'; });
  stage.appendChild(btn);
}

function startGame() {
  gameId++;
  state = freshState();
  state.screen = 'table';
  draw(state.deck, state.hand);
  draw(state.aiDeck, state.aiHand);
  state.justDrew = true;
  state.intent = planIntent(state.aiHand, state.lanes, state.maxEnergy);
  sfx.deal();
  drawTable();
  state.justDrew = false;
}

function pickCard(card) {
  unlockAudio();
  if (state.screen !== 'table' || state.phase !== 'player') return;
  if (state.selectedId === card.id) {
    state.selectedId = null;
  } else if (card.cost > state.energy) {
    sfx.denied();
    flashToast(`Needs ${card.cost} energy — you have ${state.energy}`);
    return;
  } else {
    state.selectedId = card.id;
    sfx.select();
  }
  drawTable();
}

function playToLane(laneIndex) {
  unlockAudio();
  if (state.phase !== 'player') return;
  const card = state.hand.find((c) => c.id === state.selectedId);
  if (!card || state.lanes[laneIndex].player) return;

  // Chain combo: same suit as the previous play this turn earns +2, then +4…
  if (state.chainSuit === card.suit) {
    card.bonus = 2 * state.chainCount;
    state.chainCount++;
    state.stats.bestChain = Math.max(state.stats.bestChain, card.bonus);
    sfx.chain();
    flashToast(`CHAIN +${card.bonus}!`, 1100);
  } else {
    card.bonus = 0;
    state.chainSuit = card.suit;
    state.chainCount = 1;
    sfx.play();
  }
  state.hand = state.hand.filter((c) => c.id !== card.id);
  state.energy -= card.cost;
  state.lanes[laneIndex].player = card;
  state.selectedId = null;
  state.justPlayedId = card.id;
  drawTable();
  state.justPlayedId = null;
}

async function endTurn() {
  unlockAudio();
  if (state.screen !== 'table' || state.phase !== 'player') return;
  const id = gameId;
  state.phase = 'ai';
  state.selectedId = null;
  sfx.turn();
  drawTable();
  await sleep(650);
  if (id !== gameId) return;

  // The Warden plays, one flip at a time, chaining like the player can.
  const plays = choosePlays(state.aiHand, state.lanes, state.maxEnergy, null, Math.random, state.playerLife);
  let aiChainSuit = null;
  let aiChainCount = 0;
  for (const play of plays) {
    if (aiChainSuit === play.card.suit) {
      play.card.bonus = 2 * aiChainCount;
      aiChainCount++;
    } else {
      play.card.bonus = 0;
      aiChainSuit = play.card.suit;
      aiChainCount = 1;
    }
    state.aiHand = state.aiHand.filter((c) => c.id !== play.card.id);
    state.lanes[play.laneIndex].ai = play.card;
    state.justPlayedId = play.card.id;
    sfx.enemyPlay();
    drawTable();
    state.justPlayedId = null;
    await sleep(720);
    if (id !== gameId) return;
  }

  await resolveLanes(id);
}

async function resolveLanes(id) {
  state.phase = 'resolving';
  state.verdicts = {};
  let dealt = 0;
  let taken = 0;
  for (const lane of state.lanes) {
    const mine = lane.player ? effectivePower(lane.player, lane.ai) : 0;
    const theirs = lane.ai ? effectivePower(lane.ai, lane.player) : 0;
    if (lane.player) state.verdicts[lane.player.id] = mine > theirs ? 'win' : mine < theirs ? 'lose' : 'even';
    if (lane.ai) state.verdicts[lane.ai.id] = theirs > mine ? 'win' : theirs < mine ? 'lose' : 'even';
    if (mine > theirs) dealt += mine - theirs;
    if (theirs > mine) taken += theirs - mine;
  }
  state.aiLife -= dealt;
  state.playerLife -= taken;
  state.stats.damageDealt += dealt;
  if (dealt > 0 && taken === 0) sfx.hit();
  else if (taken > 0 && dealt === 0) sfx.hurt();
  else if (dealt > 0 && taken > 0) { sfx.hit(); setTimeout(() => sfx.hurt(), 180); }
  else sfx.blocked();
  state.toast = dealt || taken
    ? `You deal ${dealt}  ·  Warden deals ${taken}`
    : 'Every lane blocked!';
  drawTable();
  await sleep(1750);
  if (id !== gameId) return;
  state.toast = null;
  state.verdicts = null;

  if (state.aiLife <= 0 || state.playerLife <= 0) {
    showEnd(state.aiLife <= 0 && state.playerLife > 0);
    return;
  }

  // Next turn: energy grows (3 → 6), lanes clear, hands refill, new intent.
  state.turn++;
  state.maxEnergy = Math.min(6, 2 + state.turn);
  state.energy = state.maxEnergy;
  state.lanes = [{ player: null, ai: null }, { player: null, ai: null }, { player: null, ai: null }];
  state.chainSuit = null;
  state.chainCount = 0;
  draw(state.deck, state.hand);
  draw(state.aiDeck, state.aiHand);
  state.phase = 'player';
  state.intent = planIntent(state.aiHand, state.lanes, state.maxEnergy);
  state.justDrew = true;
  sfx.deal();
  drawTable();
  state.justDrew = false;
}

function showEnd(won) {
  state.screen = 'end';
  if (won) sfx.win(); else sfx.lose();
  renderEnd(stage, {
    won,
    stats: {
      turns: state.turn,
      damageDealt: state.stats.damageDealt,
      bestChain: state.stats.bestChain ? `+${state.stats.bestChain}` : '—',
      playerLife: state.playerLife,
    },
    showcase: won
      ? [makeCard('ember', 9), makeCard('leaf', 7), makeCard('wave', 8)]
      : [makeCard('stone', 8), makeCard('ember', 6), makeCard('wave', 5)],
  }, () => { unlockAudio(); startGame(); });
  addMuteButton();
}

let toastTimer = null;
function flashToast(text, ms = 1400) {
  state.toast = text;
  drawTable();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = null; if (state.screen === 'table') drawTable(); }, ms);
}

// ---------- input ----------

document.addEventListener('keydown', (e) => {
  unlockAudio();
  const key = e.key.toLowerCase();
  if (key === 'm') { toggleMute(); if (state && state.screen === 'table') drawTable(); return; }
  if (!state) return;
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) { startGame(); return; }
  if (state.screen === 'end' && key === 'enter') { startGame(); return; }
  if (state.screen !== 'table' || state.phase !== 'player') return;
  if (key >= '1' && key <= '5') {
    const card = state.hand[Number(key) - 1];
    if (card) pickCard(card);
  } else if (key === 'q') playToLane(0);
  else if (key === 'w') playToLane(1);
  else if (key === 'e') playToLane(2);
  else if (key === 'enter') endTurn();
  else if (key === 'escape') { state.selectedId = null; drawTable(); }
});

// ---------- screenshot states (?shot=title|table|win|loss) ----------
// Fixed, hand-composed boards rendered by the same code as live play, so the
// entry's screenshots are real renders of this game. The table shot is a
// rich mid-game moment: both hands, filled lanes, a live chain, an intent
// to counter, and a selected counter-card in hand.

function shotTable() {
  state = freshState();
  state.screen = 'table';
  state.turn = 4;
  state.playerLife = 16;
  state.aiLife = 13;
  state.maxEnergy = 6;
  state.energy = 2;
  const chained = makeCard('ember', 3);
  chained.bonus = 2;
  state.lanes = [
    { ai: makeCard('leaf', 6), player: chained },
    { ai: makeCard('stone', 6), player: makeCard('wave', 6) },
    { ai: null, player: null },
  ];
  state.hand = [
    makeCard('stone', 9), makeCard('leaf', 8), makeCard('ember', 6),
    makeCard('wave', 3), makeCard('ember', 2),
  ];
  state.selectedId = state.hand[3].id; // Wave counters the intended Ember
  state.chainSuit = 'ember';
  state.chainCount = 1;
  state.intent = { suit: 'ember', laneIndex: 2, power: 7 };
  state.aiHand = [makeCard('ember', 7), makeCard('wave', 4), makeCard('leaf', 5), makeCard('stone', 3)];
  drawTable();
}

function boot() {
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot) document.body.classList.add('shot');
  if (shot === 'table') { shotTable(); return; }
  if (shot === 'win' || shot === 'loss') {
    state = freshState();
    state.screen = 'end';
    state.turn = shot === 'win' ? 6 : 7;
    state.playerLife = shot === 'win' ? 9 : 0;
    state.stats = { damageDealt: shot === 'win' ? 23 : 14, bestChain: shot === 'win' ? 4 : 2 };
    renderEnd(stage, {
      won: shot === 'win',
      stats: {
        turns: state.turn,
        damageDealt: state.stats.damageDealt,
        bestChain: `+${state.stats.bestChain}`,
        playerLife: state.playerLife,
      },
      showcase: shot === 'win'
        ? [makeCard('ember', 9), makeCard('leaf', 7), makeCard('wave', 8)]
        : [makeCard('stone', 8), makeCard('ember', 6), makeCard('wave', 5)],
    }, startGame);
    return;
  }
  state = freshState();
  renderTitle(stage, [
    makeCard('ember', 9), makeCard('wave', 7), makeCard('leaf', 8), makeCard('stone', 6),
  ], () => { unlockAudio(); sfx.turn(); startGame(); });
  addMuteButton();
}

boot();
