const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));
const BOT_NAMES = ['電腦 A', '電腦 B', '電腦 C', '電腦 D', '電腦 E'];
const TARGET_SCORE = 5;
const ROUNDS_PER_SHOWDOWN = 4;

const HAND_RANKINGS = [
  { name: '1. 皇家同花順', desc: '同花色 A-K-Q-J-10', cards: [['A','♠'],['K','♠'],['Q','♠'],['J','♠'],['10','♠']] },
  { name: '2. 同花順', desc: '同花色連續五張', cards: [['9','♥'],['8','♥'],['7','♥'],['6','♥'],['5','♥']] },
  { name: '3. 四條 (鐵支)', desc: '四張相同點數', cards: [['K','♠'],['K','♥'],['K','♦'],['K','♣'],['2','♠']] },
  { name: '4. 葫蘆', desc: '三條 + 一對', cards: [['Q','♠'],['Q','♥'],['Q','♦'],['7','♣'],['7','♠']] },
  { name: '5. 同花', desc: '五張相同花色', cards: [['A','♦'],['J','♦'],['8','♦'],['5','♦'],['3','♦']] },
  { name: '6. 順子', desc: '五張連續點數', cards: [['10','♠'],['9','♦'],['8','♣'],['7','♥'],['6','♠']] },
  { name: '7. 三條', desc: '三張相同點數', cards: [['8','♠'],['8','♥'],['8','♦'],['K','♣'],['4','♠']] },
  { name: '8. 兩對', desc: '兩組一對', cards: [['J','♠'],['J','♦'],['5','♣'],['5','♥'],['A','♠']] },
  { name: '9. 一對', desc: '兩張相同點數', cards: [['10','♥'],['10','♣'],['A','♠'],['7','♦'],['3','♣']] },
  { name: '10. 高牌', desc: '單比最大點數', cards: [['A','♠'],['Q','♦'],['9','♣'],['6','♥'],['2','♠']] },
];

function buildGuide() {
  document.getElementById('guide-list').innerHTML = HAND_RANKINGS.map(item => `
    <div class="guide-item">
      <div class="guide-info">
        <div class="guide-rank">${item.name}</div>
        <div class="guide-desc">${item.desc}</div>
      </div>
      <div class="mini-cards">
        ${item.cards.map(([r, s]) => {
          const red = (s === '♥' || s === '♦') ? 'red' : '';
          return `<div class="mini-card ${red}"><span>${r}</span><span>${s}</span></div>`;
        }).join('')}
      </div>
    </div>
  `).join('');
}

function toggleGuide() {
  document.getElementById('hand-guide').classList.toggle('open');
}

function playShuffleAnimation(durationMs = 900) {
  playShuffleSound();
  return new Promise(resolve => {
    const overlay = document.getElementById('shuffle-overlay');
    overlay.classList.add('active');
    setTimeout(() => {
      overlay.classList.remove('active');
      resolve();
    }, durationMs);
  });
}

let deck = [];
let community = [];
let round = 0;
let selectedCardIdx = -1;
let canSelect = false;
let players = [];
const TURN_SECONDS = 30;
let turnTimer = null;
let timeLeft = TURN_SECONDS;

function updateTimerUI() {
  const el = document.getElementById('timer-badge');
  if (!el) return;
  el.textContent = `⏱ ${timeLeft}s`;
  el.classList.toggle('warning', canSelect && timeLeft <= 10);
}

function stopTurnTimer() {
  if (turnTimer) {
    clearInterval(turnTimer);
    turnTimer = null;
  }
  const el = document.getElementById('timer-badge');
  if (el) el.classList.remove('warning');
}

function startTurnTimer() {
  stopTurnTimer();
  timeLeft = TURN_SECONDS;
  updateTimerUI();

  turnTimer = setInterval(() => {
    timeLeft--;
    updateTimerUI();

    if (timeLeft <= 0) {
      stopTurnTimer();
      if (canSelect) {
        setMessage('⏰ 選牌超時！已自動為你放棄本回合並隨機抽 1 張牌。');
        playerSkip();
      }
    }
  }, 1000);
}

