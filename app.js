// ===== CONSTANTS =====
const PLAYER_COLORS = ['#4A90D9', '#E74C3C', '#2ECC71', '#F39C12'];
const PLAYER_LIGHT = ['rgba(74,144,217,0.2)', 'rgba(231,76,60,0.2)', 'rgba(46,204,113,0.2)', 'rgba(243,156,18,0.2)'];
const BOARD_SIZE = 25;

// Snake path: maps square number (1-25) to {row, col} in 5x5 grid
const GRID_MAP = [];
for (let i = 1; i <= 25; i++) {
  const row = Math.floor((i - 1) / 5);
  let col = (i - 1) % 5;
  if (row % 2 === 1) col = 4 - col; // reverse odd rows
  GRID_MAP[i] = { row, col };
}

// ===== STATE =====
let state = {
  itemLists: [],        // [{name, items: [string]}]
  editingListIndex: -1, // -1 = new list
};

let game = null; // active game state

// ===== DOM REFS =====
const $ = (id) => document.getElementById(id);
const screens = document.querySelectorAll('.screen');

// ===== SCREEN MANAGEMENT =====
function showScreen(id) {
  screens.forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}

// ===== LOCAL STORAGE =====
function saveItemLists() {
  localStorage.setItem('bg_itemLists', JSON.stringify(state.itemLists));
}

function loadItemLists() {
  try {
    const data = localStorage.getItem('bg_itemLists');
    if (data) state.itemLists = JSON.parse(data);
  } catch (e) { /* ignore */ }
}

// ===== ITEM LIST MANAGEMENT =====
function renderListDropdowns() {
  const options = '<option value="">-- Select a list --</option>' +
    state.itemLists.map((l, i) => `<option value="${i}">${l.name} (${l.items.length} items)</option>`).join('');
  $('list-select').innerHTML = options;
  $('game-list-select').innerHTML = options;
  updateListButtons();
  validateStartButton();
}

function updateListButtons() {
  const hasSelection = $('list-select').value !== '';
  $('btn-edit-list').disabled = !hasSelection;
  $('btn-delete-list').disabled = !hasSelection;
}

function showListEditor(index) {
  state.editingListIndex = index;
  if (index >= 0) {
    const list = state.itemLists[index];
    $('list-name').value = list.name;
    $('list-items').value = list.items.join('\n');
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
  const items = $('list-items').value.split('\n').filter(l => l.trim());
  const count = items.length;
  $('list-item-count').textContent = `${count} item${count !== 1 ? 's' : ''}${count < 25 ? ' (need at least 25)' : ''}`;
}

function saveList() {
  const name = $('list-name').value.trim();
  const items = $('list-items').value.split('\n').map(l => l.trim()).filter(Boolean);
  if (!name) { alert('Please enter a list name.'); return; }
  if (items.length < 25) { alert('You need at least 25 items.'); return; }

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
  document.querySelectorAll('.player-count-btn').forEach(b => {
    b.classList.toggle('selected', parseInt(b.dataset.count) === count);
  });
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
      <div class="player-color-dot" style="background:${PLAYER_COLORS[i]}"></div>
      <input class="input player-name-input" placeholder="Player ${i + 1}" data-index="${i}" />
    `;
    area.appendChild(row);
  }
}

function validateStartButton() {
  const hasList = $('game-list-select').value !== '';
  const hasPlayers = selectedPlayerCount >= 2;
  $('btn-start-game').disabled = !(hasList && hasPlayers);
}

// ===== DICE =====
function rollDiceAnimated(diceEl) {
  return new Promise(resolve => {
    diceEl.classList.add('rolling');
    let count = 0;
    const interval = setInterval(() => {
      diceEl.textContent = Math.ceil(Math.random() * 6);
      count++;
      if (count > 10) {
        clearInterval(interval);
        diceEl.classList.remove('rolling');
        const result = Math.ceil(Math.random() * 6);
        diceEl.textContent = result;
        resolve(result);
      }
    }, 60);
  });
}

// ===== START GAME =====
function startGame() {
  const listIdx = parseInt($('game-list-select').value);
  const allItems = [...state.itemLists[listIdx].items];

  // Shuffle and pick 25
  for (let i = allItems.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allItems[i], allItems[j]] = [allItems[j], allItems[i]];
  }
  const selectedItems = allItems.slice(0, 25);

  // Build players
  const players = [];
  for (let i = 0; i < selectedPlayerCount; i++) {
    const nameInput = document.querySelector(`.player-name-input[data-index="${i}"]`);
    const name = nameInput.value.trim() || `Player ${i + 1}`;
    players.push({
      name,
      color: PLAYER_COLORS[i],
      lightColor: PLAYER_LIGHT[i],
      position: 0, // 0 = off-board before square 1
      passed: false,
    });
  }

  // Build board
  const board = selectedItems.map((item, i) => ({
    num: i + 1,
    item,
    status: 'empty',    // empty | marked | eliminated | permanent
    markedBy: -1,        // player index
  }));

  game = {
    phase: 'diceOrder',
    players,
    board,
    round1Order: [],
    round2Order: [],
    currentPlayerIndex: 0,
    turn: {
      rollsLeft: 2,
      pendingActions: [],
      firstChoice: null,
    },
    roundEndTriggered: false,
    playersHadFinalTurn: new Set(),
    triggerPlayerIndex: -1,
    awaitingAction: false,
    diceOrderRolls: {},
    diceOrderDone: false,
  };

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
        <div class="player-color-dot" style="background:${p.color}"></div>
        <span>${p.name}</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="roll-result" id="dice-order-val-${i}">${rolled ? game.diceOrderRolls[i] : '?'}</div>
        ${rolled ? '' : `<button class="btn btn-sm" id="dice-order-btn-${i}">Roll</button>`}
      </div>
    `;
    area.appendChild(row);
  });

  // Attach roll handlers
  game.players.forEach((p, i) => {
    const btn = $(`dice-order-btn-${i}`);
    if (btn) {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const valEl = $(`dice-order-val-${i}`);
        valEl.classList.add('rolling');
        let count = 0;
        const result = await new Promise(resolve => {
          const interval = setInterval(() => {
            valEl.textContent = Math.ceil(Math.random() * 6);
            count++;
            if (count > 10) {
              clearInterval(interval);
              valEl.classList.remove('rolling');
              const r = Math.ceil(Math.random() * 6);
              valEl.textContent = r;
              resolve(r);
            }
          }, 60);
        });
        game.diceOrderRolls[i] = result;
        btn.remove();
        checkAllDiceOrderRolled();
      });
    }
  });
}

