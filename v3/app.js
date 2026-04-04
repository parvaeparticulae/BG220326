// ===== CONSTANTS =====
const PLAYER_COLORS_RAW = ['#7b9fbd', '#c75c6f', '#7bab8a', '#c4956a'];
const PLAYER_LIGHT_RAW = ['rgba(123,159,189,0.15)', 'rgba(199,92,111,0.15)', 'rgba(123,171,138,0.15)', 'rgba(196,149,106,0.15)'];

// Snake path grid mapping
const GRID_MAP = [];
for (let i = 1; i <= 25; i++) {
  const row = Math.floor((i - 1) / 5);
  let col = (i - 1) % 5;
  if (row % 2 === 1) col = 4 - col;
  GRID_MAP[i] = { row, col };
}

// Wax seal SVG (inline, colored per player)
function sealSVG(color) {
  return `<svg class="seal" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
    <circle cx="20" cy="20" r="14" fill="${color}" opacity="0.85"/>
    <circle cx="20" cy="20" r="10" fill="none" stroke="${color}" stroke-width="1" opacity="0.5"/>
    <circle cx="20" cy="20" r="14" fill="none" stroke="${color}" stroke-width="2"/>
    <path d="M20 8 L22 16 L30 16 L24 21 L26 29 L20 24 L14 29 L16 21 L10 16 L18 16 Z" fill="rgba(0,0,0,0.3)" transform="scale(0.6) translate(13.5,13.5)"/>
    <path d="M20 8 L22 16 L30 16 L24 21 L26 29 L20 24 L14 29 L16 21 L10 16 L18 16 Z" fill="${color}" opacity="0.9" transform="scale(0.55) translate(16,16)"/>
  </svg>`;
}

// ===== STATE =====
let state = { itemLists: [], editingListIndex: -1 };
let game = null;
let assignments = {};

const $ = (id) => document.getElementById(id);

// ===== SCREEN =====
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}

// ===== LOCAL STORAGE =====
function saveItemLists() {
  localStorage.setItem('bg_itemLists', JSON.stringify(state.itemLists));
}
function loadItemLists() {
  try {
    const d = localStorage.getItem('bg_itemLists');
    if (d) state.itemLists = JSON.parse(d);
  } catch (e) {}
}

// ===== ITEM LIST MANAGEMENT =====
function renderListDropdowns() {
  const opts = '<option value="">— choose a list —</option>' +
    state.itemLists.map((l, i) => `<option value="${i}">${l.name} (${l.items.length})</option>`).join('');
  $('list-select').innerHTML = opts;
  $('game-list-select').innerHTML = opts;
  updateListButtons();
  validateStartButton();
}

function updateListButtons() {
  const has = $('list-select').value !== '';
  $('btn-edit-list').disabled = !has;
  $('btn-delete-list').disabled = !has;
}

function showListEditor(index) {
  state.editingListIndex = index;
  if (index >= 0) {
    $('list-name').value = state.itemLists[index].name;
    $('list-items').value = state.itemLists[index].items.join('\n');
  } else {
    $('list-name').value = '';
    $('list-items').value = '';
  }
  $('list-editor').classList.remove('hidden');
  $('list-manager').classList.add('hidden');
  updateItemCount();
}

function hideListEditor() {
  $('list-editor').classList.add('hidden');
  $('list-manager').classList.remove('hidden');
}

function updateItemCount() {
  const count = $('list-items').value.split('\n').filter(l => l.trim()).length;
  $('list-item-count').textContent = `${count} item${count !== 1 ? 's' : ''}${count < 25 ? ' — need at least 25' : ''}`;
}

function saveList() {
  const name = $('list-name').value.trim();
  const items = $('list-items').value.split('\n').map(l => l.trim()).filter(Boolean);
  if (!name) { alert('Please name the collection.'); return; }
  if (items.length < 25) { alert('At least 25 items are required.'); return; }
  if (state.editingListIndex >= 0) {
    state.itemLists[state.editingListIndex] = { name, items };
  } else {
    state.itemLists.push({ name, items });
  }
  saveItemLists();
  hideListEditor();
  renderListDropdowns();
}