function initPlayers(count) {
  players = [{
    id: 0, name: '你', silver: 20, gold: 1, score: 0,
    startHand: [], wonCards: [], isBot: false
  }];
  const botsRow = document.getElementById('bots-row');
  botsRow.innerHTML = '';

  for (let i = 1; i < count; i++) {
    players.push({
      id: i, name: BOT_NAMES[i - 1], silver: 20, gold: 1, score: 0,
      startHand: [], wonCards: [], isBot: true
    });
    const seat = document.createElement('div');
    seat.className = 'seat';
    seat.id = `seat-${i}`;
    seat.innerHTML = `
      <div class="seat-header">
        <div class="seat-name">${BOT_NAMES[i - 1]}</div>
        <div class="seat-score" id="score-${i}">0 / ${TARGET_SCORE} 分</div>
      </div>
      <div class="seat-coins" id="coins-${i}">🪙 20 銀 | 👑 1 金</div>
      <div class="cards" id="cards-${i}"></div>
      <div class="seat-status" id="status-${i}"></div>
    `;
    botsRow.appendChild(seat);
  }
  render(false);
}

function changePlayerCount() {
  stopDanmakuLoop();
  stopTurnTimer();
  timeLeft = TURN_SECONDS; updateTimerUI();
  const count = parseInt(document.getElementById('player-count').value, 10);
  round = 0;
  community = [];
  selectedCardIdx = -1;

  canSelect = false;
  setActionControls(false);
  document.getElementById('btn-next').disabled = true;
  document.getElementById('log-box').style.display = 'none';
  setMessage(`已設定 ${count} 人局（你 + ${count - 1} 位電腦），點擊「開始新局」`);
  playShuffleSound();
  startDanmakuLoop();
  initPlayers(count);
}

function createDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ suit: s, rank: r, val: RANK_VAL[r] });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function renderCard(c, hidden = false, extraClass = '', onclickAttr = '', styleAttr = '') {
  if (hidden) return `<div class="card back ${extraClass}" ${styleAttr}></div>`;
  const red = (c.suit === '♥' || c.suit === '♦') ? 'red' : '';
  return `<div class="card ${red} ${extraClass}" ${styleAttr} ${onclickAttr}><div>${c.rank}</div><div>${c.suit}</div></div>`;
}

function selectCommunity(idx) {
  playSelectSound();
  if (!canSelect) return;
  selectedCardIdx = idx;
  render(false, false);
}

function render(showAll = false, animateDeal = false) {
  document.getElementById('round-badge').textContent = `回合：${round} / ${ROUNDS_PER_SHOWDOWN}`;

  document.getElementById('community').innerHTML = community.map((c, idx) => {
    const selClass = canSelect ? (idx === selectedCardIdx ? 'selectable selected' : 'selectable') : '';
    const dealClass = animateDeal ? 'dealing' : '';
    const delayStyle = animateDeal ? `style="animation-delay: ${idx * 0.08}s;"` : '';
    const click = canSelect ? `onclick="selectCommunity(${idx})"` : '';
    return renderCard(c, false, `${selClass} ${dealClass}`, click, delayStyle);
  }).join('');

  players.forEach(p => {
    const scoreEl = document.getElementById(`score-${p.id}`);
    const coinsEl = document.getElementById(`coins-${p.id}`);
    const cardsEl = document.getElementById(`cards-${p.id}`);
    if (!scoreEl || !coinsEl || !cardsEl) return;

    scoreEl.textContent = `${p.score} / ${TARGET_SCORE} 分`;
    coinsEl.textContent = `🪙 ${p.silver} 銀 | 👑 ${p.gold} 金`;

    const startHtml = p.startHand.map(c => renderCard(c, p.isBot && !showAll, 'small')).join('');
    const wonHtml = p.wonCards.map(c => renderCard(c, false, 'small drawn-badge')).join('');
    cardsEl.innerHTML = startHtml + wonHtml;
  });

  const me = players[0];
  if (me) {
    document.getElementById('silver-amt').max = Math.max(0, me.silver);
    if (canSelect) {
      document.getElementById('btn-gold').disabled = me.gold <= 0;
    }
  }
}

function setActionControls(enabled) {
  canSelect = enabled;
  document.getElementById('btn-silver').disabled = !enabled;
  document.getElementById('btn-gold').disabled = !enabled || (players[0] && players[0].gold <= 0);
  document.getElementById('btn-fold').disabled = !enabled;
}

function setMessage(msg) {
  document.getElementById('message').textContent = msg;
}

