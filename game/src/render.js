// render.js — turns game state into DOM. Every screen (title, table, win,
// loss) is built here from plain data plus a bag of callbacks; the rules and
// turn flow live in main.js, so this file never mutates state.

import { SUITS, effectivePower, multiplierLabel } from './cards.js';

const HEART = 'M32 56 C10 40 4 27 4 17 a14 13 0 0 1 28-3 a14 13 0 0 1 28 3 c0 10-6 23-28 39 Z';

export function suitIcon(suit, cls = '') {
  const s = SUITS[suit];
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><path d="${s.icon}" fill="${s.color}" stroke="${s.deep}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
}

function suitVars(suit) {
  const s = SUITS[suit];
  return `--color:${s.color};--deep:${s.deep};--pale:${s.pale};--glow:${s.glow}`;
}

/**
 * One face-up card. Options: foe (for the ×2 / ½ badge), keyHint (the number
 * key that selects it in hand), extra classes for animation/selection, and
 * inline style (fan rotation, deal delay).
 */
export function cardEl(card, { foe = null, keyHint = null, cls = '', style = '' } = {}) {
  const s = SUITS[card.suit];
  const el = document.createElement('div');
  el.className = `card ${cls}`;
  el.style.cssText = `${suitVars(card.suit)};${style}`;
  el.dataset.cardId = card.id;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label',
    `${card.name}, ${s.name}, power ${card.power}, costs ${card.cost} energy`);
  const mult = multiplierLabel(card, foe);
  el.innerHTML = `
    <div class="card-top">
      <div class="power-num">${card.power + (card.bonus || 0)}</div>
      <div class="cost-gem" title="Energy cost"><span>${card.cost}</span></div>
    </div>
    <div class="card-icon">${suitIcon(card.suit)}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-suit">${s.name}</div>
    ${card.bonus ? `<div class="bonus-badge">CHAIN +${card.bonus}</div>` : ''}
    ${mult ? `<div class="mult-badge ${mult === '×2' ? 'up' : 'down'}">${mult}</div>` : ''}
    ${keyHint ? `<div class="key-hint">${keyHint}</div>` : ''}`;
  return el;
}

/** A face-down card back, as the Warden's hand is shown. */
export function cardBackEl({ cls = '', style = '' } = {}) {
  const el = document.createElement('div');
  el.className = `card-back ${cls}`;
  el.style.cssText = style;
  el.innerHTML = '<div class="back-emblem"><span>EF</span></div>';
  return el;
}

export function lifePill(life) {
  const el = document.createElement('div');
  el.className = `life-pill${life <= 6 ? ' low' : ''}`;
  el.innerHTML = `
    <svg viewBox="0 0 64 64" aria-hidden="true"><path d="${HEART}"/></svg>
    <span class="life-num">${Math.max(0, life)}</span>
    <span class="life-word">LIFE</span>`;
  return el;
}

export function energyBar(energy, maxEnergy) {
  const el = document.createElement('div');
  el.className = 'energy';
  let pips = '';
  for (let i = 0; i < maxEnergy; i++) {
    pips += `<span class="pip${i < energy ? ' full' : ''}"></span>`;
  }
  el.innerHTML = `<span class="energy-word">ENERGY</span>${pips}<span class="energy-num">${energy}/${maxEnergy}</span>`;
  return el;
}

/** The Warden's telegraphed plan: suit icon + target lane. */
export function intentChip(intent) {
  const el = document.createElement('div');
  el.className = 'intent';
  if (!intent) {
    el.innerHTML = '<span class="intent-word">INTENT</span><span>holds back…</span>';
    return el;
  }
  const s = SUITS[intent.suit];
  el.innerHTML = `
    <span class="intent-word">WARDEN<br>INTENT</span>
    ${suitIcon(intent.suit)}
    <span style="color:${s.glow}">${s.name}</span>
    <span>→ Lane ${intent.laneIndex + 1}</span>`;
  return el;
}

