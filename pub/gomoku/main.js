const BOARD_SIZE = 15;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const CELL_SIZE = 40;
const PADDING = 20;

const boardEl = document.getElementById('board');
const ctx = boardEl.getContext('2d');
const modeSelect = document.getElementById('modeSelect');
const restartBtn = document.getElementById('restartBtn');
const undoBtn = document.getElementById('undoBtn');
const statusText = document.getElementById('statusText');
const invitePanel = document.getElementById('invitePanel');
const roomCodeEl = document.getElementById('roomCode');
const createRoomBtn = document.getElementById('createRoomBtn');
const copyInviteBtn = document.getElementById('copyInviteBtn');
const joinRoomBtn = document.getElementById('joinRoomBtn');

let board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
let currentPlayer = BLACK;
let history = [];
let gameOver = false;
let mode = modeSelect.value;
let roomCode = '';
let channel = null;

function drawBoard() {
  ctx.clearRect(0, 0, boardEl.width, boardEl.height);
  for (let i = 0; i < BOARD_SIZE; i++) {
    const pos = PADDING + i * CELL_SIZE;
    ctx.strokeStyle = '#4f3b22';
    ctx.beginPath();
    ctx.moveTo(PADDING, pos);
    ctx.lineTo(PADDING + CELL_SIZE * (BOARD_SIZE - 1), pos);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pos, PADDING);
    ctx.lineTo(pos, PADDING + CELL_SIZE * (BOARD_SIZE - 1));
    ctx.stroke();
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== EMPTY) {
        drawStone(r, c, board[r][c]);
      }
    }
  }
}

function drawStone(r, c, color) {
  const x = PADDING + c * CELL_SIZE;
  const y = PADDING + r * CELL_SIZE;
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fillStyle = color === BLACK ? '#111' : '#f5f5f5';
  ctx.fill();
  ctx.strokeStyle = '#666';
  ctx.stroke();
}

function getCellFromEvent(e) {
  const rect = boardEl.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const c = Math.round((x - PADDING) / CELL_SIZE);
  const r = Math.round((y - PADDING) / CELL_SIZE);
  if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return null;
  return [r, c];
}

function makeMove(r, c, player, sync = true) {
  if (gameOver || board[r][c] !== EMPTY) return false;
  board[r][c] = player;
  history.push({ r, c, player });
  if (checkWin(r, c, player)) {
    gameOver = true;
    statusText.textContent = `${player === BLACK ? '黑棋' : '白棋'} 获胜！`;
  } else {
    currentPlayer = player === BLACK ? WHITE : BLACK;
    statusText.textContent = `轮到 ${currentPlayer === BLACK ? '黑棋' : '白棋'}`;
  }
  drawBoard();

  if (sync && mode === 'friend-invite' && channel) {
    channel.postMessage({ type: 'move', r, c, player });
  }
  return true;
}

function checkWin(r, c, player) {
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    let count = 1;
    for (const dir of [-1, 1]) {
      let nr = r + dr * dir;
      let nc = c + dc * dir;
      while (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === player) {
        count++;
        nr += dr * dir;
        nc += dc * dir;
      }
    }
    if (count >= 5) return true;
  }
  return false;
}

function evaluateLine(line, ai, human) {
  const s = line.join('');
  const scoreRule = [
    { p: `${ai}${ai}${ai}${ai}${ai}`, v: 2000000 },
    { p: `0${ai}${ai}${ai}${ai}0`, v: 250000 },
    { p: `${ai}${ai}${ai}${ai}0`, v: 100000 },
    { p: `0${ai}${ai}${ai}${ai}`, v: 100000 },
    { p: `0${ai}${ai}${ai}0`, v: 20000 },
    { p: `0${ai}${ai}0`, v: 2000 },

    { p: `${human}${human}${human}${human}${human}`, v: -2200000 },
    { p: `0${human}${human}${human}${human}0`, v: -280000 },
    { p: `${human}${human}${human}${human}0`, v: -120000 },
    { p: `0${human}${human}${human}${human}`, v: -120000 },
    { p: `0${human}${human}${human}0`, v: -22000 },
    { p: `0${human}${human}0`, v: -2200 },
  ];

  let total = 0;
  for (const { p, v } of scoreRule) {
    let idx = s.indexOf(p);
    while (idx !== -1) {
      total += v;
      idx = s.indexOf(p, idx + 1);
    }
  }
  return total;
}

function evaluateBoard(ai = WHITE) {
  const human = ai === WHITE ? BLACK : WHITE;
  let score = 0;
  const lines = [];

  for (let r = 0; r < BOARD_SIZE; r++) lines.push(board[r]);

  for (let c = 0; c < BOARD_SIZE; c++) {
    const col = [];
    for (let r = 0; r < BOARD_SIZE; r++) col.push(board[r][c]);
    lines.push(col);
  }

  for (let start = 0; start < BOARD_SIZE; start++) {
    const d1 = [];
    const d2 = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      if (start + i < BOARD_SIZE) d1.push(board[start + i][i]);
      if (start + i < BOARD_SIZE) d2.push(board[i][start + i]);
    }
    if (d1.length >= 5) lines.push(d1);
    if (d2.length >= 5) lines.push(d2);
  }

  for (let start = 0; start < BOARD_SIZE; start++) {
    const d1 = [];
    const d2 = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      if (start - i >= 0) d1.push(board[start - i][i]);
      if (BOARD_SIZE - 1 - i >= 0 && start + i < BOARD_SIZE) d2.push(board[BOARD_SIZE - 1 - i][start + i]);
    }
    if (d1.length >= 5) lines.push(d1);
    if (d2.length >= 5) lines.push(d2);
  }

  for (const line of lines) score += evaluateLine(line, ai, human);
  return score;
}