function startMatch() {
  // 檢查是否已經在進行遊戲中（避免剛打開網頁按第一次也要確認）
  const isPlaying = round > 0 || players.some(p => p.score > 0);
  if (isPlaying) {
    const ok = confirm('目前遊戲尚未結束，確定要重新開始新局嗎？（分數與牌局將會重置）');
    if (!ok) return; // 按「取消」就直接中斷，不會重置
  }

  players.forEach(p => {
    p.silver = 20;
    p.gold = 1;
    p.score = 0;
    p.startHand = [];
    p.wonCards = [];
    const st = document.getElementById(`status-${p.id}`);
    if (st) st.textContent = '';
  });
  
  round = 0;
  startNextRound();
}


async function startNextRound() {
  document.getElementById('log-box').style.display = 'none';
  document.getElementById('btn-next').disabled = true;

  if (round >= ROUNDS_PER_SHOWDOWN || round === 0) {
    await playShuffleAnimation(900); // 這裡面已經有呼叫 playShuffleSound() 了
    round = 0;
    deck = createDeck();
    players.forEach(p => {
      p.startHand = [deck.pop(), deck.pop()];
      p.wonCards = [];
    });
    playDealSequence(players.length * 2, 100); // 依玩家人數依序發底牌聲
  }
  round++;

  community = [];
  for (let i = 0; i < 6; i++) {
    if (deck.length === 0) deck = createDeck();
    community.push(deck.pop());
  }
  // 公共牌翻開的連續發牌聲（稍微錯開底牌音效）
  setTimeout(() => playDealSequence(6, 80), 350);

  selectedCardIdx = 0;
  players.forEach(p => {
    const st = document.getElementById(`status-${p.id}`);
    if (st) st.textContent = p.isBot ? '準備搶牌...' : '請點選上方 1 張公共牌下注';
  });

  setActionControls(true);
  startTurnTimer();
  setMessage(`【第 ${round} / ${ROUNDS_PER_SHOWDOWN} 回合】請先點選 1 張公共牌，再用銀幣/金幣搶牌，或選擇「放棄 (-2 銀隨機抽 1)」`);
  render(false, true);
}

function playerSkip() {
  if (!canSelect) return;
  
  const me = players[0];
  const cost = Math.min(me.silver, 2);
  me.silver -= cost;
  resolveBids({ player: me, skipped: true, cost, cardIdx: -1, gold: 0, silver: 0 });
}

function playerBid(useGold) {
  if (!canSelect || selectedCardIdx < 0) return;
  stopTurnTimer();
  const me = players[0];
  let sAmt = parseInt(document.getElementById('silver-amt').value, 10) || 0;
  sAmt = Math.max(0, Math.min(me.silver, sAmt));

  let gAmt = 0;
  if (useGold && me.gold > 0) {
    gAmt = 1;
    me.gold -= 1;
    me.silver -= sAmt;
  } else {
    sAmt = Math.max(1, sAmt);
    sAmt = Math.min(me.silver, sAmt);
    me.silver -= sAmt;
  }
  resolveBids({ player: me, skipped: false, cardIdx: selectedCardIdx, gold: gAmt, silver: sAmt });
}

