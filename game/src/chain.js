// chain.js — the Chain Market twist: words link letter to letter.
// A chain is up to three words. Word 2 must start with the last letter of
// word 1, word 3 with the last letter of word 2 (Letter Boxed style). The
// shared link letter is NOT spent twice: the tile that ends one word starts
// the next, so a chain of DRAW -> WIND needs D,R,A,W,I,N,D — seven tiles,
// not eight. Chain multipliers pay x1, then x2, then x3.

// Count how many of each letter a rack holds.
function rackCounts(rack) {
  const counts = {};
  for (const letter of rack) counts[letter] = (counts[letter] || 0) + 1;
  return counts;
}

// Can `word` be spelled from `counts`? `freeLetter` is a link letter the
// player already owns from the previous word: it costs no tile.
function spellable(word, counts, freeLetter) {
  const need = {};
  for (const letter of word) need[letter] = (need[letter] || 0) + 1;
  if (freeLetter && need[freeLetter]) need[freeLetter] -= 1;
  for (const letter in need) {
    if (need[letter] > 0 && (counts[letter] || 0) < need[letter]) return false;
  }
  return true;
}

// Which rack letters a word would spend (indices into the rack array).
// The free link letter spends nothing; other letters spend one tile each.
// NOTE: indices are into the rack passed in — callers that shrink the rack
// between words must use chainTilesForRack instead, which tracks the
// original rack positions across the whole chain.
function tilesForWord(word, rack, freeLetter) {
  const used = [];
  const taken = new Set();
  const letters = word.split('');
  for (let i = 0; i < letters.length; i++) {
    if (i === 0 && freeLetter && letters[i] === freeLetter) continue;
    for (let j = 0; j < rack.length; j++) {
      if (!taken.has(j) && rack[j] === letters[i]) {
        taken.add(j);
        used.push(j);
        break;
      }
    }
  }
  return used;
}

// Tile indices for a whole chain, tracked against the ORIGINAL rack: each
// word spends fresh tiles, and the link letter is never spent twice. Used
// by the results scorer and by the ?shot=end preset, where the chain is
// known up front instead of found by search.
function chainTilesForRack(chainWords, rack) {
  const taken = new Set();
  const perWord = [];
  let link = '';
  for (const word of chainWords) {
    const used = [];
    const letters = word.split('');
    for (let i = 0; i < letters.length; i++) {
      if (i === 0 && link && letters[i] === link) continue;
      for (let j = 0; j < rack.length; j++) {
        if (!taken.has(j) && rack[j] === letters[i]) {
          taken.add(j);
          used.push(j);
          break;
        }
      }
    }
    perWord.push(used);
    link = word[word.length - 1];
  }
  return perWord;
}

// Length bonus: short words pay face value, long words pay double.
function lengthMultiplier(word) {
  if (word.length >= 6) return 2;
  if (word.length >= 4) return 1.5;
  return 1;
}

// Score one word: letter values x length bonus x chain position (x1/x2/x3),
// plus 25 for a seven-letter word or longer.
function scoreWord(word, chainPosition) {
  let sum = 0;
  for (const letter of word) sum += LETTER_VALUES[letter] || 0;
  let points = Math.round(sum * lengthMultiplier(word) * (chainPosition + 1));
  if (word.length >= 7) points += 25;
  return points;
}

// The best single word spellable from a rack. `mustStartWith` locks the
// first letter (a chain link); the returned score already includes the
// chain multiplier for the word's position in the chain.
function bestWordForRack(rack, words, mustStartWith, chainPosition) {
  const counts = rackCounts(rack);
  const position = chainPosition || 0;
  let best = null;
  for (const word of words) {
    if (word.length < 2 || word.length > 8) continue;
    if (mustStartWith && word[0] !== mustStartWith) continue;
    if (!spellable(word, counts, mustStartWith)) continue;
    const points = scoreWord(word, position);
    if (!best || points > best.points || (points === best.points && word.length > best.word.length)) {
      best = { word, points };
    }
  }
  return best;
}