function deleteList() {
  const idx = parseInt($('list-select').value);
  if (isNaN(idx)) return;
  if (!confirm(`Delete "${state.itemLists[idx].name}"?`)) return;
  state.itemLists.splice(idx, 1);
  saveItemLists();
  renderListDropdowns();
}

// ===== PLAYER SETUP =====
let selectedPlayerCount = 0;

function selectPlayerCount(count) {
  selectedPlayerCount = count;
  document.querySelectorAll('.player-count-btn').forEach(b =>
    b.classList.toggle('selected', parseInt(b.dataset.count) === count));
  renderPlayerNameInputs();
  validateStartButton();
}

function renderPlayerNameInputs() {
  const area = $('player-names-area');
  area.innerHTML = '';
  for (let i = 0; i < selectedPlayerCount; i++) {
    const row = document.createElement('div');
    row.className = 'player-name-row';
    row.innerHTML = `
      <div class="player-color-dot" style="background:${PLAYER_COLORS_RAW[i]}"></div>
      <input class="input player-name-input" placeholder="Player ${i + 1}" data-index="${i}" />
    `;
    area.appendChild(row);
  }
}

function validateStartButton() {
  $('btn-start-game').disabled = !($('game-list-select').value !== '' && selectedPlayerCount >= 2);
}

// ===== DICE =====
function rollDiceAnimated(el) {
  return new Promise(resolve => {
    el.classList.add('rolling');
    let c = 0;
    const iv = setInterval(() => {
      el.textContent = Math.ceil(Math.random() * 6);
      if (++c > 12) {
        clearInterval(iv);
        el.classList.remove('rolling');
        const r = Math.ceil(Math.random() * 6);
        el.textContent = r;
        resolve(r);
      }
    }, 55);
  });
}

// ===== START GAME =====
function startGame() {
  const listIdx = parseInt($('game-list-select').value);
  const allItems = [...state.itemLists[listIdx].items];
  for (let i = allItems.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allItems[i], allItems[j]] = [allItems[j], allItems[i]];
  }

  const players = [];
  for (let i = 0; i < selectedPlayerCount; i++) {
    const inp = document.querySelector(`.player-name-input[data-index="${i}"]`);
    players.push({
      name: inp.value.trim() || `Player ${i + 1}`,
      colorRaw: PLAYER_COLORS_RAW[i],
      lightColorRaw: PLAYER_LIGHT_RAW[i],
      position: 0,
      passed: false,
    });
  }

  game = {
    phase: 'diceOrder',
    players,
    board: allItems.slice(0, 25).map((item, i) => ({
      num: i + 1, item, status: 'empty', markedBy: -1,
    })),
    round1Order: [],
    round2Order: [],
    currentPlayerIndex: 0,
    turn: { rollsLeft: 2, pendingActions: [], firstChoice: null },
    roundEndTriggered: false,
    playersHadFinalTurn: new Set(),
    triggerPlayerIndex: -1,
    awaitingAction: false,
    diceOrderRolls: {},
  };

  assignments = {};
  showScreen('screen-dice-order');
  renderDiceOrder();
}

// ===== DICE ORDER =====
function renderDiceOrder() {
  const area = $('dice-order-area');
  area.innerHTML = '';
  game.players.forEach((p, i) => {
    const rolled = game.diceOrderRolls[i] !== undefined;
    const row = document.createElement('div');
    row.className = 'dice-order-row';
    row.innerHTML = `
      <div class="player-info">
        <div class="player-color-dot" style="background:${p.colorRaw}"></div>
        <span>${p.name}</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="roll-result" id="dov-${i}">${rolled ? game.diceOrderRolls[i] : '?'}</div>
        ${rolled ? '' : `<button class="btn btn-sm" id="dob-${i}">Cast</button>`}
      </div>
    `;
    area.appendChild(row);
  });

  game.players.forEach((_, i) => {
    const btn = $(`dob-${i}`);
    if (btn) {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const el = $(`dov-${i}`);
        const r = await rollDiceAnimated(el);
        game.diceOrderRolls[i] = r;
        btn.remove();
        checkDiceOrderDone();
      });
    }
  });
}