function cycleLine() {
  const order = ['ember', 'leaf', 'stone', 'wave', 'ember'];
  return `<div class="cycle-line">${order.map((id, i) => `
    ${i ? '<span class="arrow">▸</span>' : ''}
    <span class="suit-chip" style="color:${SUITS[id].glow}">${suitIcon(id)}${SUITS[id].name}</span>`).join('')}
  </div>`;
}

/** Title screen: name, the four suits fanned, Play, and a 3-box how-to. */
export function renderTitle(stage, showcase, onPlay) {
  stage.innerHTML = '';
  const screen = document.createElement('section');
  screen.className = 'screen';
  screen.innerHTML = `
    <h1 class="game-title">EMBERFALL</h1>
    <div class="game-subtitle">DUEL</div>
    <p class="tagline">Three lanes. Four elements. One very smug Warden. Burn their 20 life to zero.</p>
    <div class="title-cards"></div>
    <button id="play-btn" class="btn-gold" type="button">▶&nbsp; PLAY</button>
    <div class="howto">
      <div class="how">
        <h3>1 · PLAY THE LANES</h3>
        <p>Click a card, then a lane (or press 1–5, then Q/W/E). Cards cost
        energy; the big number is power. Win a lane and the difference
        smashes the loser's life. An empty lane lets a card hit for full.</p>
      </div>
      <div class="how">
        <h3>2 · BEAT THE CYCLE</h3>
        <p>Advantage <b>doubles</b> a card's power; disadvantage halves it.
        The Warden telegraphs its intent — counter the suit it shows.</p>
        ${cycleLine()}
      </div>
      <div class="how">
        <h3>3 · CHAIN COMBOS</h3>
        <p>Play the same suit back-to-back for <b>CHAIN +2</b>, and again for
        +4. A chained card with advantage is the biggest swing in the game.
        Energy grows every turn — spend it or lose it.</p>
      </div>
    </div>`;
  const fan = screen.querySelector('.title-cards');
  showcase.forEach((card) => fan.appendChild(cardEl(card)));
  screen.querySelector('#play-btn').addEventListener('click', onPlay);
  stage.appendChild(screen);
}

/**
 * The table. `view` carries everything visible; `cb` the interactions:
 * onCard(card), onLane(i), onEndTurn(). Rebuilt wholesale on every change —
 * at this size that is simpler and safer than diffing, and the entrance
 * animations are re-applied only to cards flagged in view.justPlayed etc.
 */