// Greedy best chain from a rack — but greedy on the FIRST word alone is
// a trap: taking the best single word can spend the letters a longer
// chain needs (GOOD beats DOG alone, yet DOG -> GOT scores more in total).
// So this tries every spellable first word, then every legal second word,
// then every legal third, and keeps the chain with the best game net:
// word points minus 2 per tile left unused. Racks are tiny (at most 8
// tiles), so the full search over the spellable pool is cheap.
function bestChainForRack(rack, words) {
  const start = rackCounts(rack);
  const pool = words.filter((w) => w.length >= 2 && w.length <= 8 && spellable(w, start, undefined));
  if (!pool.length) return { words: [], spent: [], points: 0 };
  let best = { words: [], points: 0, net: -Infinity };
  const consider = (chainWords, spentCount) => {
    const pts = chainWords.reduce((sum, w, i) => sum + scoreWord(w, i), 0);
    const net = pts - 2 * (rack.length - spentCount);
    if (net > best.net || (net === best.net && pts > best.points)) {
      best = { words: chainWords.slice(), points: pts, net };
    }
  };
  for (const w1 of pool) {
    const rem1 = subtractCounts(start, w1, '');
    consider([w1], w1.length);
    const link1 = w1[w1.length - 1];
    for (const w2 of pool) {
      if (w2[0] !== link1 || !spellable(w2, rem1, link1)) continue;
      const rem2 = subtractCounts(rem1, w2, link1);
      consider([w1, w2], w1.length + w2.length - 1);
      const link2 = w2[w2.length - 1];
      for (const w3 of pool) {
        if (w3[0] !== link2 || !spellable(w3, rem2, link2)) continue;
        consider([w1, w2, w3], w1.length + w2.length + w3.length - 2);
      }
    }
  }
  return { words: best.words, spent: chainTilesForRack(best.words, rack), points: best.points };
}

// Copy letter counts minus the tiles a word spends. The link letter is
// free: it was already spent by the word before it.
function subtractCounts(counts, word, freeLetter) {
  const next = Object.assign({}, counts);
  for (let i = 0; i < word.length; i++) {
    if (i === 0 && freeLetter && word[i] === freeLetter) continue;
    next[word[i]] = (next[word[i]] || 0) - 1;
  }
  return next;
}

// A word is legal as the next chain word when it is a real word and, past
// the first word, starts with the previous word's last letter.
function chainWordIsLegal(word, previousWord) {
  if (!WORD_SET.has(word)) return { ok: false, reason: 'not in the word list' };
  if (word.length < 2) return { ok: false, reason: 'too short — 2 letters minimum' };
  if (previousWord && word[0] !== previousWord[previousWord.length - 1]) {
    return { ok: false, reason: 'must start with ' + previousWord[previousWord.length - 1] };
  }
  return { ok: true };
}

// Demo racks for the ?shot= presets: every one spells a real two-word
// chain, so the build and results screenshots always show real words.
const PRESET_RACKS = [
  { rack: ['D', 'R', 'A', 'W', 'I', 'N', 'D'], chain: ['DRAW', 'WIND'] },
  { rack: ['G', 'A', 'M', 'E', 'A', 'R', 'N'], chain: ['GAME', 'EARN'] },
  { rack: ['S', 'T', 'A', 'R', 'A', 'I', 'N'], chain: ['STAR', 'RAIN'] },
  { rack: ['C', 'A', 'T', 'A', 'P'], chain: ['CAT', 'TAP'] },
  { rack: ['S', 'U', 'N', 'N', 'E', 'T'], chain: ['SUN', 'NET'] },
  { rack: ['S', 'E', 'A', 'A', 'R', 'T'], chain: ['SEA', 'ART'] },
  { rack: ['D', 'O', 'G', 'G', 'O', 'T'], chain: ['DOG', 'GOT'] },
  { rack: ['B', 'E', 'E', 'E', 'L'], chain: ['BEE', 'EEL'] },
  { rack: ['H', 'E', 'N', 'N', 'E', 'S', 'T'], chain: ['HEN', 'NEST'] },
  { rack: ['C', 'A', 'K', 'E', 'E', 'A', 'T'], chain: ['CAKE', 'EAT'] },
  { rack: ['W', 'O', 'R', 'D', 'D', 'O', 'G'], chain: ['WORD', 'DOG'] },
  { rack: ['F', 'A', 'S', 'T', 'T', 'A', 'P'], chain: ['FAST', 'TAP'] },
  { rack: ['P', 'I', 'G', 'G', 'O', 'T'], chain: ['PIG', 'GOT'] },
  { rack: ['M', 'I', 'C', 'E', 'E', 'E', 'L'], chain: ['MICE', 'EEL'] }
];