function checkDiceOrderDone() {
  if (Object.keys(game.diceOrderRolls).length < game.players.length) return;

  const entries = game.players.map((_, i) => ({ i, roll: game.diceOrderRolls[i], tie: Math.random() }));
  entries.sort((a, b) => b.roll - a.roll || b.tie - a.tie);
  game.round1Order = entries.map(e => e.i);
  game.round2Order = [...game.round1Order].reverse();

  const orderDiv = document.createElement('div');
  orderDiv.className = 'order-reveal';
  orderDiv.innerHTML = '<h2>Turn Order</h2>' +
    game.round1Order.map((pi, rank) => `
      <div class="player-name-row">
        <span style="color:var(--gold);font-weight:700;min-width:20px;">${rank + 1}.</span>
        <div class="player-color-dot" style="background:${game.players[pi].colorRaw}"></div>
        <span>${game.players[pi].name}</span>
        <span class="hint" style="margin-left:auto;">${game.diceOrderRolls[pi]}</span>
      </div>
    `).join('');
  $('dice-order-area').appendChild(orderDiv);
  $('btn-start-round1').classList.remove('hidden');
}

// ===== BOARD =====
function renderBoard() {
  const boardEl = $('board');
  boardEl.innerHTML = '';
  const cellMap = {};
  for (let n = 1; n <= 25; n++) {
    const p = GRID_MAP[n];
    cellMap[`${p.row}-${p.col}`] = n;
  }

  // Determine which squares have pawns (for landed highlight)
  const currentPlayerPos = game.players[game.currentPlayerIndex].position;

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const sqNum = cellMap[`${r}-${c}`];
      const sq = game.board[sqNum - 1];
      const div = document.createElement('div');
      div.className = 'square';
      div.id = `sq-${sqNum}`;

      // Is current player on this square?
      if (currentPlayerPos === sqNum) {
        div.classList.add('landed');
      }

      if (sq.status === 'marked') {
        div.classList.add('marked');
        div.style.borderColor = game.players[sq.markedBy].colorRaw;
        div.style.background = game.players[sq.markedBy].lightColorRaw;
      } else if (sq.status === 'permanent') {
        div.classList.add('permanent');
        div.style.borderColor = game.players[sq.markedBy].colorRaw;
        div.style.background = game.players[sq.markedBy].lightColorRaw;
      } else if (sq.status === 'eliminated') {
        div.classList.add('eliminated');
      }

      // Build inner content
      let sealHTML = '';
      if (sq.status === 'permanent') {
        sealHTML = sealSVG(game.players[sq.markedBy].colorRaw);
      }

      div.innerHTML = `
        ${sealHTML}
        <span class="sq-num">${sqNum}</span>
        <span class="sq-item">${sq.item}</span>
        <div class="pawns"></div>
      `;

      const pawns = div.querySelector('.pawns');
      game.players.forEach(p => {
        if (p.position === sqNum) {
          const dot = document.createElement('span');
          dot.className = 'pawn-dot';
          dot.style.color = p.colorRaw;
          dot.textContent = '\u265E';
          pawns.appendChild(dot);
        }
      });

      boardEl.appendChild(div);
    }
  }
}

function highlightSquare(n) {
  const el = $(`sq-${n}`);
  if (!el) return;
  el.classList.remove('highlight');
  void el.offsetWidth;
  el.classList.add('highlight');
}

// ===== GAME HEADER =====
function updateGameHeader() {
  $('round-indicator').textContent = game.phase === 'round1' ? 'Round One — Forward' : 'Round Two — Backward';
  const p = game.players[game.currentPlayerIndex];
  $('current-player-bar').innerHTML = `<span style="color:${p.colorRaw}">${p.name}</span> — ${game.turn.rollsLeft} roll${game.turn.rollsLeft !== 1 ? 's' : ''} remaining`;
}

