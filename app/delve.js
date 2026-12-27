// Delving: a dungeon, cave or mine that fills in a room at a time as you go, after Caves & Catacombs by Gustavo
// Coelho (CC BY-SA 4.0), in Inkwell's own words. Each way on is rolled when you take it: a passage or a room, its
// size, what's in it, and its exits. The last room of the dungeon is the end, and something guards it.
// Everything is written into the log as it happens:
//   [Dungeon:The Crypt of Malice|Catacombs|7]       the dungeon, what kind, and how many rooms (a bare tag: back in)
//   [Room:0,-1|Room|Medium|A table|exits N S]     a room on the dungeon's grid, what it is, and its ways on
//   [Room:0,-1|searched] [Room:0,-1|way E]        searched; a hidden way found
//   [Room:0,0]                                    the party walks back to a room it knows (one for each room on a walk)
// Until the end is found a way into the unknown always stays open somewhere: a room that would leave none opens one.
//   [Party:Ash|Bryn|Cole]                         who went in this time (PCs and NPCs); a dungeon needs two or more
//   (dungeon over: reached the end) / (dungeon over: came back out)
// Fights go to the Combat tab like any other encounter, and traps and stuck ways are saves by the campaign's rules.
// It loads after index.html's own script and uses its helpers.
(() => {
  const DIRS = { N: ['north', 0, -1], E: ['east', 1, 0], S: ['south', 0, 1], W: ['west', -1, 0] };
  const BACK = { N: 'S', S: 'N', E: 'W', W: 'E' };
  // Caves and lairs are natural caves, mines are mines, the rest are built: their rooms, passages and ways on differ
  const build = kind => /cave|lair/i.test(kind) ? 'cave' : /mine/i.test(kind) ? 'mine' : 'built';
  const WORDS = { built: ['room', 'corridor'], cave: ['cavern', 'passage'], mine: ['gallery', 'tunnel'] };
  const GROUP = kind => /crypt|catacomb|tomb/i.test(kind) ? 'Tombs' : /temple/i.test(kind) ? 'Temples' : /mine/i.test(kind) ? 'Mines'
    : /cave|lair|sewer/i.test(kind) ? 'Caves' : 'Strongholds';
  const THINGS = { built: 'Things in Rooms', cave: 'Things in Caves', mine: 'Things in Mines' };
  const STRANGE = { built: 'Strange Rooms', cave: 'Cave Wonders', mine: 'Mine Wonders' };
  const TRAPS = { built: 'Traps', cave: 'Cave Hazards', mine: 'Mine Hazards' };
  // What's in the way when you take an exit (2d6), and what you can do about it
  const WAYS = {
    built: [[6, 'an open door'], [10, 'a locked door'], [12, 'a stuck door']],
    cave: [[8, 'an open way'], [10, 'a tight squeeze'], [12, 'a fall of rubble']],
    mine: [[8, 'a timbered tunnel'], [10, 'a collapsed tunnel'], [12, 'a flooded drift']]
  };
  // [how, button, stat]. Two failures at the same way and it won't give.
  const TRIES = {
    'a locked door': [['pick', 'Pick the lock', 'DEX'], ['force', 'Force it', 'STR']],
    'a stuck door': [['force', 'Force it', 'STR']],
    'a tight squeeze': [['squeeze', 'Squeeze through', 'DEX']],
    'a fall of rubble': [['dig', 'Clear it', 'STR']],
    'a collapsed tunnel': [['dig', 'Dig through', 'STR']],
    'a flooded drift': [['wade', 'Wade through', 'STR']]
  };
  // Each way of getting through: loud (a wandering check at worse odds, pass or fail), slow (time off the torch), what
  // it looks like in the log, and what failing costs on top of the way staying shut.
  const HOW = {
    pick: { slow: true, act: 'picks at the lock', pass: 'the lock clicks open', fail: 'the lock holds' },
    force: { loud: true, act: 'puts a shoulder to the door', pass: 'the door bursts open, loudly', fail: 'the door holds, and the shoulder takes it', hurt: 'd4' },
    squeeze: { act: 'squeezes into the gap', pass: 'you wriggle through', fail: 'you stick fast, and scrape yourself backing out', hurt: 'd4' },
    dig: { loud: true, slow: true, act: 'digs at the rubble', pass: 'you dig a way through', fail: 'more comes down: still blocked' },
    wade: { act: 'wades into the water', pass: 'you wade across', fail: 'the water knocks you off your feet', hurt: 'd4', soak: true }
  };
  // What helps: the right tools in a PC's own gear, or a skill or calling that fits. Picking a lock or a trap with
  // no tools is harder, and fine work is harder in the dark.
  const HELP = {
    pick: [/lock ?picks?|thieves'? tools|skeleton key/i, /thie|burglar|rogue|lock/i],
    disarm: [/lock ?picks?|thieves'? tools/i, /thie|burglar|rogue|trap/i],
    force: [/crowbar|pry ?bar/i, /strong|athlet|brawn/i],
    dig: [/shovel|spade|pick-? ?axe|mattock|crowbar/i, /miner|digg|labou?r/i],
    wade: [/rope|pole/i, /swim/i],
    squeeze: [null, /acrobat|climb|nimble|contortion/i],
    dodge: [null, /acrobat|nimble|dodg/i],
    search: [null, /search|scout|track|percep|notic|keen/i]
  };
  const PICKS = /lock ?picks?|thieves'? tools/i;
  const TIME = 10; // minutes a slow job takes off a torch that burns by minutes
  const SIZES = ['Tiny', 'Small', 'Medium', 'Medium', 'Large', 'Huge'];
  const lower = t => t.replace(/^./, c => c.toLowerCase());
  const pick = l => l[Math.min(l.length, Math.max(1, rnd(l.length))) - 1];
  const roll = (t, dice) => { const T = typeof t === 'string' ? findTable(t) : t; if (!T) return null; const r = rollOn(T); dice.push(...r.dice); return r; };
  // a trap's damage dice are rolled only if the save fails, so its table is read without rolling them
  const rawRoll = (name, dice) => { const T = findTable(name); if (!T) return null; const v = d(T.n, dice, T.s), e = T.entries.find(e => v >= e.lo && v <= e.hi); return e && { text: e.text, roll: `${T.die}=${v}` }; };
  const d = (n, dice, s = 6) => { let v = 0; for (let i = 0; i < n; i++) { const x = rnd(s); dice.push({ s, v: x }); v += x; } return v; };

  const MARKS = /^(searched|tried\s+\S+|way\s+[NESW]|door\s+[NESW]\s+.+)$/i;
  // where the last move happened: the last room tag that isn't just a mark on a room
  const lastMove = v => { let at = -1; for (const m of v.matchAll(/\[Room:\s*-?\d+\s*,\s*-?\d+\s*(?:\|([^\]\n]*))?\]/g)) { const vals = (m[1] || '').split('|').map(x => x.trim()).filter(Boolean); if (!vals.length || !vals.every(x => MARKS.test(x))) at = m.index; } return at; };

  /* ---------- reading the log ---------- */
  // Every dungeon in the log, by name, with its rooms; and the one you're in now, if any
  function read(text = editor.value) {
    const all = new Map();
    let cur = null, n = 0, prev = 0, entries = 0;
    for (const m of text.matchAll(/\[Dungeon:\s*([^|\]\n]+?)\s*(?:\|([^|\]\n]*)\|(\d+))?\]|\[Room:\s*(-?\d+)\s*,\s*(-?\d+)\s*(?:\|([^\]\n]*))?\]|^\(dungeon over: ([^)\n]+)\)$|^\(note: .+? lights a torch[^)\n]*\)$|^\(note: the torch (?:burns|gutters) out\)$|^\(note: you go on in the dark\)$|\[Party:\s*([^\]\n]*)\]|^@ (.+?) (?:looks|searches) for a hidden way\b|^\(note: (?:the party rests |rest due:|you pushed on without resting|you get away\)|the fight is over: you got away\)|(?:it catches|they catch) you, and strike)[^\n]*$/gm)) {
      n++;
      // the lines since the last thing read: a new room's own lines (what's in it) are there
      const chunk = text.slice(prev, m.index); prev = m.index + m[0].length;
      if (m[1]) {
        const name = m[1].trim(), g = all.get(name) || { name, kind: m[2] || '', size: +m[3] || 7, rooms: new Map(), over: '', at: '0,0', visits: 0 };
        if (m[2]) { g.kind = m[2]; g.size = +m[3]; const sw = [...chunk.slice(-400).matchAll(/Size: (?:2d6=\d+ -> )?(Small|Medium|Large|Huge), \d+ rooms?/g)].pop(); if (sw) g.sizeWord = sw[1]; }
        g.over = ''; g.at = '0,0'; g.lit = 0; g.since = 0; g.from = m.index; g.everLit = false; g.dark = false; g.party = null;
        // resting: rooms moved since the last rest (or going in), a flight since then, rest due notes and pushes on
        g.entry = ++entries; g.rests = 0; g.moves = 0; g.fled = false; g.dueN = 0; g.chased = false; g.sinceDue = 0; g.pushed = 0;
        all.set(name, g); cur = g;
      } else if (m[4] != null && cur) {
        const k = `${+m[4]},${+m[5]}`, vals = (m[6] || '').split('|').map(v => v.trim()).filter(Boolean), fresh = !cur.rooms.has(k);
        const r = cur.rooms.get(k) || { x: +m[4], y: +m[5], word: '', bits: [], exits: [], searched: false, end: false, n: cur.rooms.size };
        for (const v of vals) {
          let x;
          if ((x = v.match(/^exits?\s*(.*)$/i))) r.exits = [...new Set([...r.exits, ...x[1].split(/[\s,]+/).filter(e => DIRS[e])])];
          else if ((x = v.match(/^way\s+([NESW])$/i))) { r.exits = [...new Set([...r.exits, x[1].toUpperCase()])]; r.hidden = [...new Set([...(r.hidden || []), x[1].toUpperCase()])]; }
          else if (/^searched$/i.test(v)) r.searched = true;
          else if ((x = v.match(/^door\s+([NESW])\s+(.+)$/i))) { r.doors = r.doors || {}; r.doors[x[1].toUpperCase()] = x[2]; }
          else if ((x = v.match(/^tried\s+([NESW]|way)$/i))) { r.tried = r.tried || {}; r.tried[x[1]] = (r.tried[x[1]] || 0) + 1; }
          else if (/^the end$/i.test(v)) r.end = true;
          else if (!r.word) r.word = v;
          else if (!r.bits.includes(v)) r.bits.push(v);
        }
        // what the room held when it was found (a lair, a trap, a thing, a wonder, nothing): treasure follows it
        if (fresh && r.word) r.held = r.end ? 'lair' : heldIn(chunk);
        cur.rooms.set(k, r);
        // searched, tried and hidden-way tags note something about a room; only the others move you
        if (!vals.length || !vals.every(v => MARKS.test(v))) { cur.at = k; cur.since++; cur.moves++; if (cur.dueN) cur.sinceDue++; }
      } else if (m[7] && cur) { cur.over = m[7]; cur = null; }
      else if (m[8] != null) { if (cur) cur.party = m[8].split('|').map(x => x.trim()).filter(Boolean); }
      // who has looked for a hidden way in the room the party was in then (once each, a room)
      else if (m[9] != null) { const r = cur && cur.rooms.get(cur.at); if (r) { r.looked = r.looked || []; if (!r.looked.includes(m[9].trim())) r.looked.push(m[9].trim());
        // one cycle: each person once; the first try pays the time and the wandering check, the rest ride on it
        const nm = m[9].trim(); r.cyc = r.cyc && r.cyc.length && !r.cyc.includes(nm) ? [...r.cyc, nm] : [nm]; } }
      // a rest settles everything owed; the clock starts again from it
      else if (cur && /^\(note: the party rests /.test(m[0])) { cur.rests++; cur.moves = 0; cur.fled = false; cur.dueN = 0; cur.chased = false; cur.sinceDue = 0; cur.pushed = 0; }
      else if (cur && /^\(note: rest due:/.test(m[0])) { if (!cur.dueN) cur.sinceDue = 0; cur.dueN++; if (/after the chase/.test(m[0])) cur.chased = true; }
      else if (cur && /^\(note: you pushed on without resting/.test(m[0])) cur.pushed++;
      else if (cur && /^\(note: (you get away|the fight is over: you got away|(it catches|they catch) you)/.test(m[0])) cur.fled = true;
      else if (cur && /lights a torch|light a torch/.test(m[0])) { cur.lit = n; cur.since = 0; cur.litAt = m.index; cur.everLit = true; }
      else if (cur && /go on in the dark/.test(m[0])) cur.dark = true;
      else if (cur && /torch (burns|gutters) out/.test(m[0])) cur.lit = 0;
    }
    return { all, cur };
  }
  const current = () => read().cur;
  const roomsDone = g => [...g.rooms.values()].filter(r => !isPassage(g, r) && r.word !== 'The way in').length;
  const isPassage = (g, r) => r.word.toLowerCase() === WORDS[build(g.kind)][1];

  /* ---------- ways on, across the whole map ---------- */
  // A dungeon never shuts you in while its end is still to find: a way not yet taken stays open somewhere, and a room
  // that is walled in has a hidden way a search can find. The map is joined where either room has a way to the other.
  const cell = (q, e) => `${q.x + DIRS[e][1]},${q.y + DIRS[e][2]}`;
  const shutWay = (q, e) => ((q.tried || {})[e] || 0) >= 2;
  // ways from a room into the unknown that can still be taken
  const openWays = (g, q) => q.exits.filter(e => !g.rooms.has(cell(q, e)) && !shutWay(q, e));
  // walls with nothing known beyond them: where a hidden way can be
  const walls = (g, q) => Object.keys(DIRS).filter(e => !q.exits.includes(e) && !g.rooms.has(cell(q, e)));
  const ended = g => [...g.rooms.values()].some(r => r.end);
  const stranded = g => !ended(g) && ![...g.rooms.values()].some(q => openWays(g, q).length);
  const links = (g, q) => Object.keys(DIRS).map(e => [e, g.rooms.get(cell(q, e))]).filter(([e, o]) => o && (q.exits.includes(e) || o.exits.includes(BACK[e]))).map(([, o]) => o);
  // the shortest walk from one room to the nearest that passes the test: the rooms on the way, ending with it
  function route(g, from, test) {
    const seen = new Set([from]), q = [[from, []]];
    while (q.length) {
      const [at, path] = q.shift();
      for (const o of links(g, at)) {
        if (seen.has(o)) continue;
        seen.add(o);
        const p = [...path, o];
        if (test(o)) return p;
        q.push([o, p]);
      }
    }
    return null;
  }
  // where a passed hidden-way search leads when the room you're in is walled in: the nearest room with a blank wall
  const hiddenRoute = (g, r) => route(g, r, o => o.word !== 'The way in' && walls(g, o).length) || route(g, r, o => walls(g, o).length);
  // Looking for a hidden way: a d6 each, once per person per room, 1-2 finds it (White Box's rule for secret doors,
  // used for Cairn too). Under D&D rules an elf finds it on 1-4. In the dark, one less.
  const ELF = /\b(elf|elves|elven|elvish)\b/i;
  const isElf = c => statSet() === 'dnd' && ELF.test(['Class', 'About', 'Background', 'Skills', 'Abilities', 'Traits'].map(k => charField(c, k)).join(' '));
  const hiddenChance = (c, g) => Math.max(1, (isElf(c) ? 4 : 2) - (!g.lit || torchOut(g) ? 1 : 0));
  const chanceWords = g => { const dark = !g.lit || torchOut(g), n = dark ? 1 : 2; return `a d6, ${n === 1 ? '1' : '1-' + n} finds it${statSet() === 'dnd' ? ` (1-${n + 2} for an elf)` : ''}${dark ? ' in the dark' : ''}`; };

  /* ---------- torches ---------- */
  // A torch burns for a set number of real minutes of play, or for a set number of rooms: Settings says which
  const torchRule = () => { const t = (typeof defaults === 'function' && defaults().torch) || {}; return { by: t.by === 'rooms' ? 'rooms' : 'minutes', n: Math.max(1, +t.n || (t.by === 'rooms' ? 6 : 60)) }; };
  const burnKey = () => 'inkwell:torch:' + (logCampaign() || logOneShot() || S.current);
  const burned = () => ls.get(burnKey(), 0);
  function torchLeft(g) {
    if (!g || !g.lit) return null;
    const t = torchRule();
    return t.by === 'rooms' ? Math.max(0, t.n - g.since) : Math.max(0, t.n * 60000 - burned());
  }
  // How far gone it is, so the dark can close in by stages: bright, half gone, low, almost out, and out. By rooms,
  // the torch lights the rooms you go into after lighting it; in the last of them it goes out as you move on.
  const STAGES = ['bright', 'half', 'low', 'last', 'out'];
  function torchStage(g) {
    if (!g) return null;
    if (!g.lit) return 'out';
    const t = torchRule(), left = torchLeft(g);
    if (t.by === 'rooms') {
      if (g.since > t.n) return 'out';
      if (left === 0) return 'last';
      return left === 1 || left / t.n <= 0.25 ? 'low' : left / t.n <= 0.5 ? 'half' : 'bright';
    }
    const all = t.n * 60000;
    return left <= 0 ? 'out' : left <= Math.max(120000, all * 0.1) ? 'last' : left <= all * 0.25 ? 'low' : left <= all * 0.5 ? 'half' : 'bright';
  }
  const torchOut = g => g && g.lit && torchStage(g) === 'out';
  const OUT_NOTES = ['(note: the torch burns out)', '(note: the dark closes in)'];
  const STAGE_NOTE = { half: () => '(note: the torch is half burnt)', low: () => '(note: the torch burns low, and the dark creeps closer)',
    last: () => torchRule().by === 'rooms' ? '(note: the torch gutters: it will go out when you move on)' : '(note: the torch gutters: it is almost out)' };
  // The warnings the log hasn't had yet for this torch: only the worst one, so a long gap doesn't write all three
  function torchNotes(g, planned = []) {
    if (!g || !g.lit) return [];
    const st = torchStage(g), seen = editor.value.slice(g.litAt || 0) + '\n' + planned.join('\n');
    if (/^\(note: the torch burns out\)$/m.test(seen)) return [];
    if (st === 'out') return OUT_NOTES;
    const done = /^\(note: the torch gutters:/m.test(seen) ? 3 : /^\(note: the torch burns low,/m.test(seen) ? 2 : /^\(note: the torch is half burnt\)$/m.test(seen) ? 1 : 0;
    const rank = STAGES.indexOf(st);
    return rank >= 1 && rank > done ? [STAGE_NOTE[st]()] : [];
  }
  // played time burns the torch while one is lit underground; the torch on screen keeps up as the minutes go
  function burn(ms) {
    const g = current();
    if (!g || torchRule().by !== 'minutes') return;
    // the dungeon's own clock runs lit or dark: an hour of it and a rest comes due (shown at once, written with the next move)
    const due = !!restDue(g);
    tick(g, ms);
    if (!!restDue(g) !== due) setTimeout(() => { paintTorch(); if (!document.body.classList.contains('typing')) paintNext(); });
    if (!g.lit) return;
    const was = torchWords(g) + torchStage(g);
    ls.set(burnKey(), burned() + ms);
    if (torchWords(g) + torchStage(g) !== was) setTimeout(paintTorch);
  }
  const torchWords = g => {
    const st = torchStage(g);
    if (st === 'out') return 'In the dark';
    const left = torchLeft(g), t = torchRule();
    if (t.by === 'rooms') return st === 'last' ? 'Torch: last room, it goes out when you move on' : `Torch: ${plural(left, 'room')} left`;
    return `Torch: ${Math.ceil(left / 60000)} min left`;
  };
  // How much is left, out of 12 (or one a room, for a short torch)
  function torchBar(g) {
    const t = torchRule(), lit = g.lit && !torchOut(g), left = lit ? torchLeft(g) : 0;
    if (t.by === 'rooms' && t.n <= 12) return { n: t.n + 1, on: lit ? left + 1 : 0 };
    const all = t.by === 'rooms' ? t.n + 1 : t.n * 60000, have = t.by === 'rooms' ? left + 1 : left;
    return { n: 12, on: lit ? Math.max(1, Math.ceil(have / all * 12)) : 0 };
  }
  const TORCH_HEAD = { bright: 'Torch lit', half: 'Torch half gone', low: 'Torch burning low', last: 'Torch almost out', out: 'Dark' };
  // A torch on a stick whose flame shrinks as it burns down; out, a wisp of smoke
  function torchIcon(st) {
    const k = { bright: 1, half: 0.78, low: 0.56, last: 0.34 }[st];
    const flame = k ? `<path transform="translate(17 22) scale(${k})" d="M0 0 C-9 -2 -10 -12 -4 -20 C-3 -14 0 -14 0 -18 C2 -24 6 -26 5 -30 C11 -22 12 -6 0 0 Z" fill="currentColor"/>`
      : '<path d="M17 18 q-4 -4 0 -8 q4 -4 0 -8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/>';
    return `<svg viewBox="0 0 34 48" aria-hidden="true">${flame}<path d="M12 23 H22 L19 46 H15 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 27 H22" stroke="currentColor" stroke-width="2"/></svg>`;
  }
  // The torch, big, at the top of the Dungeon screen: the look changes as the dark closes in
  function torchGauge(g) {
    const st = torchStage(g), b = torchBar(g), t = torchRule();
    const sub = st === 'out' ? (g.lit || g.everLit || g.dark ? 'No light: you can\'t search, and things find you more often.' : 'No torch lit yet.')
      : torchWords(g).replace(/^Torch: /, '').replace(/^./, c => c.toUpperCase()) + '.';
    return `<div id="dgTorch" class="torch t-${st}" role="status" title="A torch burns for ${t.by === 'rooms' ? plural(t.n, 'room') : `${t.n} minutes of play`} (Settings)"><div class="tin">${torchIcon(st)}<div class="ttext"><b class="tw">${TORCH_HEAD[st]}</b>`
      + `<span class="tbar">${Array.from({ length: b.n }, (_, i) => `<i${i < b.on ? ' class="on"' : ''}></i>`).join('')}</span><span class="tleft">${esc(sub)}</span>${restTag(g)}</div></div></div>`;
  }
  // the rest owed, as a black tag under the torch (and on the log's status line)
  const restTag = g => { const r = restDue(g); return r ? `<span class="trest sbadge">${esc(restWords(r))}</span>` : ''; };
  const torchStatus = g => { const st = torchStage(g), b = torchBar(g); return `<span class="tstat t-${st}"><b>Torch</b>${st === 'out' ? 'In the dark' : `<span class="boxes">${'■'.repeat(b.on)}${'□'.repeat(b.n - b.on)}</span> ${esc(torchWords(g).replace(/^Torch: /, ''))}`}</span>`; };
  // between moves (the minutes going by), the torch on screen is redrawn in place, never the buttons
  function paintTorch() {
    const g = current();
    if (!g) return;
    const big = $('#dgTorch'), small = $('#turnStatus .tstat');
    if (big) big.outerHTML = torchGauge(g);
    if (small) small.outerHTML = torchStatus(g);
  }
  // whoever went in with the most torches lights one; none left, you're in the dark
  function lightTorch() {
    const c = delvers().filter(c => torches(c) > 0).sort((a, b) => torches(b) - torches(a))[0];
    if (!c) return '(note: no torches left: you are in the dark)';
    setTorches(c, torches(c) - 1); renderParty();
    ls.set(burnKey(), 0);
    return `(note: ${c.name} lights a torch: ${torches(c)} torch${torches(c) === 1 ? '' : 'es'} left)`;
  }

  /* ---------- resting ---------- */
  // Underground, every hour (six turns) the party must stop and rest a turn, still and quiet; after running from
  // something (a flight or a chase) the rest is two turns. By minutes, a turn is ten minutes of play on the dungeon's
  // own clock (kept beside the torch's, lit or dark); by rooms, each room is a turn. The log is the record: a
  // "(note: rest due: ...)" when it comes due, "(note: the party rests a turn)" when they rest, which starts the clock
  // again. Push on two turns past the warning and everyone takes a Fatigue, then once more for each hour after. Old logs
  // with none of these lines start rested: the warning always comes first.
  const TURN = TIME * 60000, HOUR = 6;
  const clockKey = () => 'inkwell:dclock:' + (logCampaign() || logOneShot() || S.current);
  // one clock per visit and rest: a new visit or a rest starts it at nothing
  const clockId = g => `${g.name}@${g.entry}#${g.rests}`;
  const clockOf = g => { const v = ls.get(clockKey(), null); return v && v.id === clockId(g) ? v : { id: clockId(g), ms: 0 }; };
  function tick(g, ms) { if (!g || torchRule().by !== 'minutes') return; const v = clockOf(g); v.ms += ms; ls.set(clockKey(), v); }
  // turns since the last rest (or going in)
  const turnsOf = g => torchRule().by === 'rooms' ? g.moves : Math.floor(clockOf(g).ms / TURN);
  // turns since the warning was written: by rooms from the log, by minutes from the clock as it stood then
  const pastDue = g => !g.dueN ? 0 : torchRule().by === 'rooms' ? g.sinceDue : Math.floor((clockOf(g).ms - (clockOf(g).due || 0)) / TURN);
  function restDue(g) {
    if (!g || (turnsOf(g) < HOUR && !g.fled)) return null;
    return { n: g.fled ? 2 : 1, chase: !!g.fled };
  }
  const restWords = r => r.chase ? 'Rest due: 2 turns, after the chase' : 'Rest due: the party must rest a turn';
  // The warning the log hasn't had yet (one when it comes due, one more after a chase). Callers write it at once, so
  // the clock notes when it was given.
  function restNotes(g, planned = []) {
    const r = restDue(g);
    if (!r || /^\(note: rest due:/m.test(planned.join('\n')) || (g.dueN && !(r.chase && !g.chased))) return [];
    if (!g.dueN && torchRule().by === 'minutes') { const v = clockOf(g); v.due = v.ms; ls.set(clockKey(), v); }
    return [`(note: ${lower(restWords(r))})`];
  }
  // the party as it will be once it has gone n rooms on (by rooms, each is a turn)
  const movedOn = (g, n) => torchRule().by === 'rooms' ? { ...g, moves: g.moves + n, sinceDue: g.sinceDue + (g.dueN ? n : 0) } : g;
  // Moving on with the warning two turns old: everyone tires, once, then again an hour later
  function pushLines(g) {
    if (!g || !g.dueN || !restDue(g) || pastDue(g) < 2 + HOUR * g.pushed) return [];
    const tags = fatigueLine(delvers(), 1);
    return ['(note: you pushed on without resting: everyone takes a Fatigue)', ...(tags ? [tags] : [])];
  }

  /* ---------- treasure ---------- */
  // How deep a room is, in steps from 1: a step deeper for every three rooms between it and the way in, as far as the
  // dungeon's size goes (small 1, medium 2, large 3, huge 4); the end is always the deepest. Depth is worked out here
  // and nowhere else, so floors can feed it later.
  const FLOORS = { Small: 1, Medium: 2, Large: 3, Huge: 4 };
  const sizeOf = g => g.sizeWord || (g.size <= 10 ? 'Small' : g.size <= 14 ? 'Medium' : g.size <= 24 ? 'Large' : 'Huge');
  function depth(g, r) {
    const most = FLOORS[sizeOf(g)];
    if (!r || r.end) return most;
    const way = [...g.rooms.values()].find(o => o.word === 'The way in'), path = way && (way.x !== r.x || way.y !== r.y) ? route(g, way, o => o.x === r.x && o.y === r.y) : [];
    return Math.min(most, 1 + Math.floor((path ? path.length : 0) / 3));
  }
  // What a room held when found, from its own "In it:" line: a lair, a trap, a thing, a wonder, or nothing
  function heldIn(chunk) {
    const m = [...chunk.matchAll(/^ {2}In it: (.+?) -> (.+)$/gm)].pop();
    if (!m || /^nothing$/i.test(m[2])) return 'empty';
    if (/^something lives here$/i.test(m[2])) return 'lair';
    const c = m[1].match(/^d6=(\d+),/);
    // the end's line has no d6 for what's in it: it is guarded
    if (!c) return 'lair';
    return +c[1] <= 2 ? 'thing' : +c[1] === 6 ? 'strange' : 'trap';
  }
  // the chance of treasure on a d6, by what the room held
  const CHANCE = { lair: [4, 'something lived here'], trap: [3, 'a trap'], strange: [3, 'a strange place'], thing: [2, 'a quiet room'], empty: [2, 'a quiet room'] };
  // valuables and the rare find, by the campaign's money (so by genre); each is written with its worth, for the shop
  const VALUABLES = {
    gp: ['A garnet', 'A pearl', 'A lump of amber', 'A silver ring', 'A gold brooch', 'A jewelled cup'],
    dollars: ['A gold nugget', 'A silver locket', 'A gold watch chain', 'A turquoise ring', 'A pouch of gold dust', 'A pearl stickpin'],
    pounds: ['A cameo brooch', 'A silver crucifix', 'A jet mourning ring', 'A string of pearls', 'A gold signet ring', 'A jewelled snuffbox'],
    credits: ['A raw crystal', 'A platinum bar', 'An alien pearl', 'A jewelled pin', 'A vial of rare isotope', 'A carved bone figure'],
    scrip: ['A gold wedding ring', 'A sealed bottle of whisky', 'A working wristwatch', 'A silver lighter', 'A jar of real coffee', 'A box of clean medicine']
  };
  const RARE = { gp: ['Magic', 'A charm of unknown power'], dollars: ['Rare', 'A carved idol nobody can place'], pounds: ['Rare', 'A relic, warm to the touch'],
    credits: ['Rare', 'A piece of alien tech'], scrip: ['Rare', 'Old-world tech that still hums'] };
  const upTo = n => n === 1 ? '1' : `1-${n}`;
  // Treasure, rolled in the open: whether there is any (by what the room held), then coins (d6 x depth + 4), valuables
  // (d6 of 1 to the depth: worth d6 x depth + 1) and a rare find (d20 of 1, or 1-2 from depth 3: worth d6 x 10 x
  // depth + 1). The prize at the end is always there, with 3d6 x depth + 4 in coin. Amounts are in the campaign's money,
  // balanced against the shop and the d20 + 10 kit (a find at depth 1 is about 20, a rare find three to four finds).
  const COIN = D => D + 4, WORTH = D => D + 1, RARE_WORTH = D => 10 * (D + 1), RARE_ON = D => Math.ceil(D / 2);
  function treasure(g, r, dice, prize = false) {
    const D = depth(g, r), cur = coin(), lines = [], finds = [];
    if (!prize) {
      const [n, why] = CHANCE[r.held] || CHANCE.empty, v = d(1, dice);
      lines.push(`  Treasure: d6=${v} (${upTo(n)}, ${why}, depth ${D}) -> ${v <= n ? 'Yes' : 'None'}`);
      if (v > n) return { lines, finds, depth: D };
    }
    const nd = prize ? 3 : 1, per = COIN(D), c = d(nd, dice);
    lines.push(`  Coins: ${nd === 1 ? '' : nd}d6=${c} x${per} -> ${c * per} ${cur}`);
    finds.push({ text: `${c * per} ${cur}` });
    const gv = d(1, dice);
    if (gv <= D) {
      const what = d(1, dice), w = d(1, dice), worth = w * WORTH(D), name = (VALUABLES[cur] || VALUABLES.gp)[what - 1];
      lines.push(`  Valuables: d6=${gv} (${upTo(D)}) -> d6=${what}, ${lower(name)}, worth d6=${w} x${WORTH(D)} -> ${worth} ${cur}`);
      finds.push({ text: `${name} worth ${worth} ${cur}` });
    } else lines.push(`  Valuables: d6=${gv} (${upTo(D)}) -> None`);
    const [label, rare] = RARE[cur] || RARE.gp, mv = d(1, dice, 20);
    if (mv <= RARE_ON(D)) {
      const w = d(1, dice), worth = w * RARE_WORTH(D);
      lines.push(`  ${label}: d20=${mv} (${upTo(RARE_ON(D))}) -> ${lower(rare)}, worth d6=${w} x${RARE_WORTH(D)} -> ${worth} ${cur}`);
      finds.push({ text: `${rare} worth ${worth} ${cur}` });
    } else lines.push(`  ${label}: d20=${mv} (${upTo(RARE_ON(D))}) -> None`);
    return { lines, finds, depth: D };
  }

  /* ---------- finding a way in ---------- */
  // Exploring sometimes turns up a way in (1 in 12). Rolls what kind and its name. On a hex map the ground has a say:
  // never in a settlement, and caves and mines only where the rock is (no mine out on the prairie).
  const SETTLED = /village|town|settlement|city|hamlet/i;
  const GROUND = { Caves: /canyon|hill|mesa|badland|wood|forest|desert|mountain|swamp|marsh|lake|ruin|crater|rock|ice|moor|jungle/i, Mines: /hill|mesa|canyon|badland|desert|mountain|rock|crater/i };
  function discover(dice, ground = '') {
    const K = findTable('Dungeon Kind');
    if (!K || (ground && SETTLED.test(ground))) return null;
    let k = null;
    for (let i = 0; i < 12 && !k; i++) { k = roll(K, dice); if (ground && GROUND[k.text] && !GROUND[k.text].test(ground)) k = null; }
    if (!k) return null;
    const D = findTable('Dungeon Dread'), L = findTable('Dungeon Look'), kind = k.text;
    const word = kind.replace(/s$/, '').replace(/^Catacomb$/, 'Catacombs');
    const name = D && (!L || rnd(2) === 1) ? `The ${word} of ${roll(D, dice).text}` : `The ${L ? roll(L, dice).text + ' ' : ''}${word}`;
    return { name, kind, line: `  Way in: ${k.roll} -> ${kind}: ${name}` };
  }
  // A way in where the party is: on a hex map, one found in this hex; anywhere else, one found since you last travelled
  function wayIn() {
    if (current()) return null;
    const { all } = read(), done = w => all.get(w.name) && /reached the end/.test(all.get(w.name).over);
    const parse = t => { const m = t.match(/^Way in: (.+) \(([^)]+)\)$/); return m && { name: m[1], kind: m[2] }; };
    if (hexMap()) { const h = partyHex(); const w = h && h.finds.map(parse).filter(Boolean).pop(); return w && !done(w) ? w : null; }
    const v = editor.value, travel = [...v.matchAll(/^\s*(?:T\d+-)?S\d+ \*Day \d+, \w+: Travel\*/gm)].pop();
    const m = [...v.slice(travel ? travel.index : 0).matchAll(/^\(note: a way in: (.+) \(([^)]+)\)\)$/gm)].pop();
    const w = m && { name: m[1], kind: m[2] };
    return w && !done(w) ? w : null;
  }

  /* ---------- going in ---------- */
  // The lines for going in: the dungeon the first time (its state, size and air), a torch, and the way in
  const SIZE_ROOMS = { Small: [1, 4], Medium: [1, 8], Large: [2, 12], Huge: [3, 16] };
  // party: the names of who goes in (PCs and NPCs), written straight after the dungeon's tag
  function enter(dice, w = wayIn(), size = '', party = []) {
    if (!w) return null;
    const { all } = read(), known = all.get(w.name), lines = [], who = party.length ? [`(note: going in: ${andList(party)})`, `[Party:${party.map(tagSafe).join('|')}]`] : [];
    if (known) lines.push(`(note: back into ${w.name})`, `[Dungeon:${w.name}]`, ...who);
    else {
      // how big, after Caves & Catacombs: 2d6, or the size you asked for
      const st = roll('Dungeon State', dice), sz = size ? null : d(2, dice), k = size || (sz <= 6 ? 'Small' : sz <= 9 ? 'Medium' : sz <= 11 ? 'Large' : 'Huge');
      const [nd, plus] = SIZE_ROOMS[k], rooms = d(nd, dice) + plus;
      const air = roll('Dungeon Air', dice);
      lines.push(`tbl: ${w.name}`, ...(st ? [`  State: ${st.roll} -> ${st.text}`] : []), `  Size: ${sz ? `2d6=${sz} -> ` : ''}${k}, ${rooms} rooms`,
        ...(air ? [`  Air: ${air.roll} -> ${air.text}`] : []), `[Dungeon:${w.name}|${w.kind}|${rooms}]`, ...who);
    }
    if (known) lines.push('[Room:0,0]');
    else { const e = 'NESW'[d(1, dice, 4) - 1]; lines.push(`  Way on: d4 -> ${DIRS[e][0]}`, `[Room:0,0|The way in|exits ${e}]`); }
    return { name: w.name, lines };
  }

  /* ---------- a new room ---------- */
  function newRoom(g, x, y, from, dice) {
    const b = build(g.kind), [roomW, passW] = WORDS[b], last = !ended(g) && roomsDone(g) >= g.size - 1;
    const lines = [], bits = [];
    const t = d(1, dice), passage = !last && t <= 2, word = passage ? passW : roomW;
    lines.push(`  What: d6=${t} -> ${passage ? 'A ' + passW : 'A ' + roomW}`);
    if (!passage) { const s = d(1, dice); bits.push(SIZES[s - 1]); lines.push(`  Size: d6=${s} -> ${SIZES[s - 1]}`); }
    let waiting = '';
    if (last) {
      // the end: guarded, always
      const th = roll(THINGS[b], dice);
      if (th) { bits.push(th.text); lines.push(`  In it: ${th.roll} -> ${th.text}`); }
      lines.push('(note: the end of the dungeon. Something guards it)');
      const gd = roll(`Guardians in ${GROUP(g.kind)}`, dice) || roll(`Encounters in ${GROUP(g.kind)}`, dice);
      if (gd) {
        const who = gd.text.replace(/\b\d*d\d+ \((\d+)\)/, '$1'), it = /^(A|An|The) /.test(who) && isBeastly(who);
        lines.push(`  Guardian: ${gd.roll} -> ${gd.text}`);
        waiting = `(note: the guardian: ${lowerFirst(who)}. ${it ? 'It won\'t' : 'They won\'t'} let you pass)`;
      }
    } else {
      const c = d(1, dice), what = passage ? (c <= 3 ? 'empty' : c <= 5 ? 'threat' : 'strange') : (c <= 2 ? 'thing' : c === 3 ? 'empty' : c <= 5 ? 'threat' : 'strange');
      if (what === 'empty') lines.push(`  In it: d6=${c} -> Nothing`);
      if (what === 'thing') { const th = roll(THINGS[b], dice); if (th) { bits.push(th.text); lines.push(`  In it: d6=${c}, ${th.roll} -> ${th.text}`); } }
      if (what === 'strange') { const s = roll(STRANGE[b], dice); if (s) { bits.push(s.text); lines.push(`  In it: d6=${c}, ${s.roll} -> ${s.text}`); } }
      if (what === 'threat') {
        const k = d(1, dice);
        if (k <= 4) {
          lines.push(`  In it: d6=${c}, d6=${k} -> Something lives here`);
          const met = meet(dice, findTable(`Encounters in ${GROUP(g.kind)}`), true);
          if (met) { lines.push(...met.lines.slice(0, -1)); waiting = met.lines[met.lines.length - 1]; }
        } else {
          const tr = rawRoll(TRAPS[b], dice);
          if (tr) { lines.push(`  In it: d6=${c}, ${tr.roll} -> ${tr.text}`); waiting = trapNote(tr.text); }
        }
      }
    }
    // the ways on: a room rolls twice, a passage once (1 and 6: none); the way you came is always one
    const exits = new Set([BACK[from]]);
    let wayBack = '';
    if (!last) {
      const n = passage ? 1 : 2, got = [];
      for (let i = 0; i < n; i++) { const e = d(1, dice); got.push(e); const k = [null, 'N', 'E', 'W', 'S', null][e - 1]; if (k) exits.add(k); }
      const on = [...exits].filter(e => e !== BACK[from]);
      // the dungeon can't shut itself before its end: if no way into the unknown is left anywhere, one opens here
      const here = `${x},${y}`, blank = Object.keys(DIRS).filter(e => !g.rooms.has(`${x + DIRS[e][1]},${y + DIRS[e][2]}`));
      const elsewhere = !ended(g) && [...g.rooms.values()].some(q => openWays(g, q).some(e => cell(q, e) !== here));
      let forced = '';
      if (!ended(g) && !elsewhere && !on.some(e => blank.includes(e))) {
        if (blank.length) { forced = pick(blank); exits.add(forced); }
        else {
          // boxed in by rooms you know: the way opens back in the nearest room with a blank wall
          const src = g.rooms.get(cell({ x, y }, BACK[from])), open = o => walls(g, o).filter(e => cell(o, e) !== here);
          const to = src && (open(src).length ? src : ((route(g, src, o => o.word !== 'The way in' && open(o).length) || route(g, src, o => open(o).length) || []).pop()));
          if (to) { const e = pick(open(to)); wayBack = `[Room:${to.x},${to.y}|way ${e}]`; forced = `${DIRS[e][0]}, back in ${desc(g, to)}`; }
        }
      }
      lines.push(`  Ways on: ${got.map(v => 'd6=' + v).join(', ')} -> ${on.length ? on.map(e => DIRS[e][0]).join(', ') : 'none'}${forced ? `; no other way is left, so one opens ${DIRS[forced] ? DIRS[forced][0] : forced}` : ''}`);
    }
    lines.push(`[Room:${x},${y}|${word.replace(/^./, c => c.toUpperCase())}${bits.map(b => '|' + tagSafe(b)).join('')}${last ? '|the end' : ''}|exits ${[...exits].join(' ')}]`);
    if (wayBack) lines.push(wayBack);
    if (waiting) lines.push(waiting);
    return lines;
  }
  // "A hidden pit (DEX d6)" -> the save it calls for, and what failing costs
  function trapNote(text) {
    const m = text.match(/^(.+?)\s*\((STR|DEX|WIL)\s+([^)]+)\)$/);
    if (!m) return `(note: ${lower(text)})`;
    const stat = statFor(m[2]), cost = /fatigue/i.test(m[3]) ? 'a Fatigue' : `${m[3]} damage`;
    return `(note: ${lower(m[1])}: ${stat} save, or ${cost})`;
  }

  /* ---------- what's waiting on you ---------- */
  // A trap not yet faced, or a way on not yet got through, since the last room tag
  function waiting(g) {
    if (!g) return null;
    const v = editor.value, tail = v.slice(Math.max(0, lastMove(v)));
    const trap = [...tail.matchAll(/^\(note: (.+?): (STR|DEX|WIL|WIS|CON) save, or (.+?)\)$/gm)].pop();
    // any outcome after it (=> ..., or the old notes) means it's been faced
    if (trap && !/^(\(note: (you avoid it|.+ takes .+|everyone takes a Fatigue)\)|=> .+)$/m.test(tail.slice(trap.index + trap[0].length))) return { trap: trap[1], stat: trap[2], cost: trap[3] };
    const way = [...tail.matchAll(/^\(note: the way (north|east|south|west): (.+?)\)$/gm)].pop();
    if (way && !/^\(note: (through|you leave the way|the way \w+ won't give)/m.test(tail.slice(way.index + way[0].length))) return { dir: Object.keys(DIRS).find(k => DIRS[k][0] === way[1]), what: way[2] };
    return null;
  }

  // The guardian, when you're in its room and it's still in the way: faced on the encounter screen like anything met
  function guardHere() { const g = current(), r = g && g.rooms.get(g.at), gd = r && r.end && guardian(); return gd && !gd.beaten ? gd : null; }
  // The guardian of the end, and whether it's been dealt with: beaten in a fight, run off, got past, or marked beaten
  function guardian() {
    const v = editor.value, m = [...v.matchAll(/^\(note: the guardian: (.+?)\. (It|They) won't let you pass\)$/gm)].pop();
    if (!m) return null;
    const after = v.slice(m.index + m[0].length);
    return { who: m[1], it: m[2] === 'It', at: m.index, beaten: /^\(note: (the fight is over: (your side won|they ran)|you get past the guardian|the guardian is beaten)\)/m.test(after) };
  }

  /* ---------- the panel ---------- */
  // "the medium room", "the corridor", "the way in": short enough for a button
  const short = r => r.word === 'The way in' ? 'the way in' : `the ${r.bits[0] && SIZES.includes(r.bits[0]) ? r.bits[0].toLowerCase() + ' ' : ''}${r.word.toLowerCase()}`;
  const desc = (g, r) => r.word === 'The way in' ? 'the way in' : `${r.bits[0] && SIZES.includes(r.bits[0]) ? `a ${r.bits[0].toLowerCase()} ${r.word.toLowerCase()}` : `a ${r.word.toLowerCase()}`}${r.bits.filter(b => !SIZES.includes(b)).map(b => `, ${lower(b)}`).join('')}`;
  function step() {
    const g = current(), r = g && g.rooms.get(g.at);
    if (!g || !r) return null;
    const w = waiting(g);
    // on the Dungeon screen the side says the dungeon's name and the big torch says the light, so the panel doesn't
    const onScreen = !document.getElementById('dungeon').hidden;
    const where = `${onScreen ? `You are in ${desc(g, r)}` : `In ${g.name}: ${desc(g, r)}`}${r.searched && !r.end ? ', searched' : ''}.`;
    // just in, and dark: light a torch, or go on without one
    if (!g.lit && !g.everLit && !g.dark && !w) {
      const have = delvers().some(c => torches(c) > 0), t = torchRule();
      return { text: `${where}${onScreen ? '' : ' It is dark.'}`, steps: [have ? `Light a torch: it burns for ${t.by === 'rooms' ? plural(t.n, 'room') : `${t.n} minutes of play`}.` : 'No one has a torch.', 'Or go on in the dark: you can\'t search, and things find you more often.'],
        btns: [...(have ? [['dv|light', 'Light a torch', true]] : []), ['dv|dark', 'Go on in the dark', !have], ['dv|out', 'Back out']] };
    }
    if (w && w.trap) {
      const fix = build(g.kind) === 'built', dex = statFor('DEX');
      return { text: `${cap(w.trap)}.`, steps: [`Get past it: a ${w.stat} save. Fail and it costs ${harmText(w.cost)}.`,
        ...(fix ? [`Or disarm it: a ${dex} save, easier with thieves' tools, harder without. Fail and it goes off.`] : []), 'Pick who tries on the next screen, and see what is at stake.'],
      btns: [['dv|trap|dodge', `Get past it (${w.stat})`, true], ...(fix ? [['dv|trap|disarm', `Disarm it (${dex})`]] : [])] };
    }
    if (w && w.dir) {
      const tries = TRIES[w.what] || [];
      const left = 2 - ((r.tried || {})[w.dir] || 0);
      return { text: `The way ${DIRS[w.dir][0]}: ${w.what}.`, steps: [...tries.map(t => `${t[1]}: a ${statFor(t[2])} save${HOW[t[0]].loud ? ', and loud' : ''}${HOW[t[0]].slow && torchTime(g) ? `, ${TIME} minutes of torch` : ''}. Fail: ${failShort(t[0], g)}.`),
        `${left === 2 ? 'Two' : 'One'} failed ${left === 2 ? 'tries' : 'try'} left, then it won't give.`, 'Or leave it and go another way.'],
        btns: [...tries.map(t => [`dv|try|${t[0]}`, `${t[1]} (${statFor(t[2])})`, true]), ['dv|leave', 'Leave it']] };
    }
    const dark = !g.lit || torchOut(g), steps = [], btns = [], st = torchStage(g);
    const shut = e => (r.tried || {})[e] >= 2;
    const ways = [...r.exits].filter(e => !shut(e) || g.rooms.has(`${r.x + DIRS[e][1]},${r.y + DIRS[e][2]}`)).map(e => { const [nm, dx, dy] = DIRS[e], k = `${r.x + dx},${r.y + dy}`, there = g.rooms.get(k); return [e, nm, there]; });
    const fresh = ways.some(([, , there]) => !there);
    // no new way from here: walk back to the nearest room that has one (or tap any room on the map)
    const near = !fresh && !r.end && !ended(g) ? route(g, r, o => openWays(g, o).length) : null, to = near && near[near.length - 1];
    if (to) btns.push([`dv|walk|${to.x},${to.y}`, `Walk back to ${short(to)}`, true]);
    for (const [e, nm, there] of ways) btns.push([`dv|go|${e}`, there ? `${nm[0].toUpperCase() + nm.slice(1)} (${there.word === 'The way in' ? 'the way in' : 'been'})` : `Go ${nm}`, !there]);
    if (fresh) steps.push(`Go through a way on: Inkwell rolls what's there. Each move can bring something wandering${dark ? ', more often in the dark' : ''}.`);
    if (to) steps.push(`No new way on from here. The nearest is from ${desc(g, to)}: walk back there, or tap any room on the map.`);
    // every room but the way in can be searched, once: what it held says how likely treasure is (a lair most of all)
    const thing = lower(thingIn(r)), inside = !r.end && r.word !== 'The way in';
    if (inside && r.searched) steps.push(`You've searched ${thing}: nothing more to find.`);
    if (inside && !r.searched) { steps.push(dark ? `Too dark to search ${thing}.` : `Search ${thing}: a ${statFor('WIL')} save. Pass, and any treasure here is yours${r.held === 'lair' ? ' (something lived here: likely)' : ''}; fail, and the time may bring something.`); if (!dark) btns.push(['dv|search', `Search (${statFor('WIL')})`]); }
    // a hidden way: only where one can be (a blank wall here), each of you once in each room. With no way on left
    // anywhere, the dungeon still goes on: look as often as it takes, and a walled-in room's draught leads to it.
    const stuck = !fresh && stranded(g), blank = walls(g, r).length, looked = r.looked || [];
    const lookers = delvers().filter(c => pcStats(c).length && !unfit(c)), can = lookers.filter(c => stuck || !looked.includes(c.name));
    const who = looked.length ? ` ${andList(looked)} ${looked.length === 1 ? 'has' : 'have'} looked here.` : '';
    if (!r.end && stuck && can.length) {
      steps.push(`No way on is left, but the dungeon goes on. Look for a hidden way: ${chanceWords(g)}, as often as it takes.`);
      btns.unshift(['dv|hidden', 'Look for a hidden way', true]);
    } else if (!r.end && blank && can.length) {
      steps.push(`Look for a hidden way: ${chanceWords(g)}. Each of you can look once in each room.${who}`);
      btns.push(['dv|hidden', 'Look for a hidden way']);
    } else if (!r.end && blank && looked.length) steps.push(`Everyone who can has looked for a hidden way here (${andList(looked)}).`);
    else if (!r.end && !blank && !fresh && !stuck) steps.push('Every wall here has a way or a known room beyond it: no hidden way to find.');
    if (r.end) {
      if (!r.searched) { steps.push('The end: take what was guarded here.'); btns.push(['dv|prize', 'Take the prize', true]); }
      steps.push('Leave by the far end, and the dungeon is done.'); btns.push(['dv|out|end', 'Out by the far end', !!r.searched]);
    }
    // an hour without rest: rest a turn (two after a chase), or push on and tire (first, as it must be done)
    const due = restDue(g);
    if (due) {
      const cost = torchRule().by === 'rooms' ? (due.n === 1 ? 'a room of torch' : `${due.n} rooms of torch`) : `${due.n * TIME} minutes of torch`;
      steps.unshift(`${restWords(due)}. Rest: ${cost}, and something may wander by. Push on two more turns and everyone takes a Fatigue.`);
      btns.unshift(['dv|rest', due.n === 1 ? 'Rest a turn' : `Rest ${due.n} turns`, true]);
    }
    const spare = delvers().some(c => torches(c) > 0);
    if (dark && spare) btns.push(['dv|light', 'Light a torch', true]);
    if (st === 'last') { steps.unshift(spare ? 'The torch is almost out. Light a fresh one now, or press on and risk the dark.' : 'The torch is almost out, and no one has another.'); if (spare) btns.push(['dv|light', 'Light a fresh torch']); }
    steps.push('Or go back the way you came, and out.');
    btns.push(['dv|out', 'Back out']);
    return { text: `${where}${onScreen ? '' : dark ? ' It is dark.' : st === 'low' ? ' The torch burns low.' : ''}`, steps, btns };
  }
  function status() {
    const g = current();
    return g ? `<span><b>Dungeon</b>${esc(g.name)} · ${roomsDone(g)} of ${plural(g.size, 'room')}</span>${torchStatus(g)}${restTag(g)}` : '';
  }

  /* ---------- doing things ---------- */
  // an encounter note always goes last, so it's what waits on you
  const writeRaw = (text, rolled = true) => { const l = text.split('\n'); writeStep([...l.filter(x => !isEncNote(x)), ...l.filter(isEncNote)].join('\n'), rolled); paintNext(); };
  const write = (text, rolled = true) => { const g = current(), pre = torchNotes(g, [text]); writeRaw([...pre, ...restNotes(g, [text]), text].join('\n'), rolled); };
  /* ---------- trying something: a lock, a door, a trap, a search ---------- */
  // Every attempt is a full-screen check (openTask in index.html): what you try, who, the stat, and what's at stake,
  // then the roll and what came of it. The log gets the action, the roll and the outcome on their own lines
  // (@, d:, =>), then what it cost. Slow work burns the torch (by minutes); loud work brings wanderers.
  const cap = t => t.replace(/^./, c => c.toUpperCase());
  const torchTime = g => !!g && !!g.lit && !torchOut(g) && torchRule().by === 'minutes';
  // a slow job: the minutes come off the torch now, so its warnings follow in the same entry
  function spend(g) {
    tick(g, TURN);
    if (!torchTime(g)) return [];
    ls.set(burnKey(), burned() + TIME * 60000);
    return [`=> it takes a while: ${TIME} minutes off the torch`];
  }
  const odds = (g, loud) => { const n = 1 + (!g.lit || torchOut(g) ? 1 : 0) + (loud ? 1 : 0); return n === 1 ? '1 in 6' : `1-${n} in 6`; };
  // what someone carries: their gear lines, and the counted things they have any of (Lockpicks: 1)
  const gearList = c => ['Gear', 'Weapons', 'Notes'].flatMap(k => listOf(charField(c, k))).concat(['Lockpicks', 'Bandages'].filter(k => itemCount(c, k) > 0));
  function helps(how, c, g) {
    const [tool, skill] = HELP[how] || [], out = [];
    const t = tool && gearList(c).find(s => tool.test(s)), s = skill && SKILL_FIELDS.flatMap(k => listOf(charField(c, k))).find(s => skill.test(s));
    if (t) out.push([1, `${c.name} has ${lower(t.replace(/\s*\([^)]*\)$/, ''))}`]);
    // the third part marks it as the tools penalty, which "I have something that helps" on the check screen takes away
    else if (how === 'pick' || how === 'disarm') out.push([-1, 'no tools, only a knife point', 'tools']);
    if (s) out.push([1, s]);
    if (['pick', 'disarm', 'hidden'].includes(how) && (!g.lit || torchOut(g))) out.push([-1, 'in the dark']);
    return out;
  }
  // what failing a way costs, short, for the panel
  const failShort = (how, g) => ({ pick: `time, and the picks may break`, force: 'd4 damage, and noise', squeeze: 'd4 damage', dig: 'more time, and noise',
    wade: `d4 damage${g.lit && !torchOut(g) ? ', and the water takes your torch' : ''}` })[how];
  // The lines that came of it, in plain words for the result screen
  function say(g, lines) {
    const out = [];
    for (const l of lines) {
      let m;
      if ((m = l.match(/^=> (.+)$/))) out.push(m[1]);
      else if ((m = l.match(/^\(note: (.+)\)$/))) { if (!/^through to /.test(m[1])) out.push(m[1]); }
      else if ((m = l.match(/^ {2}Wandering\? d6=(\d+) \(([^)]+)\) -> (Yes|No)$/))) out.push(`${m[3] === 'Yes' ? 'Something wandering comes' : 'Nothing comes'} (d6=${m[1]}, ${m[2]} brings something)`);
      else if ((m = l.match(/^ {2}You hear: .+ -> (.+)$/))) out.push(`You hear ${lower(m[1])}`);
      else if ((m = l.match(/^\[Room:\s*-?\d+\s*,\s*-?\d+\s*(?:\|([^\]]*))?\]$/))) {
        const vals = (m[1] || '').split('|').map(v => v.trim()).filter(Boolean);
        if (!vals.length) { if (out[out.length - 1] !== 'Back in a room you know') out.push('Back in a room you know'); }
        else if (!vals.every(v => MARKS.test(v))) { const r = { word: vals[0], bits: vals.slice(1).filter(v => !/^(exits?\b|the end$)/i.test(v)) }; out.push(`Beyond: ${desc(g, r)}`); }
      }
    }
    return out;
  }
  // everything an attempt wrote, with the torch's warnings last, so they come with it
  const finish = lines => writeRaw([...lines, ...torchNotes(current(), lines)].join('\n'));
  // the way's stakes, before the roll
  function wayStakes(how, c, g, dir, left) {
    const h = HOW[how], nm = DIRS[dir][0], either = [], fail = [cap(h.fail)];
    if (h.slow && torchTime(g)) either.push(`It takes time: ${TIME} minutes off the torch.`);
    if (h.loud) either.push(`It's loud: something wandering may come (${odds(g, true)}).`);
    if (!h.slow && !h.loud) either.push('Quiet, and quick.');
    if (h.hurt) fail.push(`${c.name} takes ${h.hurt} ${harmWord()}`);
    if (how === 'pick' && gearList(c).some(s => PICKS.test(s))) fail.push(`1 in 3 ${c.name}'s picks break`);
    if (how === 'pick') fail.push(`the time may bring something (${odds(g, false)})`);
    if (how === 'force') fail.push(`something may hear (${odds(g, true)})`);
    if (how === 'dig') fail.push(`${torchTime(g) ? `another ${TIME} minutes, and ` : ''}something may hear (${odds(g, true)})`);
    if (h.soak && g.lit && !torchOut(g)) fail.push('the water puts out your torch');
    return { either, pass: `${cap(h.pass)}, and you go through to the ${nm}.`, fail: fail.join('; ') + '.',
      note: left === 1 ? 'This is the last try: fail, and this way won\'t give.' : 'Fail twice, and this way won\'t give.' };
  }
  async function wayResult(g, w, how, c, res) {
    const h = HOW[how], r = g.rooms.get(g.at), nm = DIRS[w.dir][0], dice = [];
    const head = [`@ ${c.name} ${h.act} (the way ${nm})`, res.r.line, `=> ${res.ok ? h.pass : h.fail}`], time = h.slow ? spend(g) : [];
    if (res.ok) {
      const lines = await through(current(), w.dir, !!h.loud, [...head, ...time], dice, true);
      return { then: h.pass, more: say(g, lines.slice(head.length)) };
    }
    const more = [];
    if (h.hurt) more.push(...sheetHurt(c, h.hurt, dice));
    if (how === 'pick') {
      // counted picks lose one set; picks written in the gear lose that line
      const counted = itemCount(c, 'Lockpicks') > 0, v = gearList(c).some(s => PICKS.test(s)) ? d(1, dice) : 0;
      const gone = v && v <= 2 ? (counted ? (setItem(c, 'Lockpicks', itemCount(c, 'Lockpicks') - 1), renderParty(), 'Lockpicks') : loseGear(c, PICKS)) : '';
      if (v) more.push(`  Picks break? d6=${v} (1-2) -> ${gone ? 'Yes' : 'No'}`);
      if (gone) more.push(counted ? `=> ${c.name}'s lockpicks snap: ${itemCount(c, 'Lockpicks') ? `${plural(itemCount(c, 'Lockpicks'), 'set')} left` : 'none left'}` : `=> ${c.name}'s ${lower(gone)} snap, and are gone`);
      more.push(...wander(g, false, dice));
    }
    if (how === 'force') more.push(...wander(g, true, dice));
    if (how === 'dig') more.push(...spend(g), ...wander(g, true, dice));
    if (h.soak && g.lit && !torchOut(g)) more.push('=> the water puts out your torch', '(note: the torch burns out)');
    const twice = ((r.tried || {})[w.dir] || 0) + 1 >= 2, shut = twice ? [`(note: the way ${nm} won't give: you'll have to find another way)`] : [];
    finish([...head, ...time, ...more, `[Room:${r.x},${r.y}|tried ${w.dir}]`, ...shut]);
    return { then: h.fail, more: say(g, [...time, ...more, ...shut]) };
  }
  // something wandering: 1 in 6, 1-2 in the dark or after noise, 1-3 for both; one over, and you hear something
  function wander(g, noisy, dice) {
    const n = 1 + (!g.lit || torchOut(g) ? 1 : 0) + (noisy ? 1 : 0), v = d(1, dice), lines = [`  Wandering? d6=${v} (${n === 1 ? '1' : '1-' + n}) -> ${v <= n ? 'Yes' : 'No'}`];
    if (v <= n) { const met = meet(dice, findTable(`Encounters in ${GROUP(g.kind)}`), true); if (met) lines.push(...met.lines); }
    // a near miss: you hear something, somewhere
    else if (v === n + 1) { const h = roll('Dungeon Sounds', dice); if (h) lines.push(`  You hear: ${h.roll} -> ${h.text}`); }
    return lines;
  }
  // the torch, as you move: by rooms, leaving its last room puts it out; by minutes, any warning not yet written
  const torchCheck = g => torchRule().by === 'rooms' && g.lit && torchStage(g) === 'last' ? OUT_NOTES : torchNotes(g);
  async function go(dir, noisy = false) {
    const g = current(), r = g && g.rooms.get(g.at);
    if (!r) return;
    const [nm, dx, dy] = DIRS[dir], x = r.x + dx, y = r.y + dy, there = g.rooms.get(`${x},${y}`), dice = [];
    if (!there && !noisy) {
      // the first time: what's in the way, rolled once and remembered on the room, so coming back finds it still there
      const known = (r.doors || {})[dir];
      if (known) {
        if (TRIES[known]) return write(`(note: the way ${nm}: ${known})`, false);
        return through(g, dir, false, [], dice);
      }
      const v = d(2, dice), way = WAYS[build(g.kind)].find(([n]) => v <= n)[1], mark = `[Room:${r.x},${r.y}|door ${dir} ${way}]`;
      if (TRIES[way]) {
        await throwDice({ title: `The way ${nm}`, dice, big: way, line: '' });
        return write(`  The way ${nm}: 2d6=${v} -> ${way}\n${mark}\n(note: the way ${nm}: ${way})`);
      }
      return through(g, dir, false, [`  The way ${nm}: 2d6=${v} -> ${way}`, mark], dice);
    }
    return through(g, dir, noisy, [], dice);
  }
  // The big words over a new room: a door's way ("New door: an open door"), else the room's kind ("New room").
  function newHead(lines) {
    const door = lines.map(l => l.match(/^\[Room:[^|\]]+\|door \w+ (.+)\]$/)).find(Boolean);
    if (door) return `New door: ${door[1]}`;
    const room = lines.map(l => l.match(/^\[Room:[^|\]]+\|([^|\]]+)\|/)).find(Boolean);
    return `New ${room ? room[1].toLowerCase() : 'room'}`;
  }
  async function through(g, dir, noisy, pre, dice, quiet = false) {
    const r = g.rooms.get(g.at), [nm, dx, dy] = DIRS[dir], x = r.x + dx, y = r.y + dy, there = g.rooms.get(`${x},${y}`);
    const burnt = torchCheck(g), out = burnt.includes(OUT_NOTES[0]), lines = [...pre, ...burnt];
    // an hour without rest: pushing on past the warning tires everyone, and the warning comes as it falls due
    lines.push(...pushLines(g), ...restNotes(movedOn(g, 1), lines));
    if (pre.length || noisy) lines.push(`(note: through to the ${nm})`);
    lines.push(...wander(out ? { ...g, lit: 0 } : g, noisy, dice));
    const met = lines.length && isEncNote(lines[lines.length - 1]) ? lines.pop() : '';
    // by rooms, going into this one burns the torch down a room: say so if it reaches a new stage
    if (!out && torchRule().by === 'rooms') lines.push(...torchNotes({ ...g, since: g.since + 1 }, lines));
    if (there) lines.push(`[Room:${x},${y}]`);
    else lines.push(...newRoom(g, x, y, dir, dice));
    if (met) lines.push(met);
    const end = lines.some(l => /\|the end\|/.test(l));
    // after a check, its screen shows what's beyond in words, so no second throw of the dice
    if (!quiet) await throwDice({ title: `${g.name}: ${nm}`, dice, big: end ? 'The guardian' : there ? 'Back' : newHead(lines), line: lines.join('\n') });
    writeRaw(lines.join('\n'));
    return lines;
  }
  // Walking back through rooms you know: a room tag for each one passed, so a torch that burns by rooms burns as it
  // would step by step (and goes out where it would), and one wandering check for the whole walk.
  function walkLines(g, path, dice) {
    const tags = [], rooms = torchRule().by === 'rooms';
    let lit = g.lit && !torchOut(g);
    if (!rooms) tags.push(...torchNotes(g));
    path.forEach((o, i) => {
      if (rooms && lit) {
        const at = { ...g, since: g.since + i };
        if (torchStage(at) === 'last') { tags.push(...OUT_NOTES); lit = false; }
        else tags.push(...torchNotes({ ...at, since: at.since + 1 }, tags));
      }
      tags.push(`[Room:${o.x},${o.y}]`);
    });
    return [...wander(lit ? g : { ...g, lit: 0 }, false, dice), ...tags];
  }
  // you can walk off only when nothing holds you here: a trap to face, someone met, nobody fit, or the dark not yet faced
  const canWalk = g => { const w = waiting(g); return !!g && !(w && w.trap) && (g.lit || g.everLit || g.dark) && !encounterState() && !delvers().every(c => unfit(c)); };
  async function walk(k) {
    const g = current(), r = g && g.rooms.get(g.at), to = g && g.rooms.get(k);
    if (!r || !to || to === r || !canWalk(g)) return;
    const path = route(g, r, o => o === to);
    if (!path) return;
    const dice = [], lines = [`(note: you walk back to ${desc(g, to)}${path.length > 1 ? `, through ${plural(path.length - 1, 'room')} you know` : ''})`, ...pushLines(g), ...restNotes(movedOn(g, path.length)), ...walkLines(g, path, dice)];
    await throwDice({ title: `${g.name}: back`, dice, big: 'Back', line: lines.join('\n') });
    writeRaw(lines.join('\n'));
  }
  // the thing in a room worth searching, or the room itself ("the corridor", "the cavern")
  const thingIn = r => r.bits.find(b => !SIZES.includes(b)) || `the ${(r.word || 'room').toLowerCase()}`;
  // After a fight in a lair, what its keepers hoarded is found with them: rolled once (the room counts as searched)
  function hoard() {
    const g = current(), r = g && g.rooms.get(g.at);
    if (!r || r.end || r.searched || r.held !== 'lair') return null;
    const dice = [], t = treasure(g, r, dice);
    writeRaw(['(note: you look for what they kept here)', ...t.lines, `[Room:${r.x},${r.y}|searched]`].join('\n'));
    return { finds: t.finds, depth: t.depth };
  }
  const ACT = {
    go: dir => go(dir),
    walk: k => walk(k),
    leave: () => { const w = waiting(current()); if (w && w.dir) write(`(note: you leave the way ${DIRS[w.dir][0]})`, false); },
    // a way that's shut: pick, force, squeeze, dig or wade, on the check screen
    try(how) {
      const g = current(), w = waiting(g), t = w && (TRIES[w.what] || []).find(t => t[0] === how);
      if (!t) return;
      const r = g.rooms.get(g.at), left = 2 - ((r.tried || {})[w.dir] || 0), nm = DIRS[w.dir][0];
      return openTask({ kicker: `The way ${nm}`, title: t[1], about: `${cap(w.what)} bars the way ${nm}.`, stat: statFor(t[2]), why: lower(t[1]),
        edges: c => helps(how, c, g), stakes: c => wayStakes(how, c, g, w.dir, left), resolve: (c, res) => wayResult(g, w, how, c, res) });
    },
    // a trap or a hazard: get past it with the save it names, or (a built trap) disarm it with DEX
    trap(how = 'dodge') {
      const g = current(), w = waiting(g);
      if (!w || !w.trap) return;
      const disarm = how === 'disarm' && build(g.kind) === 'built', name = lower(w.trap), tired = /fatigue/i.test(w.cost);
      const fail = c => tired ? 'Everyone takes a Fatigue.' : `${disarm ? `It goes off in ${c.name}'s hands` : `It catches ${c.name}`}: ${harmText(w.cost)}.`;
      return openTask({ kicker: build(g.kind) === 'built' ? 'A trap' : 'A hazard', title: disarm ? `Disarm ${name}` : `Get past ${name}`, about: `${cap(w.trap)}. ${disarm ? 'Make it safe before anyone goes on.' : 'Someone has to go first.'}`,
        stat: disarm ? statFor('DEX') : w.stat, why: disarm ? `disarm ${name}` : `avoid ${name}`, edges: c => helps(disarm ? 'disarm' : 'dodge', c, g),
        stakes: c => ({ pass: disarm ? 'It\'s made safe, and everyone goes on.' : `${c.name} gets past it unhurt, and shows the rest the way.`, fail: fail(c) }),
        resolve: (c, res) => {
          const dice = [], lines = [`@ ${c.name} ${disarm ? 'tries to disarm' : 'tries to get past'} ${name}`, res.r.line];
          if (res.ok) lines.push(`=> ${disarm ? `${c.name} makes it safe` : `${c.name} gets past it`}`);
          else {
            lines.push(`=> ${disarm ? `it goes off in ${c.name}'s hands` : `it catches ${c.name}`}`);
            lines.push(...(tired ? ['=> everyone takes a Fatigue', fatigueLine(delvers(), 1)].filter(Boolean) : sheetHurt(c, w.cost.replace(/ damage$/, ''), dice)));
          }
          finish(lines);
          return { then: lines[2].slice(3), more: say(g, lines.slice(3)) };
        } });
    },
    // Searching: a WIL save (WIS in D&D), once a room. Pass: a room with something in it gives up a find (a Loot
    // roll), and any room may hold treasure, by what it held (a lair most of all) and how deep it is, rolled in the open.
    // What turns up goes onto the loot screen next. Fail: nothing, and the time may bring something.
    search() {
      const g = current(), r = g && g.rooms.get(g.at);
      if (!r) return;
      const thing = lower(thingIn(r)), [n, why] = CHANCE[r.held] || CHANCE.empty;
      return openTask({ kicker: `In ${desc(g, r)}`, title: `Search ${thing}`, about: 'Once a room: what you miss here stays missed.', stat: statFor('WIL'), why: `search ${thing}`,
        edges: c => helps('search', c, g),
        stakes: c => ({ either: torchTime(g) ? [`It takes time: ${TIME} minutes off the torch.`] : [], pass: `Treasure on a d6 of ${upTo(n)} (${why}), richer deeper in; you choose who carries it.`, fail: `Nothing, and the time may bring something (${odds(g, false)}).` }),
        resolve: (c, res) => {
          const dice = [], lines = [`@ ${c.name} searches ${thing}`, res.r.line], finds = [];
          if (res.ok) {
            // something to search in (a chest, an altar): one roll on the Loot table; "Nothing useful" is not an item
            if (r.bits.some(b => !SIZES.includes(b))) {
              const l = roll('Loot', dice);
              if (l) { lines.push(`  Found: ${[l.roll, ...lootDice(l.text)].join(', ')} -> ${lootText(l.text)}`); if (!/^nothing\b/i.test(lootText(l.text))) finds.push({ text: lootText(l.text) }); }
            }
            const t = treasure(g, r, dice);
            lines.push(...t.lines); finds.push(...t.finds);
            if (!finds.length) lines.push('=> nothing of worth turns up');
          } else lines.push('=> nothing you can find', ...wander(g, false, dice));
          lines.push(...spend(g), `[Room:${r.x},${r.y}|searched]`);
          finish(lines);
          const what = andList(finds.map(f => lower(f.text)));
          return { then: finds.length ? `You find ${what}` : 'Nothing you can find', more: [...(finds.length ? ['Choose who carries it next.'] : []), ...say(g, lines.slice(2))],
            focus: finds.length ? () => openLoot({ kicker: `In ${desc(g, r)}`, title: `In ${thing}`, head: `Found in ${thing}`, finds, dice: [], finder: c }) : null };
        } });
    },
    // The prize at the end: always treasure, at the dungeon's deepest, and a roll on the Loot table
    async prize() {
      const g = current(), r = g && g.rooms.get(g.at), dice = [];
      if (!r) return;
      // the loot screen says who carries it (the coins to the richest purse, the rest to the first fit to carry it)
      const t = treasure(g, r, dice, true), l0 = roll('Loot', dice), l = l0 && !/^nothing\b/i.test(lootText(l0.text)) ? l0 : null;
      const finds = [...t.finds, ...(l ? [{ text: lootText(l.text) }] : [])];
      await throwDice({ title: 'The prize', dice, big: t.finds[0].text, line: t.finds.slice(1).map(f => f.text).concat(l ? [lootText(l.text)] : []).join('. ') });
      // the room is done; the rolls go in the open, and the loot screen writes the one line for who takes what
      write([...t.lines, ...(l0 ? [`  Found: ${[l0.roll, ...lootDice(l0.text)].join(', ')} -> ${lootText(l0.text)}`] : []), `[Room:${r.x},${r.y}|searched]`].join('\n'));
      openLoot({ kicker: g.name, title: 'The prize', head: 'The prize', finds, dice: [] });
    },
    // Resting a turn (two after a chase), still and quiet: torch time as a turn passes, a wandering check each turn,
    // no HP back. By rooms each turn burns a room's worth of torch (a room tag for the room you're in).
    async rest() {
      const g = current(), r = g && g.rooms.get(g.at), due = restDue(g);
      if (!r || !due) return;
      const dice = [], lines = [], rooms = torchRule().by === 'rooms';
      let lit = g.lit && !torchOut(g);
      for (let i = 0; i < due.n; i++) {
        if (rooms) {
          if (lit) { const at = { ...g, since: g.since + i }; if (torchStage(at) === 'last') { lines.push(...OUT_NOTES); lit = false; } else lines.push(...torchNotes({ ...at, since: at.since + 1 }, lines)); }
          lines.push(`[Room:${r.x},${r.y}]`);
        } else if (torchTime(g)) ls.set(burnKey(), burned() + TURN);
        const w = wander(lit ? g : { ...g, lit: 0 }, false, dice);
        lines.push(...w);
        if (w.some(isEncNote)) break;
      }
      if (!rooms) lines.push(...torchNotes(current(), lines));
      lines.push(`(note: the party rests ${due.n === 1 ? 'a turn' : `${due.n} turns`}${due.chase ? ', after the chase' : ''})`);
      await throwDice({ title: `${g.name}: rest`, dice, big: 'Rest', line: lines.join('\n') });
      writeRaw(lines.join('\n'));
    },
    // a hidden way: a d6 each, once per person per room (hiddenChance); found, it opens in a blank wall here, or, with
    // no way on left anywhere and none here, back in the nearest room you know
    hidden() {
      const g = current(), r = g && g.rooms.get(g.at);
      if (!r) return;
      // with no way on left anywhere, misses never close a room: the dungeon goes on, so you can keep looking
      const stuck = stranded(g), here = walls(g, r).length > 0, looked = r.looked || [];
      if (!stuck && !here) return;
      // a cycle costs once: whoever has not yet looked in this cycle joins it free (Cairn: all act together)
      const joins = c => !!(r.cyc && r.cyc.length && !r.cyc.includes(c.name));
      return openTask({ kicker: `In ${desc(g, r)}`, title: 'Look for a hidden way', about: `Tap the walls, feel for a draught. Each of you can look once in each room.${looked.length ? ` ${andList(looked)} ${looked.length === 1 ? 'has' : 'have'} looked here.` : ''}`,
        chance: c => hiddenChance(c, g), why: 'find a hidden way', label: c => `${whoTag(c)} looks for a hidden way`,
        block: c => unfit(c) || (!stuck && looked.includes(c.name) ? 'has looked here' : ''),
        stakes: c => ({ either: joins(c) ? ['Same cycle as the last try: no more time passes.'] : torchTime(g) ? [`It takes time: ${TIME} minutes off the torch.`] : [], pass: here ? 'A hidden way on from this room.' : 'A draught leads you back to a hidden way, in the nearest room it can be.', fail: joins(c) ? 'Nothing.' : `Nothing, and the time may bring something (${odds(g, false)}).`,
          note: stuck ? 'No way on is left, so there is one to find: miss, and you can look again.' : `Miss, and ${c.name} can't look in this room again; the others still can.` }),
        resolve: (c, res) => {
          const dice = [], head = [`@ ${c.name} looks for a hidden way`, res.r.line], free = joins(c), time = free ? [] : spend(g);
          let lines = null;
          if (res.ok && here) { const e = pick(walls(g, r)); lines = [...head, `=> ${c.name} finds a hidden way ${DIRS[e][0]}`, ...time, `[Room:${r.x},${r.y}|way ${e}]`]; }
          else if (res.ok) {
            // walled in here: a draught leads the party back to the nearest room with a blank wall, and the way is there
            const path = hiddenRoute(g, r), to = path && path[path.length - 1];
            if (to) { const e = pick(walls(g, to)); lines = [...head, `=> no way on from here, but a draught leads you back to ${desc(g, to)}: a hidden way ${DIRS[e][0]}`, ...time, ...walkLines(g, path, dice), `[Room:${to.x},${to.y}|way ${e}]`]; }
          }
          // a miss: the @ line above is the record of who has looked in this room
          if (!lines) lines = [...head, `=> ${c.name} finds nothing`, ...time, ...(free ? [] : wander(g, false, dice))];
          finish(lines);
          return { then: lines[2].slice(3).replace(/:.*$/, ''), more: say(g, lines.slice(2)) };
        } });
    },
    light: () => write(lightTorch(), false),
    dark: () => write('(note: you go on in the dark)', false),
    out: how => {
      const g = current();
      if (!g) return;
      // nobody can go on: whoever can still walk carries the rest back out, and they need to make camp; with nobody
      // able to walk, they crawl out together
      const all = delvers().filter(c => unfit(c) !== 'Dead'), hurt = all.filter(c => unfit(c)), walk = all.filter(c => !unfit(c) || unfit(c) === 'Wounded');
      const carriers = walk.filter(c => !hurt.includes(c) || unfit(c) === 'Wounded'), carried = hurt.filter(c => unfit(c) !== 'Wounded');
      const rest = hurt.length === 1 ? `${hurt[0].name} needs to make camp` : 'they need to make camp';
      const carry = carried.length && carriers.length ? `${andList(carriers.map(c => c.name))} ${carriers.length === 1 ? 'carries' : 'carry'} ${andList(carried.map(c => c.name))} back the way ${carriers.length + carried.length === 2 ? 'they' : 'you'} came, and out of ${g.name}`
        : carried.length ? `${andList(carried.map(c => c.name))} ${carried.length === 1 ? 'crawls' : 'crawl'} back the way ${carried.length === 1 ? 'they' : 'you'} came, and out of ${g.name}`
        : `${andList(hurt.map(c => c.name)) || 'The party'} ${hurt.length === 1 ? 'limps' : 'limp'} back the way you came, and out of ${g.name}`;
      // a dying friend carried out to find a healer: still dying once out (the panel there asks after a healer)
      const dying = all.filter(c => unfit(c) === 'Dying'), bearers = all.filter(c => !dying.includes(c));
      const seek = `${andList(bearers.map(c => c.name))} ${bearers.length === 1 ? 'carries' : 'carry'} ${andList(dying.map(c => c.name))} out of ${g.name} to find a healer. ${andList(dying.map(c => c.name))} ${dying.length === 1 ? 'is' : 'are'} still dying`;
      write(how === 'healer' && dying.length && bearers.length ? `(note: ${seek})\n(dungeon over: came back out)`
        : how === 'end' ? `(note: out by the far end of ${g.name})\n(dungeon over: reached the end)`
        : how === 'carry' ? `(note: ${carry}. ${cap(rest)})\n(dungeon over: came back out)`
        : `(note: back the way you came, and out of ${g.name})\n(dungeon over: came back out)`, false);
      showView('log');
    }
  };

  // The dungeon log: the real log from the scene you went in, kept in step with it, so the whole visit can be read
  // beside the map. Room tags are left out (the map shows them); notes and tags are marked as in the log.
  function dungeonLog(g) {
    const v = editor.value, before = v.slice(0, g.from), scene = [...before.matchAll(/^\s*(?:T\d+-)?S\d+ \*/gm)].pop();
    // (lines that are only tags are left out too: the side names the dungeon and the strip shows who went in)
    return v.slice(scene ? scene.index : g.from).replace(/\n{3,}/g, '\n\n').trim().split('\n').filter(l => !/^\s*(\[[^\]\n]*\]\s*)+$/.test(l))
      .map(l => window.shownLine ? shownLine(l) : l).map(l => /^\(note:/.test(l) ? `<span class="n">${esc(l)}</span>` : /^\[/.test(l) ? `<span class="t">${esc(l)}</span>` : esc(l)).join('\n');
  }

  /* ---------- the map ---------- */
  // The key under the Dungeon screen's side: the same marks as the map, drawn small
  const KEY = [['you', 'You'], ['room', 'A room'], ['corr', 'A %'], ['open', 'Not taken'], ['done', 'Searched'], ['end', 'The end'], ['in', 'The way in'], ['hid', 'Hidden way']];
  function keyPic(k) {
    const box = (s, fill = 'var(--bg)', w = 2) => `<rect x="${11 - s}" y="${11 - s}" width="${s * 2}" height="${s * 2}" fill="${fill}" stroke="currentColor" stroke-width="${w}"/>`;
    const body = { you: pawn(8, 18, 1.2), room: box(8), corr: box(5), done: box(8, 'url(#dgk-done)'),
      open: '<line x1="3" y1="11" x2="19" y2="11" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>',
      end: box(8, 'url(#dgk-done)', 3.5) + '<path d="M11 5 l1.6 4 h4 l-3.2 2.4 l1.6 4.6 l-4 -3 l-4 3 l1.6 -4.6 l-3.2 -2.4 h4 Z" fill="currentColor"/>',
      in: box(8) + '<path d="M6 15 h3 v-3 h3 v-3 h3 v-3 h2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      hid: '<line x1="2" y1="11" x2="20" y2="11" stroke="currentColor" stroke-width="3"/>' + hidMark(11, 11, 1, 0) }[k];
    return `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><defs><pattern id="dgk-done" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="var(--bg)"/><rect width="1" height="1" fill="currentColor"/></pattern></defs>${body}</svg>`;
  }

  // a hidden way, found: a little bar across the way, like a door in the wall (dx, dy: the way it goes)
  const hidMark = (x, y, dx, dy) => { const w = dx ? 5 : 12, h = dx ? 12 : 5; return `<rect class="dg-hid" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="var(--bg)" stroke="currentColor" stroke-width="1.5"/><line x1="${x - (dx ? 0 : 3)}" y1="${y - (dx ? 3 : 0)}" x2="${x + (dx ? 0 : 3)}" y2="${y + (dx ? 3 : 0)}" stroke="currentColor" stroke-width="1.5"/>`; };

  // Rooms on a grid, joined where they have ways on. The party is the dot; a dotted stub is a way not yet taken.
  function render() {
    if (window.paintSheets) paintSheets();
    const { all, cur } = read(), g = cur || [...all.values()].pop(), wrap = $('#dgWrap');
    if (!g) { wrap.innerHTML = ''; $('#dgInfo').innerHTML = '<p>No dungeon yet. Exploring sometimes turns up a way in.</p>'; return; }
    const rooms = [...g.rooms.values()], C = 46, xs = rooms.map(r => r.x), ys = rooms.map(r => r.y);
    // (three quarters of a cell round the edge: room for the ways not taken and the dark, and no more)
    const minX = Math.min(...xs) - 0.75, maxX = Math.max(...xs) + 0.75, minY = Math.min(...ys) - 0.75, maxY = Math.max(...ys) + 0.75;
    const px = x => (x - minX) * C + C / 2, py = y => (y - minY) * C + C / 2, here = cur && cur.rooms.get(cur.at);
    let lines = '', boxes = '';
    for (const r of rooms) for (const e of r.exits) {
      const [, dx, dy] = DIRS[e], o = g.rooms.get(`${r.x + dx},${r.y + dy}`);
      if (o && (dx > 0 || dy > 0 || !o.exits.includes(BACK[e]))) lines += `<line x1="${px(r.x)}" y1="${py(r.y)}" x2="${px(o.x)}" y2="${py(o.y)}" stroke="currentColor" stroke-width="5"/>`;
      if (!o) lines += `<line x1="${px(r.x)}" y1="${py(r.y)}" x2="${px(r.x) + dx * C * 0.55}" y2="${py(r.y) + dy * C * 0.55}" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>`;
    }
    const half = r => r.word === 'The way in' ? 14 : isPassage(g, r) ? 10 : 15 + (SIZES.indexOf(r.bits[0]) >= 0 ? SIZES.indexOf(r.bits[0]) * 1.5 : 3);
    // hidden ways found: the bar just outside the room's wall, on the way
    for (const r of rooms) for (const e of r.hidden || []) { const [, dx, dy] = DIRS[e], k = half(r) + 5; lines += hidMark(px(r.x) + dx * k, py(r.y) + dy * k, dx, dy); }
    // a room you know can be tapped to walk the party back to it
    const walkable = cur && here && canWalk(cur);
    for (const r of rooms) {
      const s = half(r), tap = walkable && r !== here && route(g, here, o => o === r);
      boxes += `<g${tap ? ` class="dg-walk" data-room="${r.x},${r.y}"` : ''}${r === here ? ' data-here=""' : ''}><title>${esc(r.word === 'The way in' ? 'The way in' : [r.word, ...r.bits].join(', '))}${r === here ? ': you are here' : tap ? ': tap to walk back here' : ''}</title><rect x="${px(r.x) - s}" y="${py(r.y) - s}" width="${s * 2}" height="${s * 2}" fill="${r.searched || r.end ? 'url(#dg-done)' : 'var(--bg)'}" stroke="currentColor" stroke-width="${r.end ? 4 : r === here ? 3 : 2}"/>`
        + (r.word === 'The way in' ? `<path d="M${px(r.x) - 7} ${py(r.y) + 6} h4 v-4 h4 v-4 h4 v-4 h2" fill="none" stroke="currentColor" stroke-width="2"/>` : '')
        + (r.end ? `<path d="M${px(r.x)} ${py(r.y) - 7} l2 5 h5 l-4 3 l2 6 l-5 -4 l-5 4 l2 -6 l-4 -3 h5 Z" fill="currentColor"/>` : '') + '</g>';
    }
    // you, a flag by the room's corner, off what's in it; a lit torch throws a dotted ring of light that shrinks as it
    // burns, and as it runs low the dark creeps in round the rooms, thicker the nearer it is to going out (under the
    // rooms, so it never reads as a searched room)
    const W = (maxX - minX + 1) * C, H = (maxY - minY + 1) * C;
    let dot = '', dark = '';
    if (here) {
      const st = torchStage(cur), x = px(here.x), y = py(here.y), s = half(here), ring = { bright: [0.62, '1.5 3'], half: [0.58, '1.5 4'], low: [0.54, '1.5 6'], last: [0.5, '1 8'] }[st];
      dot = (ring ? `<circle cx="${x}" cy="${y}" r="${C * ring[0]}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="${ring[1]}"/>` : '') + pawn(x + s + 2, y + s + 4);
      const fog = { half: [1.8, 'dg-fog1'], low: [1.3, 'dg-fog2'], last: [1, 'dg-fog3'], out: [0.75, 'dg-fog4'] }[st];
      // (the dark hugs the rooms you know, not the whole box, so the plan doesn't sit in a block of dots)
      const near = rooms.map(r => { const m = half(r) + C * 0.42; return `<rect x="${px(r.x) - m}" y="${py(r.y) - m}" width="${m * 2}" height="${m * 2}" rx="${C * 0.3}" fill="#fff"/>`; }).join('');
      if (fog) dark = `<mask id="dg-lit">${near}<circle cx="${x}" cy="${y}" r="${Math.max(C * fog[0], s * 1.42 + 14)}" fill="#000"/></mask><rect class="dg-dark" width="${W}" height="${H}" fill="url(#${fog[1]})" mask="url(#dg-lit)"/>`;
    }
    const fogs = '<pattern id="dg-fog1" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="currentColor"/></pattern>'
      + '<pattern id="dg-fog2" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="currentColor"/></pattern>'
      + '<pattern id="dg-fog3" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="currentColor"/><rect x="1.5" y="1.5" width="1" height="1" fill="currentColor"/></pattern>'
      + '<pattern id="dg-fog4" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="currentColor"/><rect x="1" y="1" width="1" height="1" fill="currentColor"/></pattern>';
    wrap.onclick = e => { const t = e.target.closest('[data-room]'); if (t && current()) walk(t.dataset.room); };
    wrap.innerHTML = `<svg width="${Math.round(W * 3)}" height="${Math.round(H * 3)}" viewBox="0 0 ${W} ${H}" style="color:var(--fg)" role="img" aria-label="Dungeon map"><defs><pattern id="dg-done" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="var(--bg)"/><rect width="1" height="1" fill="currentColor"/></pattern>${fogs}</defs>${dark}${lines}${boxes}${dot}</svg>`;
    // The side, read top to bottom as the hex map's is: the dungeon and how much of it is found, the torch, what has
    // happened since you went in (with the Do row under it), and the key, a little drawing per mark.
    const corr = WORDS[build(g.kind)][1];
    $('#dgInfo').innerHTML = `<div class="dg-head"><h3 class="dg-name">${esc(g.name)}</h3><p>${esc(g.kind)} · ${roomsDone(g)} of ${plural(g.size, 'room')} found${cur ? '' : `. ${esc(g.over.replace(/^./, c => c.toUpperCase()))}`}.</p></div>`
      + (cur ? torchGauge(cur) + `<h4 class="dg-logh">Dungeon log</h4><div class="dg-log" id="dgLog">${dungeonLog(g)}</div>` : '')
      + `<div class="dg-key"><h4>Key</h4><div class="dg-keys">${KEY.filter(([k]) => k !== 'hid' || rooms.some(r => (r.hidden || []).length)).map(([k, t]) => `<span>${keyPic(k)}${esc(t.replace('%', corr))}</span>`).join('')}</div>`
      + `<p class="hint">Tap a room you know to walk back to it.</p></div>`;
    const log = $('#dgLog'); if (log) log.scrollTop = log.scrollHeight;
  }

  window.Delve = { read, active: () => !!current(), step, status, act: (k, ...a) => ACT[k] && ACT[k](...a), enter, discover, wayIn, burn, render, waiting, torchLeft, torchStage, paintTorch, current, guardHere, newHead, newRoom, stranded, hiddenRoute, walk, hoard, treasure: (g, r, dice = [], prize = false) => treasure(g, r, dice, prize), depth, restDue, held: () => { const g = current(), r = g && g.rooms.get(g.at); return r ? r.held : null; }, party: () => { const g = current(); return g ? g.party : null; } };
})();