export function renderTable(stage, view, cb) {
  stage.innerHTML = '';

  // --- top bar: Warden identity + life, hidden hand, intent ---
  const top = document.createElement('div');
  top.className = 'top-bar';
  const foeBox = document.createElement('div');
  foeBox.className = 'fighter';
  foeBox.innerHTML = '<div class="who"><small>OPPONENT</small>PYRE WARDEN</div>';
  foeBox.appendChild(lifePill(view.aiLife));
  top.appendChild(foeBox);

  const oppHand = document.createElement('div');
  oppHand.className = 'opp-hand';
  const n = view.aiHandCount;
  for (let i = 0; i < n; i++) {
    const tilt = (i - (n - 1) / 2) * 5;
    const lift = Math.abs(i - (n - 1) / 2) * 4;
    oppHand.appendChild(cardBackEl({ style: `transform:rotate(${tilt}deg) translateY(${lift}px)` }));
  }
  const count = document.createElement('div');
  count.className = 'hand-count';
  count.innerHTML = `<b>${n}</b>cards in hand`;
  oppHand.appendChild(count);
  top.appendChild(oppHand);

  const intentBox = document.createElement('div');
  intentBox.className = 'fighter right';
  intentBox.appendChild(intentChip(view.intent));
  top.appendChild(intentBox);
  stage.appendChild(top);

  // --- the three lanes ---
  const lanes = document.createElement('div');
  lanes.className = 'lanes';
  view.lanes.forEach((lane, i) => {
    const el = document.createElement('div');
    const targetable = view.phase === 'player' && view.selectedId !== null && !lane.player;
    el.className = `lane${targetable ? ' targetable' : ''}`;
    el.setAttribute('aria-label', `Lane ${i + 1}${targetable ? ' — click to play the selected card here' : ''}`);
    el.innerHTML = `<div class="lane-label">LANE ${i + 1}</div>`;

    el.appendChild(slotEl(lane.ai, lane.player, 'ai', view));
    el.appendChild(versusEl(lane));
    el.appendChild(slotEl(lane.player, lane.ai, 'player', view));

    if (targetable) el.addEventListener('click', () => cb.onLane(i));
    lanes.appendChild(el);
  });
  stage.appendChild(lanes);

  // --- bottom bar: player identity, hand, end turn ---
  const bottom = document.createElement('div');
  bottom.className = 'bottom-bar';

  const meBox = document.createElement('div');
  meBox.className = 'fighter';
  meBox.innerHTML = '<div class="who"><small>YOU</small>EMBER DUELIST</div>';
  meBox.appendChild(lifePill(view.playerLife));
  meBox.appendChild(energyBar(view.energy, view.maxEnergy));
  bottom.appendChild(meBox);

  const handWrap = document.createElement('div');
  handWrap.className = 'hand-wrap';
  const hand = document.createElement('div');
  hand.className = 'hand';
  const m = view.hand.length;
  view.hand.forEach((card, i) => {
    const tilt = (i - (m - 1) / 2) * 4.5;
    const lift = Math.abs(i - (m - 1) / 2) * 5;
    const cls = [
      view.selectedId === card.id ? 'selected' : '',
      card.cost > view.energy ? 'unaffordable' : '',
      view.chainSuit === card.suit ? 'chain-glow' : '',
      view.justDrew ? 'deal-in' : '',
    ].join(' ');
    const el = cardEl(card, {
      keyHint: i + 1,
      cls,
      style: `transform:rotate(${tilt}deg) translateY(${lift}px);animation-delay:${i * 70}ms;z-index:${i + 1}`,
    });
    el.addEventListener('click', () => cb.onCard(card));
    hand.appendChild(el);
  });
  handWrap.appendChild(hand);
  const hint = document.createElement('div');
  hint.className = 'hand-hint';
  hint.innerHTML = view.hint;
  handWrap.appendChild(hint);
  bottom.appendChild(handWrap);

  const turnBox = document.createElement('div');
  turnBox.className = 'turn-box';
  turnBox.innerHTML = `<div class="turn-count">TURN ${view.turn}</div>`;
  if (view.chainSuit) {
    const chip = document.createElement('div');
    chip.className = 'chain-meter';
    chip.innerHTML = `${suitIcon(view.chainSuit)} Chain live: next
      <b style="color:${SUITS[view.chainSuit].glow}">${SUITS[view.chainSuit].name}</b>
      gets <b>+${2 * view.chainCount}</b>`;
    turnBox.appendChild(chip);
  }
  const endBtn = document.createElement('button');
  endBtn.id = 'end-turn';
  endBtn.className = 'btn-gold';
  endBtn.type = 'button';
  endBtn.textContent = view.phase === 'player' ? 'END TURN ⏎' : 'WARDEN PLAYS…';
  endBtn.disabled = view.phase !== 'player';
  endBtn.addEventListener('click', cb.onEndTurn);
  turnBox.appendChild(endBtn);
  bottom.appendChild(turnBox);
  stage.appendChild(bottom);

  if (view.toast) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = view.toast;
    stage.appendChild(toast);
  }
}