// ===== TURN MANAGEMENT =====
function startTurn() {
  game.turn = { rollsLeft: 2, pendingActions: ['mark', 'eliminate'], firstChoice: null };
  game.awaitingAction = false;
  updateGameHeader();
  renderBoard();
  showMessage('');
  hideAllActions();
  $('btn-roll').classList.remove('hidden');
  $('btn-roll').disabled = false;
}

function hideAllActions() {
  $('action-area').classList.add('hidden');
  $('r2-choice-area').classList.add('hidden');
  $('r2-pick-area').classList.add('hidden');
  $('btn-continue').classList.add('hidden');
}

function showMessage(msg) {
  $('message-area').textContent = msg;
}

// ===== ROUND 1 =====
function startRound1() {
  game.phase = 'round1';
  game.currentPlayerIndex = game.round1Order[0];
  game.roundEndTriggered = false;
  game.playersHadFinalTurn = new Set();
  game.triggerPlayerIndex = -1;
  game.players.forEach(p => { p.position = 0; p.passed = false; });
  showScreen('screen-game');
  startTurn();
}

async function handleRoll() {
  if (game.awaitingAction) return;
  $('btn-roll').disabled = true;

  const result = await rollDiceAnimated($('dice'));
  const player = game.players[game.currentPlayerIndex];
  const dir = game.phase === 'round1' ? 1 : -1;
  player.position += result * dir;
  game.turn.rollsLeft--;
  updateGameHeader();

  if ((game.phase === 'round1' && player.position > 25) ||
      (game.phase === 'round2' && player.position < 1)) {
    player.passed = true;
    renderBoard();
    showMessage(`${player.name} has passed beyond the board.`);
    if (!game.roundEndTriggered) {
      game.roundEndTriggered = true;
      game.triggerPlayerIndex = game.currentPlayerIndex;
    }
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => { hideAllActions(); advanceToNextPlayer(); };
    return;
  }

  renderBoard();
  highlightSquare(player.position);

  if (game.phase === 'round1') handleR1Landing(player.position);
  else handleR2Landing(player.position);
}

function handleR1Landing(sqNum) {
  const sq = game.board[sqNum - 1];
  if (sq.status === 'empty') {
    if (game.turn.pendingActions.length === 2 && game.turn.firstChoice === null) {
      promptR1Choice(sqNum);
    } else if (game.turn.pendingActions.length === 1) {
      const action = game.turn.pendingActions[0];
      applyAction(sqNum, action);
      game.turn.pendingActions = [];
      showMessage(`${action === 'mark' ? 'Claimed' : 'Forsaken'}: "${sq.item}"`);
      afterR1Action();
    } else if (game.turn.pendingActions.length === 2) {
      promptR1Choice(sqNum);
    }
  } else {
    showMessage(`Square ${sqNum} is already ${sq.status === 'marked' ? 'claimed' : sq.status}. Your options carry forward.`);
    afterR1Action();
  }
}

function promptR1Choice(sqNum) {
  const sq = game.board[sqNum - 1];
  showMessage('');
  $('action-area').classList.remove('hidden');
  $('action-prompt').textContent = `"${sq.item}"`;
  game.awaitingAction = true;

  $('btn-mark').onclick = () => {
    applyAction(sqNum, 'mark');
    game.turn.firstChoice = 'mark';
    game.turn.pendingActions = ['eliminate'];
    afterR1Action();
  };
  $('btn-eliminate').onclick = () => {
    applyAction(sqNum, 'eliminate');
    game.turn.firstChoice = 'eliminate';
    game.turn.pendingActions = ['mark'];
    afterR1Action();
  };
}