function checkAllDiceOrderRolled() {
  if (Object.keys(game.diceOrderRolls).length === game.players.length) {
    // Determine order: highest first, break ties randomly
    const entries = game.players.map((p, i) => ({ index: i, roll: game.diceOrderRolls[i], tieBreaker: Math.random() }));
    entries.sort((a, b) => b.roll - a.roll || b.tieBreaker - a.tieBreaker);
    game.round1Order = entries.map(e => e.index);
    game.round2Order = [...game.round1Order].reverse();

    // Show order
    const area = $('dice-order-area');
    const orderDiv = document.createElement('div');
    orderDiv.className = 'card';
    orderDiv.innerHTML = '<h2>Turn Order</h2>' +
      game.round1Order.map((pi, rank) => {
        const p = game.players[pi];
        return `<div class="player-name-row">
          <strong>${rank + 1}.</strong>
          <div class="player-color-dot" style="background:${p.color}"></div>
          <span>${p.name} (rolled ${game.diceOrderRolls[pi]})</span>
        </div>`;
      }).join('');
    area.appendChild(orderDiv);

    $('btn-start-round1').classList.remove('hidden');
  }
}

// ===== BOARD RENDERING =====
function renderBoard() {
  const boardEl = $('board');
  boardEl.innerHTML = '';

  // Create a 5x5 grid. We need to place squares by grid position.
  // Build cells in row-major order (row 0 col 0, row 0 col 1, ...)
  const cells = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      cells.push({ row, col });
    }
  }

  // Map square numbers to cells
  const squareAtCell = {};
  for (let n = 1; n <= 25; n++) {
    const pos = GRID_MAP[n];
    squareAtCell[`${pos.row}-${pos.col}`] = n;
  }

  cells.forEach(({ row, col }) => {
    const sqNum = squareAtCell[`${row}-${col}`];
    const sq = game.board[sqNum - 1];
    const div = document.createElement('div');
    div.className = 'square';
    div.id = `sq-${sqNum}`;

    // Status styling
    if (sq.status === 'marked') {
      div.classList.add('marked');
      const playerColor = game.players[sq.markedBy].color;
      div.style.borderColor = playerColor;
      div.style.background = game.players[sq.markedBy].lightColor;
    } else if (sq.status === 'permanent') {
      div.classList.add('permanent');
      const playerColor = game.players[sq.markedBy].color;
      div.style.borderColor = playerColor;
      div.style.background = game.players[sq.markedBy].lightColor;
    } else if (sq.status === 'eliminated') {
      div.classList.add('eliminated');
    }

    // Content
    div.innerHTML = `
      <span class="sq-num">${sqNum}</span>
      <span class="sq-item">${sq.item}</span>
      <div class="pawns"></div>
    `;

    // Add pawns
    const pawnsDiv = div.querySelector('.pawns');
    game.players.forEach((p, pi) => {
      if (p.position === sqNum) {
        const dot = document.createElement('div');
        dot.className = 'pawn-dot';
        dot.style.background = p.color;
        pawnsDiv.appendChild(dot);
      }
    });

    boardEl.appendChild(div);
  });
}