function resolveBids(playerAction) {
  setActionControls(false);
  const bids = [playerAction];

  players.slice(1).forEach(b => {
    if (b.silver < 1 && b.gold < 1) {
      bids.push({ player: b, skipped: true, cost: 0, cardIdx: -1, gold: 0, silver: 0 });
      return;
    }
    const wantSkip = Math.random() < 0.12 && b.silver >= 2;
    if (wantSkip) {
      const cost = Math.min(b.silver, 2);
      b.silver -= cost;
      bids.push({ player: b, skipped: true, cost, cardIdx: -1, gold: 0, silver: 0 });
    } else {
      const cardIdx = Math.floor(Math.random() * 6);
      const useGold = b.gold > 0 && ((round === ROUNDS_PER_SHOWDOWN && Math.random() < 0.35) || Math.random() < 0.12);
      const gAmt = useGold ? 1 : 0;
      if (gAmt) b.gold -= 1;
      const sAmt = Math.min(b.silver, Math.floor(Math.random() * 3) + 1);
      b.silver -= sAmt;
      bids.push({ player: b, skipped: false, cardIdx, gold: gAmt, silver: sAmt });
    }
  });

  const chosenByCard = Array.from({ length: 6 }, () => []);
  bids.forEach(bid => {
    if (!bid.skipped && bid.cardIdx >= 0) chosenByCard[bid.cardIdx].push(bid);
  });

  const logs = [];
  const winnersCardIdx = new Set();
  const losersNeedRandom = [];

  chosenByCard.forEach((group, cIdx) => {
    if (group.length === 0) return;
    const cLabel = `${community[cIdx].rank}${community[cIdx].suit}`;

    if (group.length === 1) {
      const w = group[0];
      w.player.wonCards.push(community[cIdx]);
      winnersCardIdx.add(cIdx);
      document.getElementById(`status-${w.player.id}`).textContent = `搶到 ${cLabel} (${w.gold ? '👑1+' : ''}🪙${w.silver})`;
      return;
    }

    const maxGold = Math.max(...group.map(g => g.gold));
    let top = group.filter(g => g.gold === maxGold);
    const maxSilver = Math.max(...top.map(g => g.silver));
    top = top.filter(g => g.silver === maxSilver);

    let winnerBid = top[0];
    if (top.length > 1) {
      const rolls = top.map(t => ({ bid: t, roll: Math.floor(Math.random() * 6) + 1 }))
        .sort((a, b) => b.roll - a.roll);
      winnerBid = rolls[0].bid;
      logs.push(`🎲 ${cLabel} 同價錢骰骰子：` + rolls.map(r => `${r.bid.player.name}(${r.roll}點)`).join(' vs ') + ` → ${winnerBid.player.name} 勝出！`);
    } else {
      logs.push(`⚔️ ${cLabel} 競標：${winnerBid.player.name} 以 ${winnerBid.gold ? '👑1+' : ''}🪙${winnerBid.silver} 搶走！`);
    }

    winnerBid.player.wonCards.push(community[cIdx]);
    winnersCardIdx.add(cIdx);
    document.getElementById(`status-${winnerBid.player.id}`).textContent = `搶贏 ${cLabel}`;

    group.forEach(g => {
      if (g !== winnerBid) losersNeedRandom.push({ bid: g, reason: `搶輸 ${cLabel}` });
    });
  });

  bids.forEach(b => {
    if (b.skipped) losersNeedRandom.push({ bid: b, reason: `放棄(-${b.cost}銀)` });
  });

  let remainingPool = community.filter((_, idx) => !winnersCardIdx.has(idx));
  losersNeedRandom.forEach(({ bid, reason }) => {
    let drawn;
    if (remainingPool.length > 0) {
      const rIdx = Math.floor(Math.random() * remainingPool.length);
      drawn = remainingPool.splice(rIdx, 1)[0];
    } else {
      if (deck.length === 0) deck = createDeck();
      drawn = deck.pop();
    }
    bid.player.wonCards.push(drawn);
    const dLabel = `${drawn.rank}${drawn.suit}`;
    document.getElementById(`status-${bid.player.id}`).textContent = `${reason} → 隨機抽 ${dLabel}`;
    logs.push(`🎴 ${bid.player.name} ${reason}，從未選牌隨機抽得 ${dLabel}`);
  });

  const logBox = document.getElementById('log-box');
  if (logs.length > 0) {
    logBox.style.display = 'block';
    logBox.innerHTML = logs.join('<br>');
  }

  if (round < ROUNDS_PER_SHOWDOWN) {
    setMessage(`第 ${round} 回合搶牌完成！點擊「進入下一回合」繼續累積至 6 張牌。`);
    document.getElementById('btn-next').textContent = `進入第 ${round + 1} 回合`;
    document.getElementById('btn-next').disabled = false;
    render(false);
  } else {
    showdown();
  }
}

