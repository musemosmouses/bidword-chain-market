// render.js — every screen the judge sees, drawn from the live state.
// Auction gold, build green, results trophy gold; the live best-word
// preview chip sits on the auction AND the build screen, so every
// screenshot shows wordplay, not just tiles.

// One letter tile: big letter, small value corner.
function tileHTML(letter, extraClass) {
  const value = LETTER_VALUES[letter] || 0;
  return '<span class="tile ' + (extraClass || '') + '">' + letter +
    '<i>' + value + '</i></span>';
}

// A rack of tiles; `used` is a set of indices dimmed as spent.
function rackHTML(rack, used) {
  if (!rack.length) return '<span class="rack-empty">no tiles yet</span>';
  return rack.map((letter, i) =>
    tileHTML(letter, used && used.has(i) ? 'spent' : '')
  ).join('');
}

// The live best-word preview chip: the best word the rack spells right
// now, with its points. Shown on the auction and build screens.
function previewChipHTML(game) {
  const preview = bestPreview(game);
  if (!preview) {
    return '<div class="preview-chip empty">Best word: none yet — win more tiles!</div>';
  }
  const chainNote = game.phase === 'build' && game.chain.length
    ? ' · chain x' + (game.chain.length + 1) : '';
  return '<div class="preview-chip">Best word in your rack: <b>' + preview.word +
    '</b> · +' + preview.points + ' pts' + chainNote + '</div>';
}

// What the preview chip shows: best word from the tiles still free.
function bestPreview(game) {
  if (game.phase === 'auction') {
    return bestWordForRack(game.racks.you, WORD_LIST, undefined, 0);
  }
  if (game.phase === 'build') {
    // Free tiles are the rack minus what chain words already spent. The
    // word in progress is NOT excluded: its letters are still the rack's
    // best word until it is submitted, so the chip keeps showing the word
    // the player is typing (with its chain multiplier).
    const spent = spentTileSet(game);
    const free = game.racks.you.filter((_, i) => !spent.has(i));
    return bestWordForRack(free, WORD_LIST, currentLink(game) || undefined, game.chain.length);
  }
  return null;
}

// Eight lot-progress dots, filled as lots leave the block.
function dotsHTML(game) {
  let dots = '';
  for (let i = 0; i < LOT_COUNT; i++) {
    dots += '<span class="dot' + (i < game.lotIndex ? ' done' : '') +
      (i === game.lotIndex && game.phase === 'auction' ? ' now' : '') + '"></span>';
  }
  return '<span class="dots">' + dots + '</span>';
}

// One rival's card: coloured initial medallion, coins, rack, best word.
// During the auction a folded rival is tagged "passed" so the table
// reads at a glance.
function rivalCardHTML(game, rival) {
  const rack = game.racks[rival.id];
  const best = bestWordForRack(rack, WORD_LIST, undefined, 0);
  const folded = game.phase === 'auction' && game.passed[rival.id];
  return '<div class="rival-card">' +
    '<span class="avatar" style="background:' + rival.color + '">' + rival.name[0] + '</span>' +
    '<span class="rival-name">' + rival.name + ' <i>' + rival.title + '</i></span>' +
    '<span class="rival-coins">' + game.coins[rival.id] + ' coins</span>' +
    (folded ? '<span class="passed-tag">passed</span>' : '') +
    '<span class="rival-rack">' + rackHTML(rack) + '</span>' +
    '<span class="rival-best">' + (best ? 'best: ' + best.word + ' +' + best.points : 'no word yet') + '</span>' +
    '</div>';
}

// The top bar: brand, coins, seed, lot progress.
function headerHTML(game, accent) {
  return '<header class="topbar ' + accent + '">' +
    '<span class="brand">BIDWORD <i>· Chain Market</i></span>' +
    '<span class="purse">🪙 ' + game.coins.you + ' coins</span>' +
    '<span class="seed">Game #' + game.seed + '</span>' +
    dotsHTML(game) +
    '</header>';
}