// ===== GAME HEADER =====
function updateGameHeader() {
  const roundText = game.phase === 'round1' ? 'Round 1 — Forward' : 'Round 2 — Backward';
  $('round-indicator').textContent = roundText;
  const p = game.players[game.currentPlayerIndex];
  $('current-player-bar').innerHTML = `<span style="color:${p.color}">${p.name}</span>'s turn — Rolls left: ${game.turn.rollsLeft}`;
}

// ===== ROUND 1 =====
function startRound1() {
  game.phase = 'round1';
  game.currentPlayerIndex = game.round1Order[0];
  game.roundEndTriggered = false;
  game.playersHadFinalTurn = new Set();
  game.triggerPlayerIndex = -1;

  // Reset positions
  game.players.forEach(p => { p.position = 0; p.passed = false; });

  startTurn();
  showScreen('screen-game');
}

function startTurn() {
  game.turn = {
    rollsLeft: 2,
    pendingActions: ['mark', 'eliminate'],
    firstChoice: null,
  };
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

// ===== ROLL HANDLER =====
async function handleRoll() {
  if (game.awaitingAction) return;
  $('btn-roll').disabled = true;

  const diceEl = $('dice');
  const result = await rollDiceAnimated(diceEl);

  const player = game.players[game.currentPlayerIndex];
  const direction = game.phase === 'round1' ? 1 : -1;
  player.position += result * direction;

  game.turn.rollsLeft--;
  updateGameHeader();

  // Check if passed
  if ((game.phase === 'round1' && player.position > 25) ||
      (game.phase === 'round2' && player.position < 1)) {
    player.passed = true;
    renderBoard();
    showMessage(`${player.name} has passed the board!`);

    if (!game.roundEndTriggered) {
      game.roundEndTriggered = true;
      game.triggerPlayerIndex = game.currentPlayerIndex;
    }

    // Skip remaining rolls and go to next player
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => {
      hideAllActions();
      advanceToNextPlayer();
    };
    return;
  }

  renderBoard();
  highlightSquare(player.position);

  if (game.phase === 'round1') {
    handleRound1Landing(player.position);
  } else {
    handleRound2Landing(player.position);
  }
}

function highlightSquare(sqNum) {
  const el = $(`sq-${sqNum}`);
  if (el) {
    el.classList.remove('highlight');
    void el.offsetWidth; // trigger reflow
    el.classList.add('highlight');
  }
}

// ===== ROUND 1 LANDING =====
function handleRound1Landing(sqNum) {
  const sq = game.board[sqNum - 1];
  const player = game.players[game.currentPlayerIndex];

  if (sq.status === 'empty') {
    if (game.turn.pendingActions.length === 2 && game.turn.firstChoice === null) {
      // First empty square this turn: player chooses
      showMessage(`Landed on square ${sqNum}: "${sq.item}". Choose an action:`);
      $('action-area').classList.remove('hidden');
      $('action-prompt').textContent = `"${sq.item}"`;
      game.awaitingAction = true;

      $('btn-mark').onclick = () => {
        applyAction(sqNum, 'mark');
        game.turn.firstChoice = 'mark';
        game.turn.pendingActions = ['eliminate'];
        afterRound1Action();
      };
      $('btn-eliminate').onclick = () => {
        applyAction(sqNum, 'eliminate');
        game.turn.firstChoice = 'eliminate';
        game.turn.pendingActions = ['mark'];
        afterRound1Action();
      };
    } else if (game.turn.pendingActions.length === 1) {
      // Second empty square or deferred with one left: auto-apply
      const action = game.turn.pendingActions[0];
      applyAction(sqNum, action);
      game.turn.pendingActions = [];
      showMessage(`Auto-applied "${action}" to square ${sqNum}: "${sq.item}"`);
      renderBoard();
      afterRound1Action();
    } else if (game.turn.pendingActions.length === 2 && game.turn.firstChoice !== null) {
      // Both deferred and landed on empty: choose
      showMessage(`Landed on square ${sqNum}: "${sq.item}". Choose an action:`);
      $('action-area').classList.remove('hidden');
      $('action-prompt').textContent = `"${sq.item}"`;
      game.awaitingAction = true;

      $('btn-mark').onclick = () => {
        applyAction(sqNum, 'mark');
        game.turn.pendingActions = ['eliminate'];
        afterRound1Action();
      };
      $('btn-eliminate').onclick = () => {
        applyAction(sqNum, 'eliminate');
        game.turn.pendingActions = ['mark'];
        afterRound1Action();
      };
    }
  } else {
    // Already marked or eliminated: keep actions for next square
    showMessage(`Square ${sqNum} is already ${sq.status}. Options kept for next roll.`);
    afterRound1Action();
  }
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

function afterRound1Action() {
  game.awaitingAction = false;
  hideAllActions();

  if (game.turn.rollsLeft > 0) {
    $('btn-roll').classList.remove('hidden');
    $('btn-roll').disabled = false;
  } else {
    // Turn over
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => {
      hideAllActions();
      advanceToNextPlayer();
    };
  }
}

// ===== ROUND 2 LANDING =====
function handleRound2Landing(sqNum) {
  const sq = game.board[sqNum - 1];
  const player = game.players[game.currentPlayerIndex];
  const pi = game.currentPlayerIndex;

  if (sq.status === 'marked' && sq.markedBy === pi) {
    // Your own mark: make permanent
    sq.status = 'permanent';
    renderBoard();
    showMessage(`Your mark on square ${sqNum} is now permanent! "${sq.item}"`);
    afterRound2Action();
  } else if (sq.status === 'marked' && sq.markedBy !== pi) {
    // Opponent's mark: dilemma
    const ownerName = game.players[sq.markedBy].name;
    showMessage(`Landed on ${ownerName}'s mark: "${sq.item}"`);

    // Check if player has non-permanent marks to lose
    const myNonPermMarks = game.board.filter(s => s.status === 'marked' && s.markedBy === pi);

    if (myNonPermMarks.length === 0) {
      // Must make permanent for opponent
      sq.status = 'permanent';
      renderBoard();
      showMessage(`No marks to lose. Made permanent for ${ownerName}: "${sq.item}"`);
      afterRound2Action();
    } else {
      // Show choice
      $('r2-choice-area').classList.remove('hidden');
      $('r2-prompt').textContent = `${ownerName}'s square: "${sq.item}". Choose:`;
      game.awaitingAction = true;

      $('btn-r2-perm').onclick = () => {
        sq.status = 'permanent';
        renderBoard();
        showMessage(`Made permanent for ${ownerName}: "${sq.item}"`);
        $('r2-choice-area').classList.add('hidden');
        game.awaitingAction = false;
        afterRound2Action();
      };

      $('btn-r2-lose').onclick = () => {
        $('r2-choice-area').classList.add('hidden');
        // Show picker for which mark to lose
        showR2PickSquare(pi);
      };
    }
  } else {
    // Empty, eliminated, or already permanent
    showMessage(`Square ${sqNum} is ${sq.status}. Nothing happens.`);
    afterRound2Action();
  }
}

function showR2PickSquare(playerIndex) {
  const myMarks = game.board.filter(s => s.status === 'marked' && s.markedBy === playerIndex);
  $('r2-pick-area').classList.remove('hidden');
  const container = $('r2-pick-squares');
  container.innerHTML = '';

  myMarks.forEach(sq => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm btn-secondary';
    btn.textContent = `#${sq.num}: ${sq.item}`;
    btn.onclick = () => {
      sq.status = 'eliminated';
      sq.markedBy = -1;
      renderBoard();
      $('r2-pick-area').classList.add('hidden');
      game.awaitingAction = false;
      showMessage(`Eliminated your mark on square ${sq.num}: "${sq.item}"`);
      afterRound2Action();
    };
    container.appendChild(btn);
  });
}

function afterRound2Action() {
  game.awaitingAction = false;
  hideAllActions();

  if (game.turn.rollsLeft > 0) {
    $('btn-roll').classList.remove('hidden');
    $('btn-roll').disabled = false;
  } else {
    $('btn-continue').classList.remove('hidden');
    $('btn-continue').onclick = () => {
      hideAllActions();
      advanceToNextPlayer();
    };
  }
}

// ===== PLAYER ADVANCEMENT =====
function advanceToNextPlayer() {
  const order = game.phase === 'round1' ? game.round1Order : game.round2Order;
  const currentIdx = order.indexOf(game.currentPlayerIndex);

  // If round end was triggered, mark this player as having had final turn
  if (game.roundEndTriggered && game.currentPlayerIndex !== game.triggerPlayerIndex) {
    game.playersHadFinalTurn.add(game.currentPlayerIndex);
  }

  // Find next player who hasn't passed and (if round ending) hasn't had final turn
  let nextOrderIdx = (currentIdx + 1) % order.length;
  let loopCount = 0;

  while (loopCount < order.length) {
    const nextPi = order[nextOrderIdx];

    if (!game.players[nextPi].passed) {
      if (game.roundEndTriggered) {
        // The trigger player already passed. Others get one last turn.
        if (nextPi === game.triggerPlayerIndex || game.playersHadFinalTurn.has(nextPi)) {
          // Skip: already had final turn or is the trigger
          nextOrderIdx = (nextOrderIdx + 1) % order.length;
          loopCount++;
          continue;
        }
      }
      // This player can play
      game.currentPlayerIndex = nextPi;
      startTurn();
      return;
    }

    nextOrderIdx = (nextOrderIdx + 1) % order.length;
    loopCount++;
  }

  // No more players can play: end the round
  endRound();
}

function endRound() {
  if (game.phase === 'round1') {
    startRound2();
  } else {
    showResults();
  }
}

// ===== ROUND 2 =====
function startRound2() {
  game.phase = 'round2';
  game.currentPlayerIndex = game.round2Order[0];
  game.roundEndTriggered = false;
  game.playersHadFinalTurn = new Set();
  game.triggerPlayerIndex = -1;

  // Reset positions: start from position 26 (past square 25)
  game.players.forEach(p => { p.position = 26; p.passed = false; });

  startTurn();
  showScreen('screen-game');
}

// ===== RESULTS =====
function showResults() {
  game.phase = 'results';
  showScreen('screen-results');

  const area = $('results-area');
  area.innerHTML = '';

  game.players.forEach((player, pi) => {
    const permSquares = game.board.filter(s => s.status === 'permanent' && s.markedBy === pi)
      .sort((a, b) => a.num - b.num);

    const div = document.createElement('div');
    div.className = 'result-player';
    div.style.borderLeft = `4px solid ${player.color}`;

    let html = `<h3><div class="player-color-dot" style="background:${player.color}"></div>${player.name} — ${permSquares.length} items</h3>`;

    if (permSquares.length === 0) {
      html += '<p style="color:var(--text-secondary)">No items won.</p>';
    } else {
      permSquares.forEach((sq, idx) => {
        const othersOptions = game.players
          .filter((_, i) => i !== pi)
          .map((p, i) => {
            const realIndex = game.players.indexOf(p);
            return `<option value="${realIndex}">${p.name}</option>`;
          })
          .join('');

        html += `
          <div class="result-item">
            <div class="item-name">${idx + 1}. ${sq.item} <span class="hint">(square ${sq.num})</span></div>
            <div class="direction-row">
              <button class="dir-btn" data-sq="${sq.num}" data-dir="give" onclick="toggleDir(this)">Give</button>
              <button class="dir-btn" data-sq="${sq.num}" data-dir="receive" onclick="toggleDir(this)">Receive</button>
              <select class="target-select" data-sq="${sq.num}">
                <option value="">Target...</option>
                ${othersOptions}
              </select>
            </div>
          </div>
        `;
      });
    }

    div.innerHTML = html;
    area.appendChild(div);
  });
}

function toggleDir(btn) {
  const sqNum = btn.dataset.sq;
  // Deselect siblings
  document.querySelectorAll(`.dir-btn[data-sq="${sqNum}"]`).forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
}

// ===== EVENT LISTENERS =====
function init() {
  loadItemLists();
  renderListDropdowns();

  // List management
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

  // Game setup
  $('game-list-select').addEventListener('change', validateStartButton);
  document.querySelectorAll('.player-count-btn').forEach(btn => {
    btn.addEventListener('click', () => selectPlayerCount(parseInt(btn.dataset.count)));
  });
  $('btn-start-game').addEventListener('click', startGame);

  // Dice order
  $('btn-start-round1').addEventListener('click', startRound1);

  // Game controls
  $('btn-roll').addEventListener('click', handleRoll);

  // New game from results
  $('btn-new-game').addEventListener('click', () => {
    game = null;
    showScreen('screen-home');
  });
}

init();