function showdown() {
  const ranked = players.map(p => {
    const res = bestFiveFromSix([...p.startHand, ...p.wonCards]);
    return { player: p, eval: res };
  }).sort((a, b) => compareHands(b.eval, a.eval));

  const logBox = document.getElementById('log-box');
  let resultText = `<strong>🏆 第 4 回合攤牌（6 張選最佳 5 張比大小）：</strong><br>`;
  ranked.forEach((entry, idx) => {
    let add = 0;
    if (idx === 0) add = 2;
    else if (idx === 1) add = 1;
    entry.player.score += add;
    triggerScoreDanmaku();
    const st = document.getElementById(`status-${entry.player.id}`);
    if (st) st.textContent = `最佳5張：${entry.eval.label} (${add > 0 ? `+${add}分` : '+0分'})`;
    resultText += `${idx + 1}. ${entry.player.name}：${entry.eval.label} → <strong>+${add} 分</strong> (累計 ${entry.player.score} 分)<br>`;
  });

  logBox.style.display = 'block';
  logBox.innerHTML += (logBox.innerHTML ? '<br>' : '') + resultText;

  render(true);

  const champions = [...players].filter(p => p.score >= TARGET_SCORE)
    .sort((a, b) => b.score - a.score || (b.gold - a.gold) || (b.silver - a.silver));

  if (champions.length > 0) {
    showChampionModal(champions[0]);
  } else {
    setMessage(`【第 4 回合攤牌完成】${ranked[0].player.name} 獲 2 分、${ranked[1].player.name} 獲 1 分！尚未有人達 ${TARGET_SCORE} 分，繼續下一輪。`);
    document.getElementById('btn-next').textContent = '開始下一輪 (第 1 回合)';
    document.getElementById('btn-next').disabled = false;
  }
}

function showChampionModal(winner) {
  const sorted = [...players].sort((a, b) => b.score - a.score || (b.gold - a.gold) || (b.silver - a.silver));
  document.getElementById('champion-title').textContent = `${winner.name} 奪得總冠軍！`;
  document.getElementById('champion-sub').textContent = `率先達到 ${winner.score} 分（目標 ${TARGET_SCORE} 分）！`;
  document.getElementById('champion-ranks').innerHTML = sorted.map((p, i) => `
    <div class="modal-rank-item">
      <span>${i === 0 ? '👑 ' : `${i + 1}. `}${p.name}</span>
      <span><strong>${p.score} 分</strong>（👑${p.gold} / 🪙${p.silver}）</span>
    </div>
  `).join('');
  document.getElementById('champion-modal').classList.add('open');
  document.getElementById('btn-next').disabled = true;
}

function closeModalAndRestart() {
  document.getElementById('champion-modal').classList.remove('open');
  startMatch();
}

function bestFiveFromSix(cards) {
  if (cards.length <= 5) return evaluateExactFive(cards);
  let best = null;
  for (let i = 0; i < cards.length; i++) {
    const five = cards.filter((_, idx) => idx !== i);
    const res = evaluateExactFive(five);
    if (!best || compareHands(res, best) > 0) best = res;
  }
  return best;
}

function evaluateExactFive(cards) {
  const counts = {};
  const suits = {};
  cards.forEach(c => {
    counts[c.val] = (counts[c.val] || 0) + 1;
    suits[c.suit] = (suits[c.suit] || []);
    suits[c.suit].push(c.val);
  });
  const valsDesc = cards.map(c => c.val).sort((a, b) => b - a);
  const uniqueVals = [...new Set(valsDesc)];
  const isFlush = Object.values(suits).some(arr => arr.length === 5);
  const straightHigh = getStraightHigh(uniqueVals);

  const groups = Object.entries(counts)
    .map(([v, cnt]) => ({ v: Number(v), cnt }))
    .sort((a, b) => b.cnt - a.cnt || b.v - a.v);

  if (isFlush && straightHigh) return { rank: 8, tie: [straightHigh], label: straightHigh === 14 ? '皇家同花順' : '同花順' };
  if (groups[0].cnt === 4) return { rank: 7, tie: [groups[0].v, groups[1].v], label: '四條 (鐵支)' };
  if (groups[0].cnt === 3 && groups[1].cnt === 2) return { rank: 6, tie: [groups[0].v, groups[1].v], label: '葫蘆' };
  if (isFlush) return { rank: 5, tie: valsDesc, label: '同花' };
  if (straightHigh) return { rank: 4, tie: [straightHigh], label: '順子' };
  if (groups[0].cnt === 3) return { rank: 3, tie: [groups[0].v, ...groups.slice(1).map(g => g.v)], label: '三條' };
  if (groups[0].cnt === 2 && groups[1].cnt === 2) return { rank: 2, tie: [groups[0].v, groups[1].v, groups[2].v], label: '兩對' };
  if (groups[0].cnt === 2) return { rank: 1, tie: [groups[0].v, ...groups.slice(1).map(g => g.v)], label: '一對' };
  return { rank: 0, tie: valsDesc, label: '高牌' };
}