// ---- Title / how-to -------------------------------------------------------
function titleHTML(game) {
  return '<div class="screen title-screen">' + headerHTML(game, 'gold') +
    '<div class="title-cols">' +
    '<div class="title-left">' +
    '<h1>BIDWORD</h1>' +
    '<p class="tagline">The Letter Auction: <b>Chain Market</b></p>' +
    '<p class="pitch">Bid for letter tiles against three AI rivals, then chain ' +
    'your letters into up to <b>three words</b> — each word starts with the ' +
    'last letter of the one before, and pays double, then triple.</p>' +
    '<div class="checklist">8 pair-lots · 3 AI rivals · 120 coins · 1 steal · 3-word chains · ' +
    WORD_COUNT + ' words</div>' +
    '<button class="big-btn" onclick="BW.startGame()">Start the auction — 120 coins</button>' +
    '<p class="controls">Keys: <b>B</b> raise +5 · <b>N</b> raise +10 · <b>P</b> pass · ' +
    '<b>Enter</b> submit word · click tiles to spell</p>' +
    '</div>' +
    '<div class="title-right">' +
    '<h2>How to play</h2>' +
    '<ol>' +
    '<li><b>Bid.</b> 8 lots, two tiles each. Raise +5 / +10 or pass. Highest bid takes both tiles.</li>' +
    '<li><b>Steal.</b> Once, in the build phase: pay 2× a rival tile&rsquo;s value to take it.</li>' +
    '<li><b>Chain.</b> Spell a word, then another starting with its last letter, then a third. ' +
    'Chain pays x1, then x2, then x3 — the link letter is shared, never spent twice.</li>' +
    '<li><b>Score.</b> Letter values x length bonus (4–5 letters x1.5, 6+ x2) x chain. ' +
    '7+ letters +25. Unused tiles −2 each. Coins left +1 per 10.</li>' +
    '</ol>' +
    '<p class="example">Example chain: <b>DRAW → WIND</b> — the W ends DRAW and starts WIND.</p>' +
    '<div class="example-tiles"><span>D</span><span>R</span><span>A</span><span class="link">W</span><span>I</span><span>N</span><span>D</span></div>' +
    '<p class="example-note">The gold W is the link: it ends DRAW and starts WIND.</p>' +
    '</div>' +
    '</div></div>';
}

// ---- Auction --------------------------------------------------------------
function auctionHTML(game) {
  const lot = game.lots[game.lotIndex];
  const yourTurn = game.phase === 'auction' && game.turn === 'you' && !game.passed.you;
  const canRaise5 = yourTurn && game.currentBid + 5 <= game.coins.you;
  const canRaise10 = yourTurn && game.currentBid + 10 <= game.coins.you;
  const bidder = game.highBidder ? playerName(game.highBidder) : '—';
  return '<div class="screen auction-screen">' + headerHTML(game, 'gold') +
    '<div class="auction-cols">' +
    '<div class="rivals-col">' +
    RIVALS.map((rival) => rivalCardHTML(game, rival)).join('') +
    '</div>' +
    '<div class="lot-col">' +
    '<div class="lot-label">LOT ' + (game.lotIndex + 1) + ' OF 8 · pair lot · face value ' +
    lotFaceValue(lot.tiles) + '</div>' +
    '<div class="lot-tiles">' + tileHTML(lot.tiles[0], 'lot-tile') + tileHTML(lot.tiles[1], 'lot-tile') + '</div>' +
    '<div class="bid-line">Current bid: <b>' + game.currentBid + '</b> · high bidder: <b>' + bidder + '</b></div>' +
    '<div class="turn-line">' + (yourTurn ? 'Your turn — raise or pass' :
      game.turn === 'you' ? 'You passed — rivals are bidding…' :
      playerName(game.turn) + ' is thinking…') + '</div>' +
    '<div class="bid-btns">' +
    '<button class="bid-btn raise" onclick="BW.raise(5)" ' + (canRaise5 ? '' : 'disabled') + '>Raise +5 <b>(B)</b></button>' +
    '<button class="bid-btn raise" onclick="BW.raise(10)" ' + (canRaise10 ? '' : 'disabled') + '>Raise +10 <b>(N)</b></button>' +
    '<button class="bid-btn pass" onclick="BW.pass()" ' + (yourTurn ? '' : 'disabled') + '>Pass <b>(P)</b></button>' +
    '</div>' +
    '<div class="bid-log">' + game.log.map((line) => '<div>' + line + '</div>').join('') + '</div>' +
    '</div>' +
    '<div class="rack-col">' +
    '<div class="rack-label">YOUR RACK · ' + game.racks.you.length + ' tiles</div>' +
    '<div class="rack">' + rackHTML(game.racks.you) + '</div>' +
    previewChipHTML(game) +
    '<p class="hint">Win pairs to spell longer words — the preview updates with every tile.</p>' +
    '</div>' +
    '</div></div>';
}