function slotEl(card, foe, side, view) {
  const slot = document.createElement('div');
  slot.className = `slot ${side}-slot`;
  if (!card) {
    slot.classList.add('empty');
    slot.textContent = side === 'ai' ? 'WARDEN' : 'YOUR CARD';
    return slot;
  }
  const verdict = view.verdicts && view.verdicts[card.id];
  const cls = [
    verdict === 'win' ? 'winner' : verdict === 'lose' ? 'loser' : '',
    view.justPlayedId === card.id ? (side === 'ai' ? 'flip-in' : 'slide-up') : '',
    view.shakingId === card.id ? 'shake' : '',
  ].join(' ');
  slot.appendChild(cardEl(card, { foe, cls }));
  return slot;
}

// The strip between the two slots: effective powers and who is winning.
function versusEl(lane) {
  const el = document.createElement('div');
  el.className = 'versus';
  if (!lane.ai && !lane.player) {
    el.innerHTML = '<span class="vs-badge">VS</span>';
    return el;
  }
  const aiPow = lane.ai ? effectivePower(lane.ai, lane.player) : 0;
  const myPow = lane.player ? effectivePower(lane.player, lane.ai) : 0;
  let verdict;
  if (myPow > aiPow) verdict = `<span class="lane-verdict">YOU +${myPow - aiPow} ▶</span>`;
  else if (aiPow > myPow) verdict = `<span class="lane-verdict bad">◀ WARDEN +${aiPow - myPow}</span>`;
  else verdict = '<span class="lane-verdict even">BLOCKED</span>';
  el.innerHTML = `<span>${aiPow}</span><span class="vs-badge">VS</span><span>${myPow}</span>${verdict}`;
  return el;
}

/** Win/loss screen with stats, a small card flourish, and Play Again. */
export function renderEnd(stage, { won, stats, showcase }, onAgain) {
  stage.innerHTML = '';
  const screen = document.createElement('section');
  screen.className = 'screen';
  screen.innerHTML = `
    <h1 class="end-title ${won ? 'win' : 'loss'}">${won ? 'VICTORY!' : 'DEFEAT'}</h1>
    <p class="end-sub">${won
      ? 'The Pyre Warden\'s flame gutters out. The three lanes are yours, Ember Duelist — chains, counters and all.'
      : 'The Warden keeps the lanes… this time. Watch the intent chip, counter its suit, and chain your combos.'}</p>
    <div class="end-cards"></div>
    <div class="end-stats">
      <div class="stat"><b>${stats.turns}</b><span>TURNS</span></div>
      <div class="stat"><b>${stats.damageDealt}</b><span>DAMAGE DEALT</span></div>
      <div class="stat"><b>${stats.bestChain}</b><span>BEST CHAIN</span></div>
      <div class="stat"><b>${Math.max(0, stats.playerLife)}</b><span>LIFE LEFT</span></div>
    </div>
    <button class="btn-gold again-btn" type="button">↻&nbsp; PLAY AGAIN</button>`;
  const fan = screen.querySelector('.end-cards');
  showcase.forEach((card) => fan.appendChild(cardEl(card, { cls: won ? '' : 'dim' })));
  screen.querySelector('.again-btn').addEventListener('click', onAgain);
  stage.appendChild(screen);

  if (won) spawnParticles(stage);
}

// Confetti-ish embers in the four suit colours, falling once. A tiny seeded
// generator (not Math.random) lays them out, so the flourish looks the same
// on every victory — and in the screenshot — instead of clumping by chance.
function spawnParticles(stage) {
  const colors = Object.values(SUITS).map((s) => s.color).concat('#f2c14e');
  let seed = 20261218;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = 7 + rand() * 8;
    p.style.cssText = `left:${rand() * 100}%;top:${-20 - rand() * 160}px;
      width:${size}px;height:${size}px;background:${colors[i % colors.length]};
      animation-duration:${2.2 + rand() * 2.2}s;animation-delay:${rand() * 0.9}s;
      border-radius:${rand() > 0.5 ? '50%' : '3px'}`;
    stage.appendChild(p);
  }
}