function getStraightHigh(sortedUniqueDesc) {
  if (sortedUniqueDesc.length < 5) return 0;
  const arr = [...sortedUniqueDesc];
  if (arr.includes(14)) arr.push(1);
  let streak = 1;
  for (let i = 0; i < arr.length - 1; i++) {
    if (arr[i] - 1 === arr[i + 1]) {
      streak++;
      if (streak >= 5) return arr[i + 1] + 4;
    } else {
      streak = 1;
    }
  }
  return 0;
}

function compareHands(a, b) {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < Math.min(a.tie.length, b.tie.length); i++) {
    if (a.tie[i] !== b.tie[i]) return a.tie[i] - b.tie[i];
  }
  return 0;
}

buildGuide();
initPlayers(3);


// 你可以自由新增更多字詞
const aheadTexts = [
  '真厲害！',
  '太強了，真厲害！',
  '穩穩領先！',
  '這手氣沒誰了！',
  '牌桌王者！',
  '太神啦！',
  '對手完全擋不住！',
  '這局穩了！',
  '真厲害！', '太強了，真厲害！', '遙遙領先！', '阿哈 真是太愛你了', '願你一切順利', '願你詭計永不敗露', '鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵鼓勵', '我要看到血流成河', 'd(`･∀･)b', 'ヽ(∀ﾟ )人(ﾟ∀ﾟ)人( ﾟ∀)人(∀ﾟ )人(ﾟ∀ﾟ)人( ﾟ∀)ﾉ', 'ヽ(∀ﾟ )人(ﾟ∀ﾟ)人( ﾟ∀)人(∀ﾟ )人(ﾟ∀ﾟ)人( ﾟ∀)ﾉ', '難不成對面是人機?', '願此行 終抵群星', 'ㄏ哈哈哈哈哈哈 哈', '還有高手', '如此強勁 令人驚嘆', '再用力一點阿~~~~~~', '教練,我想打撲克', '你只是生再沒有我的時代的凡夫罷了', '從此以後，將有群星閃耀，因為我如今來過', '敵だけど、なかなかやるな', '明天見', '希望不會被告', '我恭喜你發財 我恭喜你精彩', 'padorupadoru', '在相同規則下磨鍊自己的能力，絞盡腦汁比拚成果，從中獲得的經驗才是最寶貴的', '阿哈 真沒面子', '即使站在真理門前，理性也會懷疑門內是否真有答案', '676767676767', '姑咕嘎嘎'
];

const behindTexts = [
  '再加油！', '別放棄，再加油！', '下回合反超！', '雜 魚 ♡ 雜 魚 ♡', '我阿罵都打得比你好', 'never gonna give you up', 'never gonna let you down', '17張牌你能秒我', '輸了倒立洗頭', '難不成你是賦能哥', '菜 就多練', '本遊戲無不良引導', '你是想當XX想瘋了嗎？' , '負分 給我滾', '你如果只會吸氣跟吐氣，那冷氣機都比你好用', 'ざっしゅ', '你還差得遠呢', '凡人止步，此處由我接管', '這副身體還不太習慣這股力量……', '你的人生不過是一場沒有配角的《麥克白》', '如果倒在這裡，那就站起來。如果還不夠強，那就變得更強', '你是沒有了父親 可是你還有我呀 我完全能當你人生的領導者不是嘛', '我來押注、我來博弈、我來贏取。我任命運撥轉輪盤，孤注一擲，遍歷死地而後生。一切獻給……', '我想你了 牢大', 'がんばって', '現在放棄，比賽就結束了', '什麼都無法捨棄的人，什麼都無法改變', '不能逃避。不能逃避。不能逃避。', '沒問題，你是最強的', '會贏喔', '人在做 天在看 笑你玩的超級菜', '謝謝你 我笑得很開心', '老師菜菜撈撈', '這跟我生管要被當一樣絕望', '人一生的時間那麼短，怎麼會有時間去可憐從前的自己', '不相信自己的人，連努力的價值都沒有', '強牌慢打 故作姿態 我等地有些心焦了', '人會歷經三次成長：先分對錯、再懂複雜，最後在無定論時仍為信念扛責', '正琪 別鬧', '正琪 又是你 正琪'
];

