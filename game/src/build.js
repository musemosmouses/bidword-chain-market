// build.js — the build phase: pick rack tiles, submit chain words,
// finish early, and score the whole game at results time.
// The chain link letter is pre-filled and locked: it is the tile the
// previous word ended on, so it costs no new tile.

// Enter the build phase after the eighth lot: fresh chain, empty slots.
function startBuildPhase(game) {
  game.phase = 'build';
  game.chain = [];
  game.chainTiles = [];
  game.currentWord = '';
  game.usedTiles = [];
  game.linkLetter = '';
  game.feedback = 'Your rack is ready — build a chain of up to 3 words!';
}

// The link letter the next word must start with ('' before the first word).
function currentLink(game) {
  if (!game.chain.length) return '';
  const last = game.chain[game.chain.length - 1];
  return last[last.length - 1];
}

// Click a rack tile: pick it into the word in progress, or unpick it.
function pickTile(game, rackIndex) {
  if (game.phase !== 'build') return false;
  const at = game.usedTiles.indexOf(rackIndex);
  if (at >= 0) {
    // Unpick: remove the letter and every letter picked after it.
    game.usedTiles.length = at;
    game.currentWord = game.linkLetter + pickedLetters(game);
    return true;
  }
  if (game.usedTiles.length + game.linkLetter.length >= 8) return false;
  if (game.currentWord.length >= 8) return false;
  game.usedTiles.push(rackIndex);
  game.currentWord = game.linkLetter + pickedLetters(game);
  return true;
}

// The letters picked from the rack for the word in progress.
function pickedLetters(game) {
  return game.usedTiles.map((i) => game.racks.you[i]).join('');
}

// Start a new word in the chain: the link letter is locked in as the
// first letter; the player then picks tiles for the rest.
function beginChainWord(game) {
  game.linkLetter = currentLink(game);
  game.currentWord = game.linkLetter;
  game.usedTiles = [];
}

// Submit the word in progress: validate it, score it, and either open the
// next chain slot or finish the game after the third word.
function submitWord(game) {
  if (game.phase !== 'build') return false;
  const word = game.currentWord;
  const previous = game.chain.length ? game.chain[game.chain.length - 1] : '';
  const check = chainWordIsLegal(word, previous);
  if (!check.ok) {
    game.feedback = word + ' — ' + check.reason + '.';
    return false;
  }
  const points = scoreWord(word, game.chain.length);
  game.chain.push(word);
  game.chainTiles.push(game.usedTiles.slice());
  const chainNote = game.chain.length > 1 ? ' (chain x' + game.chain.length + ')' : '';
  const doneNote = game.chain.length >= 3 ? ' Chain complete!' : '';
  game.feedback = word + ' is valid — +' + points + ' pts' + chainNote + '!' + doneNote;
  if (game.chain.length >= 3) {
    finishGame(game);
    return true;
  }
  beginChainWord(game);
  return true;
}

// The player stops building: chains of one or two words are fine — and so
// is finishing with no words at all. A player whose rack spells nothing
// scores from coins alone instead of being stuck in the build phase with
// no way out; the feedback still points at the word they missed.
function finishBuilding(game) {
  if (game.phase !== 'build') return false;
  if (!game.chain.length) {
    const hint = bestWordForRack(game.racks.you, WORD_LIST, undefined, 0);
    game.feedback = hint
      ? 'No word submitted — your rack spelled ' + hint.word + ' (+' + hint.points + '). Finishing on coins alone.'
      : 'No words built — finishing on coins alone.';
  }
  finishGame(game);
  return true;
}

// Tiles spent on chain words (the link letters were spent by the word
// before them, so they are not double-counted).
function spentTileSet(game) {
  const spent = new Set();
  for (const wordTiles of game.chainTiles) {
    for (const index of wordTiles) spent.add(index);
  }
  return spent;
}

// Score one player: word points, minus 2 per unused tile, plus 1 per 10
// coins left over. Returns the full breakdown for the results table.
function scorePlayer(chainWords, rackSize, spentCount, coins) {
  const wordPoints = chainWords.reduce((sum, word, i) => sum + scoreWord(word, i), 0);
  const unused = rackSize - spentCount;
  const unusedPenalty = 2 * unused;
  const coinBonus = Math.floor(coins / 10);
  return {
    words: chainWords,
    wordPoints,
    unused,
    unusedPenalty,
    coinBonus,
    total: wordPoints - unusedPenalty + coinBonus
  };
}

// Roll the results: every rival builds its best chain, everyone is
// scored, and the table is ranked best first.
function finishGame(game) {
  game.phase = 'results';
  const chains = rivalChains(game);
  const rows = [];
  const youSpent = spentTileSet(game).size;
  rows.push(Object.assign({ id: 'you', name: 'You' },
    scorePlayer(game.chain, game.racks.you.length, youSpent, game.coins.you)));
  for (const rival of RIVALS) {
    const found = chains[rival.id];
    const spent = found.spent.reduce((n, tiles) => n + tiles.length, 0);
    rows.push(Object.assign({ id: rival.id, name: rival.name },
      scorePlayer(found.words, game.racks[rival.id].length, spent, game.coins[rival.id])));
  }
  rows.sort((a, b) => b.total - a.total);
  rows.forEach((row, i) => { row.rank = i + 1; });
  game.results = rows;
}