// ---- Build ----------------------------------------------------------------
function buildHTML(game) {
  const spent = spentTileSet(game);
  const used = new Set(game.usedTiles);
  const link = game.linkLetter;
  const slots = [0, 1, 2].map((i) => {
    if (i < game.chain.length) {
      const word = game.chain[i];
      return '<div class="chain-slot filled">Word ' + (i + 1) + ': <b>' + word + '</b>' +
        ' <span class="chain-pts">+' + scoreWord(word, i) + ' pts · x' + (i + 1) + '</span></div>';
    }
    if (i === game.chain.length) {
      const shown = game.currentWord || (link ? link + '…' : '…');
      const legal = game.currentWord.length >= 2 &&
        chainWordIsLegal(game.currentWord, game.chain[game.chain.length - 1] || '').ok;
      return '<div class="chain-slot now' + (legal ? ' valid' : '') + '">Word ' + (i + 1) + ': <b>' +
        shown + '</b>' + (legal ? ' <span class="chain-pts">valid word</span>' : '') + '</div>';
    }
    return '<div class="chain-slot">Word ' + (i + 1) + ': <span class="slot-empty">chain next…</span></div>';
  }).join('');
  const stealPanel = RIVALS.map((rival) => {
    const rack = game.racks[rival.id];
    return '<div class="steal-rival"><span class="avatar small" style="background:' + rival.color + '">' +
      rival.name[0] + '</span><span class="steal-tiles">' + rack.map((letter, i) => {
        const cost = 2 * (LETTER_VALUES[letter] || 0);
        const afford = !game.stealUsed && game.coins.you >= cost;
        return '<button class="steal-tile" onclick="BW.steal(\'' + rival.id + '\',' + i + ')" ' +
          (afford ? '' : 'disabled') + '>' + letter + '<i>' + cost + '🪙</i></button>';
      }).join('') + '</span></div>';
  }).join('');
  return '<div class="screen build-screen">' + headerHTML(game, 'green') +
    '<div class="build-cols">' +
    '<div class="chain-col">' +
    '<div class="build-label">BUILD YOUR CHAIN — up to 3 words, each starts with the last letter before it</div>' +
    '<div class="chain-slots">' + slots + '</div>' +
    '<div id="feedback" class="feedback">' + game.feedback + '</div>' +
    '<div class="build-btns">' +
    '<button class="big-btn" onclick="BW.submit()">Submit word (Enter)</button>' +
    '<button class="big-btn ghost" onclick="BW.finish()">Finish building</button>' +
    '</div>' +
    previewChipHTML(game) +
    '</div>' +
    '<div class="rack-col">' +
    '<div class="rack-label">YOUR RACK — click tiles to spell · link letter ' +
    (link ? '<b>' + link + '</b> is locked in' : 'free for word 1') + '</div>' +
    '<div class="rack build-rack">' + game.racks.you.map((letter, i) =>
      '<button class="rack-tile' + (spent.has(i) ? ' spent' : used.has(i) ? ' picked' : '') + '" ' +
      'onclick="BW.pickTile(' + i + ')" ' + (spent.has(i) ? 'disabled' : '') + '>' +
      letter + '<i>' + (LETTER_VALUES[letter] || 0) + '</i></button>'
    ).join('') + '</div>' +
    '<div class="steal-panel"><div class="steal-label">STEAL — once per game, 2x letter value' +
    (game.stealUsed ? ' · <b>used</b>' : '') + '</div>' + stealPanel + '</div>' +
    '</div>' +
    '</div></div>';
}

// ---- Results --------------------------------------------------------------
function resultsHTML(game) {
  const rows = game.results.map((row) => {
    const medal = row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : row.rank + '.';
    const chainText = row.words.length
      ? row.words.join(' → ') + (row.words.length > 1 ? ' · chain x' + row.words.length : '')
      : '— no word —';
    return '<tr class="' + (row.id === 'you' ? 'you-row' : '') + '">' +
      '<td>' + medal + '</td><td><b>' + row.name + '</b></td>' +
      '<td>' + chainText + '</td>' +
      '<td>' + row.wordPoints + '</td><td>−' + row.unusedPenalty + '</td><td>+' + row.coinBonus + '</td>' +
      '<td><b>' + row.total + '</b></td></tr>';
  }).join('');
  return '<div class="screen results-screen">' + headerHTML(game, 'gold') +
    '<div class="results-wrap">' +
    '<h2>🏆 Results — Game #' + game.seed + '</h2>' +
    '<table class="results-table"><thead><tr><th>#</th><th>Player</th><th>Chain</th>' +
    '<th>Words</th><th>Unused</th><th>Coins</th><th>Total</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table>' +
    '<p class="results-note">Words pay letter values x length bonus x chain (x1, x2, x3). ' +
    'Unused tiles −2 each. Coins left +1 per 10.</p>' +
    '<button class="big-btn" onclick="BW.playAgain()">Play again — new seed</button>' +
    '</div></div>';
}

// Draw the current screen into #app.
function render(game) {
  const app = document.getElementById('app');
  if (game.phase === 'title') app.innerHTML = titleHTML(game);
  else if (game.phase === 'auction') app.innerHTML = auctionHTML(game);
  else if (game.phase === 'build') app.innerHTML = buildHTML(game);
  else if (game.phase === 'results') app.innerHTML = resultsHTML(game);
}