function applyAction(sqNum, action) {
  const sq = game.board[sqNum - 1];
  if (action === 'mark') {
    sq.status = 'marked';
    sq.markedBy = game.currentPlayerIndex;
  } else {
    sq.status = 'eliminated';
    sq.markedBy = -1;
  }
  renderBoard();
}

function afterR1Action() {
  game.awaitingAction = false;
  hideAllActions();
  if (game.turn.rollsLeft > 0) {
    $('btn-roll').classList.remove('hidden');
    $('btn-roll').disabled = false;
  } else {
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => { hideAllActions(); advanceToNextPlayer(); };
  }
}

// ===== ROUND 2 =====
function startRound2() {
  game.phase = 'round2';
  game.currentPlayerIndex = game.round2Order[0];
  game.roundEndTriggered = false;
  game.playersHadFinalTurn = new Set();
  game.triggerPlayerIndex = -1;
  game.players.forEach(p => { p.position = 26; p.passed = false; });
  showScreen('screen-game');
  startTurn();
}

function handleR2Landing(sqNum) {
  const sq = game.board[sqNum - 1];
  const pi = game.currentPlayerIndex;

  if (sq.status === 'marked' && sq.markedBy === pi) {
    sq.status = 'permanent';
    renderBoard();
    showMessage(`Your claim on "${sq.item}" is now eternal.`);
    afterR2Action();
  } else if (sq.status === 'marked' && sq.markedBy !== pi) {
    const owner = game.players[sq.markedBy].name;
    const myMarks = game.board.filter(s => s.status === 'marked' && s.markedBy === pi);

    if (myMarks.length === 0) {
      sq.status = 'permanent';
      renderBoard();
      showMessage(`Nothing to sacrifice. "${sq.item}" becomes eternal for ${owner}.`);
      afterR2Action();
    } else {
      $('r2-choice-area').classList.remove('hidden');
      $('r2-prompt').textContent = `You've entered ${owner}'s domain: "${sq.item}"`;
      game.awaitingAction = true;

      $('btn-r2-perm').onclick = () => {
        sq.status = 'permanent';
        renderBoard();
        showMessage(`"${sq.item}" is now eternal for ${owner}.`);
        $('r2-choice-area').classList.add('hidden');
        game.awaitingAction = false;
        afterR2Action();
      };
      $('btn-r2-lose').onclick = () => {
        $('r2-choice-area').classList.add('hidden');
        showR2Pick(pi);
      };
    }
  } else {
    const statusText = sq.status === 'permanent' ? 'already eternal' : sq.status === 'eliminated' ? 'forsaken' : 'unclaimed';
    showMessage(`Square ${sqNum} is ${statusText}. Nothing stirs.`);
    afterR2Action();
  }
}

function showR2Pick(pi) {
  const myMarks = game.board.filter(s => s.status === 'marked' && s.markedBy === pi);
  $('r2-pick-area').classList.remove('hidden');
  const container = $('r2-pick-squares');
  container.innerHTML = '';

  myMarks.forEach(sq => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm btn-dark';
    btn.textContent = `#${sq.num}: ${sq.item}`;
    btn.onclick = () => {
      sq.status = 'eliminated';
      sq.markedBy = -1;
      renderBoard();
      $('r2-pick-area').classList.add('hidden');
      game.awaitingAction = false;
      showMessage(`You relinquished "${sq.item}".`);
      afterR2Action();
    };
    container.appendChild(btn);
  });
}

function afterR2Action() {
  game.awaitingAction = false;
  hideAllActions();
  if (game.turn.rollsLeft > 0) {
    $('btn-roll').classList.remove('hidden');
    $('btn-roll').disabled = false;
  } else {
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => { hideAllActions(); advanceToNextPlayer(); };
  }
}