// 用來避免短期內連續抽到重複的句子
let aheadPool = [];
let behindPool = [];
let danmakuTimer = null;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickNextText(isBehind) {
  if (isBehind) {
    if (behindPool.length === 0) behindPool = shuffle(behindTexts);
    return behindPool.pop();
  } else {
    if (aheadPool.length === 0) aheadPool = shuffle(aheadTexts);
    return aheadPool.pop();
  }
}

function spawnDanmaku(text, type) {
  const layer = document.getElementById('danmaku-layer');
  if (!layer) return;

  const item = document.createElement('div');
  item.className = `danmaku-item ${type}`;
  item.textContent = text;

  // 隨機彩虹顏色（移進函式裡面了！）
  const hue = Math.floor(Math.random() * 360);
  item.style.color = `hsl(${hue}, 95%, 75%)`;
  item.style.background = `hsla(${hue}, 80%, 40%, 0.25)`;
  item.style.border = `1px solid hsla(${hue}, 95%, 75%, 0.5)`;

  // 整螢幕隨機高度、字體大小與速度
  const randomTop = Math.floor(Math.random() * 90);
  item.style.top = `${randomTop}vh`;
  item.style.fontSize = `${16 + Math.floor(Math.random() * 8)}px`;
  const duration = 5 + Math.random() * 7;
  item.style.animationDuration = `${duration}s`;

  layer.appendChild(item);
  setTimeout(() => item.remove(), duration * 1000 + 200);
}

// 觸發一次隨機數量的彈幕
function triggerScoreDanmaku(count = null) {
  if (!players || players.length < 2) return;

  const myScore = players[0].score;
  const maxBotScore = Math.max(...players.slice(1).map(p => p.score));
  const isBehind = myScore < maxBotScore;
  const type = isBehind ? 'behind' : 'ahead';

  const total = count !== null ? count : (5 + Math.floor(Math.random() * 10));

  for (let i = 0; i < total; i++) {
    setTimeout(() => {
      spawnDanmaku(pickNextText(isBehind), type);
    }, i * 80); 
  }
}

function startDanmakuLoop() {
  stopDanmakuLoop();
  triggerScoreDanmaku(25); // 開局先飄 10 條
  danmakuTimer = setInterval(() => {
    const burst = 5 + Math.floor(Math.random() * 20); // 每次隨機飄 5~24 條
    triggerScoreDanmaku(burst);
  }, 300); // 每 0.8 秒補一批彈幕
}

function stopDanmakuLoop() {
  if (danmakuTimer) {
    clearInterval(danmakuTimer);
    danmakuTimer = null;
  }
}
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

// 單張發牌聲：清脆的「啪 / 唰」一聲
function playDealSound() {
  try {
    const ctx = getAudioCtx();
    const duration = 0.08;
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // 產生白噪音模擬紙牌摩擦聲
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // 帶通濾波器讓聲音更像撲克牌的清脆聲
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, ctx.currentTime);
    filter.Q.setValueAtTime(1.2, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch (e) {
    // 忽略瀏覽器尚未互動前的自動播放限制
  }
}

// 洗牌聲：連續快速撥牌的「唰唰唰」聲
function playShuffleSound(times = 6) {
  for (let i = 0; i < times; i++) {
    setTimeout(() => {
      playDealSound();
    }, i * 55 + Math.random() * 15);
  }
}
// 選牌聲：清脆的短促點擊音（適合選中 / 取消選中撲克牌）
function playSelectSound(isSelected = true) {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // 選中時音調稍微往上（清脆），取消選中時稍微往下
    const startFreq = isSelected ? 520 : 420;
    const endFreq = isSelected ? 780 : 320;

    osc.type = 'triangle'; // 三角波聽起來比較溫潤、像木頭或硬牌輕敲
    osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + 0.06);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
  } catch (e) {
    // 忽略瀏覽器尚未互動前的限制
  }
}
function playDealSequence(count = 1, interval = 120) {
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      playDealSound();
    }, i * interval);
  }
}

// 第一次點擊網頁任意處，解鎖瀏覽器音效引擎
function unlockAudio() {
  const ctx = getAudioCtx();
  if (ctx.state === 'suspended') ctx.resume();
  document.removeEventListener('click', unlockAudio);
  document.removeEventListener('touchstart', unlockAudio);
}
document.addEventListener('click', unlockAudio);
document.addEventListener('touchstart', unlockAudio);
