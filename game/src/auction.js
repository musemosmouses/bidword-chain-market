// auction.js — the auction state machine: 8 pair-lots, turn order,
// raises, passes, lot resolution, and the steal hook for the build phase.
// One lot is two tiles; sixteen tiles change hands across the game, so
// every player usually ends the auction with four to seven tiles.

// Frequency-weighted letter bag (Scrabble distribution, 98 tiles).
const LETTER_BAG = (
  'AAAAAAAAA' + 'BB' + 'CC' + 'DDDD' + 'EEEEEEEEEEEE' + 'FF' + 'GGG' + 'HH' +
  'IIIIIIIII' + 'J' + 'K' + 'LLLL' + 'MM' + 'NNNNNN' + 'OOOOOOOO' + 'PP' +
  'Q' + 'RRRRRR' + 'SSSS' + 'TTTTTT' + 'UUUU' + 'VV' + 'WW' + 'X' + 'YY' + 'Z'
).split('');

const LOT_COUNT = 8;
const START_COINS = 120;
const MIN_RAISE = 5;
const TURN_ORDER = ['you', 'mabel', 'rex', 'ivy'];

// A fresh shuffled deck from the seeded RNG, cut into pair-lots.
function dealLots(rng) {
  const deck = LETTER_BAG.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  const lots = [];
  for (let i = 0; i < LOT_COUNT; i++) {
    lots.push({ tiles: [deck[i * 2], deck[i * 2 + 1]], winner: null, price: 0 });
  }
  return lots;
}

// Append a line to the auction's bid log (newest first, four kept).
function gameLog(game, line) {
  game.log.unshift(line);
  if (game.log.length > 4) game.log.length = 4;
}

// Reset bidding state for the lot now on the block.
function resetLotState(game) {
  game.currentBid = 0;
  game.highBidder = null;
  game.passed = { you: false, mabel: false, rex: false, ivy: false };
  game.turn = 'you';
}

// Everyone except the high bidder has folded: the lot is decided.
function biddingIsSettled(game) {
  return TURN_ORDER.filter((p) => p !== game.highBidder).every((p) => game.passed[p]);
}

// Move the turn to the next player still in the bidding, or resolve the
// lot when nobody is left to act.
function advanceTurn(game) {
  if (biddingIsSettled(game)) {
    resolveLot(game);
    return;
  }
  const at = TURN_ORDER.indexOf(game.turn);
  for (let step = 1; step <= TURN_ORDER.length; step++) {
    const next = TURN_ORDER[(at + step) % TURN_ORDER.length];
    if (!game.passed[next]) {
      game.turn = next;
      return;
    }
  }
  resolveLot(game);
}

// The hammer falls: the high bidder pays and takes both tiles, or the lot
// goes unsold when nobody bid at all. Then the next lot comes up, or the
// build phase begins after the eighth lot.
function resolveLot(game) {
  const lot = game.lots[game.lotIndex];
  if (game.highBidder) {
    game.coins[game.highBidder] -= game.currentBid;
    game.racks[game.highBidder].push(lot.tiles[0], lot.tiles[1]);
    lot.winner = game.highBidder;
    lot.price = game.currentBid;
    gameLog(game, playerName(game.highBidder) + ' wins ' + lot.tiles.join('') + ' for ' + game.currentBid);
  } else {
    lot.winner = 'none';
    gameLog(game, 'No sale — ' + lot.tiles.join('') + ' goes back in the box');
  }
  game.lotIndex += 1;
  if (game.lotIndex >= game.lots.length) {
    startBuildPhase(game);
    return;
  }
  resetLotState(game);
}

// The player's raise: +5 or +10 over the current bid. Anything else is
// not a legal raise and is ignored, so a stray click can never corrupt
// the bidding.
function playerRaise(game, amount) {
  if (game.phase !== 'auction' || game.turn !== 'you' || game.passed.you) return false;
  if (amount !== MIN_RAISE && amount !== 2 * MIN_RAISE) return false;
  const bid = game.currentBid + amount;
  if (bid > game.coins.you) return false;
  game.currentBid = bid;
  game.highBidder = 'you';
  game.passed.you = false;
  gameLog(game, 'You raise to ' + bid);
  advanceTurn(game);
  runRivalTurns(game);
  return true;
}

// The player's pass: out of this lot's bidding.
function playerPass(game) {
  if (game.phase !== 'auction' || game.turn !== 'you' || game.passed.you) return false;
  game.passed.you = true;
  gameLog(game, 'You pass');
  advanceTurn(game);
  runRivalTurns(game);
  return true;
}

// The steal: once per game, in the build phase, pay twice a rival tile's
// letter value to take that tile into your rack.
function stealTile(game, rivalId, tileIndex) {
  if (game.phase !== 'build' || game.stealUsed) return false;
  const rivalRack = game.racks[rivalId];
  if (!rivalRack || tileIndex < 0 || tileIndex >= rivalRack.length) return false;
  const letter = rivalRack[tileIndex];
  const cost = 2 * (LETTER_VALUES[letter] || 0);
  if (game.coins.you < cost) return false;
  rivalRack.splice(tileIndex, 1);
  game.racks.you.push(letter);
  game.coins.you -= cost;
  game.stealUsed = true;
  game.feedback = 'Stole ' + letter + ' from ' + playerName(rivalId) + ' for ' + cost + ' coins!';
  return true;
}

// Display name for a player id.
function playerName(id) {
  if (id === 'you') return 'You';
  const rival = RIVALS.find((r) => r.id === id);
  return rival ? rival.name : id;
}