// ===== PLAYER ADVANCEMENT =====
function advanceToNextPlayer() {
  const order = game.phase === 'round1' ? game.round1Order : game.round2Order;
  const curIdx = order.indexOf(game.currentPlayerIndex);

  if (game.roundEndTriggered && game.currentPlayerIndex !== game.triggerPlayerIndex) {
    game.playersHadFinalTurn.add(game.currentPlayerIndex);
  }

  let nextIdx = (curIdx + 1) % order.length;
  let loops = 0;

  while (loops < order.length) {
    const npi = order[nextIdx];
    if (!game.players[npi].passed) {
      if (game.roundEndTriggered) {
        if (npi === game.triggerPlayerIndex || game.playersHadFinalTurn.has(npi)) {
          nextIdx = (nextIdx + 1) % order.length;
          loops++;
          continue;
        }
      }
      game.currentPlayerIndex = npi;
      startTurn();
      return;
    }
    nextIdx = (nextIdx + 1) % order.length;
    loops++;
  }

  endRound();
}

function endRound() {
  if (game.phase === 'round1') startRound2();
  else startAssignmentPhase();
}

// ===== ASSIGNMENT PHASE =====
let assignQueue = [];
let assignIndex = 0;

function startAssignmentPhase() {
  game.phase = 'assign';
  assignments = {};

  assignQueue = [];
  game.players.forEach((p, pi) => {
    const perms = game.board.filter(s => s.status === 'permanent' && s.markedBy === pi);
    if (perms.length > 0) assignQueue.push(pi);
    assignments[pi] = perms.map(s => ({
      sqNum: s.num,
      item: s.item,
      direction: null,
      targets: [], // array of player indices (up to 3)
    }));
  });

  assignIndex = 0;

  if (assignQueue.length === 0) {
    showFinalResults();
    return;
  }

  showHandoff(assignQueue[0]);
}

function showHandoff(pi) {
  const p = game.players[pi];
  $('handoff-player-name').textContent = p.name;
  $('handoff-player-name').style.background = `linear-gradient(135deg, ${p.colorRaw} 0%, var(--gold) 100%)`;
  $('handoff-player-name').style.webkitBackgroundClip = 'text';
  $('handoff-player-name').style.webkitTextFillColor = 'transparent';
  $('handoff-player-name').style.backgroundClip = 'text';

  $('btn-reveal').onclick = () => showAssignScreen(pi);
  showScreen('screen-assign-handoff');
}

function showAssignScreen(pi) {
  const p = game.players[pi];
  $('assign-title').textContent = `${p.name}'s Desires`;
  $('assign-title').style.background = `linear-gradient(135deg, ${p.colorRaw} 0%, var(--gold) 100%)`;
  $('assign-title').style.webkitBackgroundClip = 'text';
  $('assign-title').style.webkitTextFillColor = 'transparent';
  $('assign-title').style.backgroundClip = 'text';

  const area = $('assign-items');
  area.innerHTML = '';

  const items = assignments[pi];
  const others = game.players.filter((_, i) => i !== pi);

  items.forEach((entry, idx) => {
    const card = document.createElement('div');
    card.className = 'assign-card';

    // Build target toggle buttons
    const targetBtns = others.map(op => {
      const ri = game.players.indexOf(op);
      return `<button class="target-btn" data-idx="${idx}" data-target="${ri}">
        <span class="target-dot" style="background:${op.colorRaw}"></span>${op.name}
      </button>`;
    }).join('');

    card.innerHTML = `
      <div class="item-name">${entry.item}</div>
      <div class="item-sq">Square ${entry.sqNum}</div>
      <div class="direction-row">
        <button class="dir-btn" data-idx="${idx}" data-dir="give">Give</button>
        <button class="dir-btn" data-idx="${idx}" data-dir="receive">Receive</button>
      </div>
      <div class="targets-label">With whom? <span class="hint">(up to 3)</span></div>
      <div class="targets-row">${targetBtns}</div>
      <div class="target-limit-msg hidden" id="limit-msg-${idx}">Maximum 3 players selected.</div>
    `;
    area.appendChild(card);
  });

  // Direction button handlers
  area.querySelectorAll('.dir-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx);
      area.querySelectorAll(`.dir-btn[data-idx="${idx}"]`).forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      items[idx].direction = btn.dataset.dir;
    });
  });

  // Target toggle button handlers (up to 3)
  area.querySelectorAll('.target-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx);
      const targetIdx = parseInt(btn.dataset.target);
      const entry = items[idx];
      const limitMsg = $(`limit-msg-${idx}`);

      if (btn.classList.contains('selected')) {
        // Deselect
        btn.classList.remove('selected');
        entry.targets = entry.targets.filter(t => t !== targetIdx);
        if (limitMsg) limitMsg.classList.add('hidden');
      } else {
        // Select (if under limit)
        if (entry.targets.length >= 3) {
          if (limitMsg) limitMsg.classList.remove('hidden');
          return;
        }
        btn.classList.add('selected');
        entry.targets.push(targetIdx);
        if (limitMsg) limitMsg.classList.add('hidden');
      }
    });
  });

  $('btn-assign-done').onclick = () => {
    assignIndex++;
    if (assignIndex < assignQueue.length) {
      showHandoff(assignQueue[assignIndex]);
    } else {
      showFinalResults();
    }
  };

  showScreen('screen-assign');
}

