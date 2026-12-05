// main.js — boot, screen flow, ?shot= presets, keyboard.
// The game is fully deterministic per seed: mulberry32 drives the deck
// shuffle and every rival decision, and the seed is shown on every screen.

// mulberry32: a small seeded PRNG. `nextRand` below closes over its state.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A brand-new game for a seed: fresh deck, fresh coins, empty racks.
function newGame(seed) {
  const rng = mulberry32(seed);
  const game = {
    seed,
    nextRand: rng,
    phase: 'title',
    coins: { you: START_COINS, mabel: START_COINS, rex: START_COINS, ivy: START_COINS },
    racks: { you: [], mabel: [], rex: [], ivy: [] },
    lots: dealLots(rng),
    lotIndex: 0,
    currentBid: 0,
    highBidder: null,
    passed: { you: false, mabel: false, rex: false, ivy: false },
    turn: 'you',
    log: ['Welcome to the Chain Market — lot 1 is on the block.'],
    stealUsed: false,
    chain: [],
    chainTiles: [],
    currentWord: '',
    usedTiles: [],
    linkLetter: '',
    feedback: '',
    results: null
  };
  return game;
}

// Read ?seed= and ?shot= from the URL.
function urlParams() {
  return new URLSearchParams(window.location.search);
}

function seedFromUrl() {
  const raw = parseInt(urlParams().get('seed') || '', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 20261204;
}

// ---- ?shot= presets: deterministic staged states for screenshots --------
// Each preset builds a real game from the seed, then stages it:
//   start   — the title screen, untouched.
//   auction — mid-auction: six lots sold, lot 7 on the block at 25 coins,
//             you hold six tiles so the preview chip shows a real word.
//   build   — a rack that spells a real two-word chain, first word in.
//   end     — full results: every player holds a real chain.

// Script a plausible auction outcome: you win lots 0 and 2, Mabel lot 1,
// Rex lot 3, Ivy lots 4 and 5; lots 6 and 7 go unsold. Prices are fixed so
// the staged coins are stable across seeds.
function scriptedAuction(game) {
  const winners = ['you', 'mabel', 'you', 'rex', 'ivy', 'ivy', 'none', 'none'];
  const prices = [15, 20, 15, 25, 10, 10, 0, 0];
  winners.forEach((winner, i) => {
    const lot = game.lots[i];
    lot.winner = winner === 'none' ? 'none' : winner;
    lot.price = prices[i];
    if (winner !== 'none') {
      game.coins[winner] -= prices[i];
      game.racks[winner].push(lot.tiles[0], lot.tiles[1]);
    }
  });
  game.lotIndex = LOT_COUNT;
}

function applyShotPreset(game, shot) {
  if (shot === 'start') {
    game.phase = 'title';
    return;
  }
  if (shot === 'auction') {
    // Six lots sold, lot 7 (index 6) live at 25 with Rex high bidder.
    // You hold three pair-lots (six tiles), so the preview chip has a
    // real word to show; every rival holds a lot too, so no card reads
    // "no tiles yet"; Mabel has folded on this lot.
    const winners = ['you', 'mabel', 'you', 'rex', 'you', 'ivy'];
    const prices = [15, 20, 15, 25, 10, 10];
    winners.forEach((winner, i) => {
      const lot = game.lots[i];
      lot.winner = winner;
      lot.price = prices[i];
      game.coins[winner] -= prices[i];
      game.racks[winner].push(lot.tiles[0], lot.tiles[1]);
    });
    game.lotIndex = 6;
    game.currentBid = 25;
    game.highBidder = 'rex';
    game.passed = { you: false, mabel: true, rex: false, ivy: false };
    game.turn = 'you';
    game.log = ['Rex raises to 25', 'Mabel passes', 'You win ' + game.lots[4].tiles.join('') + ' for 10'];
    game.phase = 'auction';
    return;
  }
  if (shot === 'build') {
    scriptedAuction(game);
    // A demo rack that spells a real two-word chain; the first word is
    // already in, the second is typed and valid.
    const preset = PRESET_RACKS[game.seed % PRESET_RACKS.length];
    game.racks.you = preset.rack.slice();
    game.phase = 'build';
    game.chain = [preset.chain[0]];
    game.chainTiles = [tilesForWord(preset.chain[0], preset.rack, '')];
    beginChainWord(game);
    const second = preset.chain[1];
    for (let i = 1; i < second.length; i++) {
      const letter = second[i];
      const index = game.racks.you.findIndex((tile, j) =>
        tile === letter && !game.chainTiles[0].includes(j) && !game.usedTiles.includes(j));
      if (index >= 0) game.usedTiles.push(index);
    }
    game.currentWord = game.linkLetter + pickedLetters(game);
    const points = scoreWord(second, 1);
    game.feedback = second + ' is valid — +' + points + ' pts (chain x2)!';
    return;
  }
  if (shot === 'end') {
    scriptedAuction(game);
    // Every player gets a demo rack with a real chain; results come from
    // the same best-chain search and scorer as live play.
    const picks = [0, 1, 2, 3].map((k) => PRESET_RACKS[(game.seed + k * 3) % PRESET_RACKS.length]);
    game.racks.you = picks[0].rack.slice();
    game.racks.mabel = picks[1].rack.slice();
    game.racks.rex = picks[2].rack.slice();
    game.racks.ivy = picks[3].rack.slice();
    game.phase = 'build';
    game.chain = picks[0].chain.slice();
    // Tile indices tracked against the full rack, so the unused-tile
    // penalty in the results counts the right tiles.
    game.chainTiles = chainTilesForRack(game.chain, game.racks.you);
    finishGame(game);
    return;
  }
  game.phase = 'title';
}

// ---- Player actions exposed to the UI and to the test harness ------------
const BW = {
  startGame() {
    game.phase = 'auction';
    resetLotState(game);
    game.log = ['Lot 1 is on the block — good luck!'];
    render(game);
  },
  raise(amount) {
    if (playerRaise(game, amount)) render(game);
  },
  pass() {
    if (playerPass(game)) render(game);
  },
  pickTile(index) {
    if (pickTile(game, index)) render(game);
  },
  submit() {
    // submitWord sets the feedback either way (valid or not), so the
    // screen always re-renders to show what happened.
    submitWord(game);
    render(game);
  },
  finish() {
    finishBuilding(game);
    render(game);
  },
  steal(rivalId, tileIndex) {
    if (stealTile(game, rivalId, tileIndex)) render(game);
  },
  playAgain() {
    const next = newGame(game.seed + 1);
    window.game = next;
    game = next;
    render(game);
  }
};

// Keyboard: B raise +5, N raise +10, P pass, Enter submit / start.
document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (game.phase === 'title' && key === 'enter') { BW.startGame(); return; }
  if (game.phase === 'auction' && game.turn === 'you' && !game.passed.you) {
    if (key === 'b') BW.raise(5);
    else if (key === 'n') BW.raise(10);
    else if (key === 'p') BW.pass();
    return;
  }
  if (game.phase === 'build') {
    if (key === 'enter') BW.submit();
    else if (key === 'backspace') {
      const last = game.usedTiles.pop();
      if (last !== undefined) {
        game.currentWord = game.linkLetter + pickedLetters(game);
        render(game);
      }
    }
  }
});

// Boot: build the game from the URL seed, apply any ?shot= preset, draw.
let game = newGame(seedFromUrl());
applyShotPreset(game, urlParams().get('shot'));
render(game);

// Exposed for the playtest harness and the local scorer.
window.game = game;
window.BW = BW;
window.WORD_LIST = WORD_LIST;
window.WORD_SET = WORD_SET;
window.bestWordForRack = bestWordForRack;
window.bestChainForRack = bestChainForRack;
window.scoreWord = scoreWord;
window.runRivalTurns = runRivalTurns;
window.render = render;
