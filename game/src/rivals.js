// rivals.js — the three AI rivals: personalities, bidding, word search.
// Mabel bids low and folds early, Rex overbids and chases vowels and big
// letters, Ivy pays a premium for vowels. Each rival also builds its own
// best chain from its rack at results time, using the same chain search
// the player gets — no hidden word list, no free letters.

const RIVALS = [
  {
    id: 'mabel',
    name: 'Mabel',
    title: 'the Cautious',
    color: '#e58aa5',
    // Bids a little over a lot's face value, then folds. Cautious, not
    // absent: she still has to win lots, or her rack stays empty and the
    // results table shows a rival who never played.
    valueMult: 1.9,
    noise: 6,
    eagerness: 0.8,
    raiseStep: 5,
    vowelBonus: 0,
    bigLetterBonus: 0
  },
  {
    id: 'rex',
    name: 'Rex',
    title: 'the Aggressive',
    color: '#f08a4b',
    // Pays far over face value, loves vowels and high-value tiles.
    valueMult: 2.4,
    noise: 10,
    eagerness: 0.85,
    raiseStep: 10,
    vowelBonus: 8,
    bigLetterBonus: 6
  },
  {
    id: 'ivy',
    name: 'Ivy',
    title: 'the Vowel-Hunter',
    color: '#b48ce8',
    // Pays double for lots with vowels; vowels are her whole strategy.
    valueMult: 2.0,
    noise: 6,
    eagerness: 0.75,
    raiseStep: 5,
    vowelBonus: 6,
    bigLetterBonus: 0
  }
];

const VOWELS = ['A', 'E', 'I', 'O', 'U'];

// Face value of a pair lot: the two tiles' letter values added up.
function lotFaceValue(tiles) {
  return tiles.reduce((sum, letter) => sum + (LETTER_VALUES[letter] || 0), 0);
}

// The most a rival will pay for this lot, in coins. A hungry rival —
// one whose rack is still empty — bids over its usual cap: without the
// hunger bonus the most aggressive rival sweeps every lot and the
// cautious one ends the auction with no tiles and no word at all.
function rivalMaxBid(rival, tiles, rng, rackTiles) {
  let cap = lotFaceValue(tiles) * rival.valueMult + Math.floor(rng() * (rival.noise + 1));
  cap += Math.max(0, 8 - rackTiles) * 3;
  const vowels = tiles.filter((letter) => VOWELS.includes(letter)).length;
  const hasBigLetter = tiles.some((letter) => (LETTER_VALUES[letter] || 0) >= 8);
  // A double-vowel lot is Ivy's dream: she pays the vowel premium twice.
  if (vowels) cap += rival.vowelBonus * vowels;
  if (hasBigLetter) cap += rival.bigLetterBonus;
  return Math.round(cap);
}

// How much a rival raises by: their step (+5 or +10), capped at what
// they are willing to pay and what they can afford. A rival never bids
// more than the lot is worth to them.
function rivalRaiseAmount(rival, game, cap) {
  const headroom = cap - game.currentBid;
  const step = headroom >= 10 && rival.raiseStep === 10 ? 10 : 5;
  return Math.min(game.currentBid + step, cap, game.coins[rival.id]);
}

// One rival's turn. Returns 'raise' or 'pass' and mutates the game state
// through the auction actions in auction.js.
function rivalAct(game, rival) {
  const lot = game.lots[game.lotIndex];
  const coins = game.coins[rival.id];
  const minRaise = game.currentBid + 5;
  if (coins < minRaise) return 'pass';
  const cap = rivalMaxBid(rival, lot.tiles, game.nextRand, game.racks[rival.id].length);
  if (game.currentBid >= cap) return 'pass';
  if (game.nextRand() > rival.eagerness) return 'pass';
  const bid = rivalRaiseAmount(rival, game, cap);
  if (bid <= game.currentBid) return 'pass';
  game.currentBid = bid;
  game.highBidder = rival.id;
  game.passed[rival.id] = false;
  gameLog(game, rival.name + ' raises to ' + bid);
  return 'raise';
}

// Run every rival whose turn it is, in turn order, until the lot resolves
// or the turn comes back to the player.
function runRivalTurns(game) {
  let guard = 0;
  while (game.phase === 'auction' && game.turn !== 'you' && guard++ < 40) {
    const rival = RIVALS.find((r) => r.id === game.turn);
    if (!rival) break;
    const action = rivalAct(game, rival);
    if (action === 'pass') {
      game.passed[rival.id] = true;
      gameLog(game, rival.name + ' passes');
    }
    advanceTurn(game);
  }
}

// Each rival's best chain from its own rack, scored exactly like the
// player's chain. A rival with no word at all scores zero for words.
function rivalChains(game) {
  const out = {};
  for (const rival of RIVALS) {
    out[rival.id] = bestChainForRack(game.racks[rival.id], WORD_LIST);
  }
  return out;
}