// ===== FINAL RESULTS =====
function showFinalResults() {
  game.phase = 'results';
  showScreen('screen-results');

  const area = $('results-area');
  area.innerHTML = '';

  game.players.forEach((player, pi) => {
    const items = assignments[pi] || [];
    const div = document.createElement('div');
    div.className = 'result-player';
    div.style.borderLeftColor = player.colorRaw;

    let html = `<h3>
      <div class="player-color-dot" style="background:${player.colorRaw}"></div>
      ${player.name}
      <span class="count-badge">${items.length} desire${items.length !== 1 ? 's' : ''}</span>
    </h3>`;

    if (items.length === 0) {
      html += '<p class="no-items">No desires were claimed.</p>';
    } else {
      items.forEach(entry => {
        let detail = '';
        if (entry.direction) {
          detail = entry.direction === 'give' ? 'Gives' : 'Receives';
        }

        let targetsHtml = '';
        if (entry.targets.length > 0) {
          const names = entry.targets.map(ti => game.players[ti].name);
          if (entry.direction === 'give') {
            targetsHtml = `${player.name} gives to ${names.join(', ')}`;
          } else if (entry.direction === 'receive') {
            targetsHtml = `${player.name} receives from ${names.join(', ')}`;
          } else {
            targetsHtml = `With: ${names.join(', ')}`;
          }
        }

        html += `
          <div class="result-entry">
            <div class="entry-item">${entry.item}</div>
            ${detail && !targetsHtml ? `<div class="entry-detail">${detail}</div>` : ''}
            ${targetsHtml ? `<div class="entry-targets">${targetsHtml}</div>` : ''}
          </div>
        `;
      });
    }

    div.innerHTML = html;
    area.appendChild(div);
  });
}

// ===== INIT =====
function init() {
  loadItemLists();
  renderListDropdowns();

  $('btn-new-list').addEventListener('click', () => showListEditor(-1));
  $('btn-edit-list').addEventListener('click', () => {
    const idx = parseInt($('list-select').value);
    if (!isNaN(idx)) showListEditor(idx);
  });
  $('btn-delete-list').addEventListener('click', deleteList);
  $('btn-save-list').addEventListener('click', saveList);
  $('btn-cancel-list').addEventListener('click', hideListEditor);
  $('list-select').addEventListener('change', updateListButtons);
  $('list-items').addEventListener('input', updateItemCount);
  $('game-list-select').addEventListener('change', validateStartButton);

  document.querySelectorAll('.player-count-btn').forEach(btn =>
    btn.addEventListener('click', () => selectPlayerCount(parseInt(btn.dataset.count))));

  $('btn-start-game').addEventListener('click', startGame);
  $('btn-start-round1').addEventListener('click', startRound1);
  $('btn-roll').addEventListener('click', handleRoll);
  $('btn-new-game').addEventListener('click', () => { game = null; showScreen('screen-home'); });
}

init();