function getCandidates() {
  const set = new Set();
  if (history.length === 0) return [[7, 7]];

  for (const { r, c } of history) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === EMPTY) {
          set.add(`${nr},${nc}`);
        }
      }
    }
  }

  const cells = [...set].map((item) => item.split(',').map(Number));
  cells.sort((a, b) => {
    const center = 7;
    const da = Math.abs(a[0] - center) + Math.abs(a[1] - center);
    const db = Math.abs(b[0] - center) + Math.abs(b[1] - center);
    return da - db;
  });
  return cells.slice(0, 20);
}

function minimax(depth, alpha, beta, maximizing) {
  if (depth === 0 || gameOver) {
    return { score: evaluateBoard(WHITE) };
  }

  const candidates = getCandidates();
  let best = { score: maximizing ? -Infinity : Infinity, move: null };

  for (const [r, c] of candidates) {
    const player = maximizing ? WHITE : BLACK;
    board[r][c] = player;

    const won = checkWin(r, c, player);
    let val;
    if (won) {
      val = maximizing ? 3_000_000 - (4 - depth) * 1000 : -3_000_000 + (4 - depth) * 1000;
    } else {
      val = minimax(depth - 1, alpha, beta, !maximizing).score;
    }

    board[r][c] = EMPTY;

    if (maximizing) {
      if (val > best.score) {
        best = { score: val, move: [r, c] };
      }
      alpha = Math.max(alpha, val);
      if (beta <= alpha) break;
    } else {
      if (val < best.score) {
        best = { score: val, move: [r, c] };
      }
      beta = Math.min(beta, val);
      if (beta <= alpha) break;
    }
  }

  return best;
}

function aiMove() {
  if (gameOver) return;
  statusText.textContent = '地狱 AI 思考中...';
  setTimeout(() => {
    const best = minimax(4, -Infinity, Infinity, true);
    if (best.move) {
      makeMove(best.move[0], best.move[1], WHITE);
    }
  }, 50);
}

function reset() {
  board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
  history = [];
  currentPlayer = BLACK;
  gameOver = false;
  statusText.textContent = '黑棋先手';
  drawBoard();

  if (mode === 'friend-invite' && channel) {
    channel.postMessage({ type: 'reset' });
  }
}

function undo() {
  if (history.length === 0 || gameOver) return;
  const step = mode === 'ai' ? 2 : 1;
  for (let i = 0; i < step; i++) {
    const last = history.pop();
    if (!last) break;
    board[last.r][last.c] = EMPTY;
    currentPlayer = last.player;
  }
  statusText.textContent = `轮到 ${currentPlayer === BLACK ? '黑棋' : '白棋'}`;
  drawBoard();
}

function setupInviteMode() {
  invitePanel.classList.toggle('hidden', mode !== 'friend-invite');
  if (mode !== 'friend-invite') {
    if (channel) channel.close();
    channel = null;
    return;
  }

  roomCode = (new URLSearchParams(location.search)).get('room') || '';
  roomCodeEl.textContent = roomCode || '未加入';

  if (roomCode) {
    if (channel) channel.close();
    channel = new BroadcastChannel(`gomoku-${roomCode}`);
    channel.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'move') {
        makeMove(msg.r, msg.c, msg.player, false);
      }
      if (msg.type === 'reset') {
        board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
        history = [];
        currentPlayer = BLACK;
        gameOver = false;
        statusText.textContent = '收到对方重开，黑棋先手';
        drawBoard();
      }
    };
  }
}

boardEl.addEventListener('click', (e) => {
  const cell = getCellFromEvent(e);
  if (!cell || gameOver) return;
  const [r, c] = cell;

  if (mode === 'ai') {
    if (currentPlayer !== BLACK) return;
    if (!makeMove(r, c, BLACK)) return;
    if (!gameOver) aiMove();
    return;
  }

  makeMove(r, c, currentPlayer);
});

modeSelect.addEventListener('change', () => {
  mode = modeSelect.value;
  setupInviteMode();
  reset();
});

restartBtn.addEventListener('click', reset);
undoBtn.addEventListener('click', undo);

createRoomBtn.addEventListener('click', () => {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  const url = new URL(location.href);
  url.searchParams.set('room', code);
  history.replaceState({}, '', url.toString());
  modeSelect.value = 'friend-invite';
  mode = 'friend-invite';
  setupInviteMode();
  reset();
});

copyInviteBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    statusText.textContent = '邀请链接已复制';
  } catch {
    statusText.textContent = '复制失败，请手动复制地址栏';
  }
});

joinRoomBtn.addEventListener('click', () => {
  modeSelect.value = 'friend-invite';
  mode = 'friend-invite';
  setupInviteMode();
  reset();
});

setupInviteMode();
drawBoard();
