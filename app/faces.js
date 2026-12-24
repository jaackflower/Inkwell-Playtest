// Faces: a little 1-bit head and shoulders for every character, Inkwell's own pixel drawings (no outside art).
// A face is a recipe of eleven numbers, one per part, written on the sheet as a plain line: "Face: 2.1.0.3.1.0.4.0.0.2.1".
// The parts, in order: head, ears, eyes, brows, nose, mouth, hair or hat, hair shade, marks, beard, clothes.
// Faces.make(name, words, genre) picks a face from the name, with the sheet's own words (Traits, About, Notes) picking
// the parts they describe ("Hair: Grey" greys the hair, "Face: Square" squares the jaw). Faces.pic(code, opts) draws
// it as an SVG: currentColor for ink and var(--bg) for paper, so it follows the light and dark themes.
(() => {
  const W = 24, H = 24;
  const PARTS = [
    ['head', 'Head', ['round', 'long', 'square', 'narrow', 'broad']],
    ['ears', 'Ears', ['round', 'pointed', 'small']],
    ['eyes', 'Eyes', ['dots', 'round', 'bright', 'narrow', 'tired', 'patch on the left', 'patch on the right']],
    ['brows', 'Brows', ['none', 'thin', 'thick', 'stern', 'one raised']],
    ['nose', 'Nose', ['small', 'long', 'hooked', 'broad', 'crooked']],
    ['mouth', 'Mouth', ['plain', 'smirk', 'grim', 'open', 'smile', 'tusks']],
    ['hair', 'Hair or hat', ['bald', 'short', 'long', 'braid', 'hood', 'cap', 'helm', 'circlet', 'brimmed hat', 'wild', 'headscarf', 'thinning', 'curly', 'topknot', 'cropped']],
    ['shade', 'Hair shade', ['dark', 'grey', 'fair']],
    ['marks', 'Marks', ['none', 'scar on the cheek', 'scar over the eye', 'tattoo', 'freckles', 'warpaint', 'lines', 'pockmarks', 'missing tooth']],
    ['beard', 'Beard', ['none', 'stubble', 'moustache', 'short beard', 'long beard']],
    ['clothes', 'Clothes', ['tunic', 'cloak', 'mail', 'robe', 'leather']],
  ];
  const N = PARTS.map(p => p[2].length);
  const at = k => PARTS.findIndex(p => p[0] === k);
  // how often each is picked at random (the rest equal); helms and circlets only in Fantasy
  const WEIGHTS = {
    shade: [5, 2, 3],
    eyes: [5, 4, 3, 3, 3, 1, 1], brows: [2, 4, 3, 3, 1], mouth: [5, 3, 3, 1, 2, 1],
    hair: [2, 5, 4, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 3], marks: [9, 1, 1, 1, 2, 1, 1, 1, 1], beard: [9, 2, 2, 2, 1],
  };
  const FANTASY_ONLY = [6, 7, 13]; // helm, circlet, topknot
  const WESTERN_HAT = 8;

  // a steady number from a name, and a small seeded random from it
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(r, w) { const sum = w.reduce((a, b) => a + b, 0); let x = r() * sum; for (let i = 0; i < w.length; i++) { if ((x -= w[i]) < 0) return i; } return w.length - 1; }

  const parse = code => { const m = String(code || '').trim().match(/^\d+(\.\d+){10}$/); return m ? m[0].split('.').map((n, i) => +n % N[i]) : null; };
  const code = parts => parts.map((n, i) => ((n % N[i]) + N[i]) % N[i]).join('.');
  const valid = s => !!parse(s);

  // The sheet's words that have an obvious picture. Keys are the trait tables' names (Starter Tables) and the NPC
  // generator's (Manner, Trade); plain words in About or Background are read too.
  const fantasyish = g => !g || /fantasy/i.test(g);
  function fromWords(text, g) {
    const t = String(text || ''), out = {};
    const val = k => { const m = t.match(new RegExp(`(?:^|\\n)\\s*${k}\\s*:\\s*([^\\n,]+)`, 'i')); return m ? m[1].trim().toLowerCase() : ''; };
    const set = (k, v) => { if (out[k] == null) out[k] = v; };
    const face = val('Face'), hair = val('Hair'), skin = val('Skin'), phys = val('Physique'), speech = val('Speech'), manner = val('Manner') || val('About').split(',')[0]; // the generator's About starts with the manner
    const all = t.toLowerCase();
    // Face (d10): Hawkish, Round, Gaunt, Square, Crooked nose, Broken teeth, Sharp, Soft, Lined, Kind
    if (/hawk/.test(face)) { set('nose', 2); set('head', 3); }
    if (/round|soft/.test(face)) set('head', 0);
    if (/gaunt/.test(face)) { set('head', 3); set('eyes', 4); }
    if (/square/.test(face)) set('head', 2);
    if (/crooked/.test(face)) set('nose', 4);
    if (/broken teeth|tooth|teeth/.test(face)) set('marks', 8);
    if (/sharp/.test(face)) { set('head', 3); set('brows', 3); }
    if (/lined/.test(face)) set('marks', 6);
    if (/kind/.test(face)) set('mouth', 4);
    // Hair (d10): Shaved, Braided, Wild, Greasy, Thinning, Curly, Cropped, Long, Grey, Matted
    if (/shaved|bald/.test(hair)) set('hair', 0);
    if (/braid/.test(hair)) set('hair', 3);
    if (/wild|matted/.test(hair)) set('hair', 9);
    if (/greasy|long/.test(hair)) set('hair', 2);
    if (/thin/.test(hair)) set('hair', 11);
    if (/curly/.test(hair)) set('hair', 12);
    if (/cropped/.test(hair)) set('hair', 14);
    if (/grey|gray|white|silver/.test(hair)) set('shade', 1);
    if (/fair|blond|golden|pale|straw/.test(hair)) set('shade', 2);
    if (/black|dark|brown/.test(hair)) set('shade', 0);
    // Skin (d10): Freckled, Scarred, Weathered, Tattooed, Pale, Tanned, Pockmarked, Smooth, Blotchy, Rough
    if (/freckl/.test(skin)) set('marks', 4);
    if (/scar/.test(skin)) set('marks', 1);
    if (/weather|rough/.test(skin)) set('marks', 6);
    if (/tattoo/.test(skin)) set('marks', 3);
    if (/pock|blotch/.test(skin)) set('marks', 7);
    // Physique (d10): Wiry, Stocky, Lanky, Broad, Small, Tall, Heavy, Lean, Scrawny, Strong
    if (/broad|heavy|stocky|strong/.test(phys)) set('head', /stocky/.test(phys) ? 2 : 4);
    if (/lanky|tall/.test(phys)) set('head', 1);
    if (/wiry|lean|scrawny/.test(phys)) set('head', 3);
    if (/small/.test(phys)) set('head', 0);
    // Speech: only the loud and the blunt show
    if (/loud/.test(speech)) set('mouth', 3);
    if (/blunt/.test(speech)) set('mouth', 2);
    // Manner (the NPC generator, every genre)
    if (/gruff|stern|grim|mean|hard as nails|bitter|cold/.test(manner)) { set('brows', 3); set('mouth', 2); }
    if (/cheer|friendly|kind|charming|too friendly|smiling/.test(manner)) set('mouth', 4);
    if (/weary|tired|hollow|grieving|feverish|starving/.test(manner)) set('eyes', 4);
    if (/nervous|jumpy|twitchy|wild-eyed|shaking|paranoid/.test(manner)) set('eyes', 2);
    if (/sly|cagey|suspicious|watchful|wary|sceptical/.test(manner)) { set('eyes', 3); set('mouth', 1); }
    if (/proud|boastful/.test(manner)) set('brows', 4);
    // Trade, Background, About: what they wear
    const F = fantasyish(g), wild = /western/i.test(g || '');
    if (/\b(guard|soldier|knight|sellsword|mercenary|man-at-arms|warrior)\b/.test(all)) { if (F) set('hair', 6); set('clothes', 2); }
    if (/\b(sheriff|deputy|cowhand|rancher|drifter|prospector|gambler|cowboy|gunslinger|rider)\b/.test(all) || (wild && /\b(hunter|scout)\b/.test(all))) set('hair', WESTERN_HAT);
    if (/\b(priest|preacher|monk|nun|medium|cultist|acolyte|thief|cutpurse)\b/.test(all)) set('hair', 4);
    if (/\b(noble|heir|prince|princess|lord|lady)\b/.test(all)) { if (F) set('hair', 7); set('clothes', 1); }
    if (/\b(sailor|pirate|deckhand)\b/.test(all)) set('hair', 10);
    if (/\b(scholar|librarian|professor|scientist|wizard|mage|sage|scribe)\b/.test(all)) set('clothes', 3);
    if (/\b(smith|blacksmith|hunter|tanner|butcher|miner|mechanic)\b/.test(all)) set('clothes', 4);
    if (/\b(police officer|pilot|dock worker|engineer)\b/.test(all)) set('hair', 5);
    if (/\b(beggar|scavenger)\b/.test(all)) set('clothes', 0);
    if (/\b(half-orc|orc)\b/.test(all)) set('mouth', 5);
    if (/\b(elf|elven|half-elf|elvish)\b/.test(all)) set('ears', 1);
    return out;
  }

  // A face for a character: the name decides, the sheet's words override what they describe. salt re-rolls.
  function make(name, words = '', g = '', salt = '') {
    const r = rng(hash(`${String(name || '').trim().toLowerCase()}|${salt}`));
    const parts = PARTS.map(([k], i) => {
      let w = WEIGHTS[k] ? WEIGHTS[k].slice() : Array(N[i]).fill(1);
      if (k === 'hair') {
        if (!fantasyish(g)) FANTASY_ONLY.forEach(j => { w[j] = 0; });
        if (/western/i.test(g || '')) w[WESTERN_HAT] = 6;
      }
      return pick(r, w);
    });
    const o = fromWords(words, g);
    for (const k in o) parts[at(k)] = o[k];
    return code(parts);
  }
  // a new face (keeping what the words fix), never the same as the old
  function reroll(name, words, g, old) {
    for (let i = 0; i < 20; i++) { const c = make(name, words, g, Math.random().toString(36).slice(2)); if (c !== old) return c; }
    const p = parse(old) || parse(make(name, words, g)); p[at('hair')]++; return code(p);
  }
  // one part on to its next look
  function change(old, k, by = 1) { const p = parse(old); if (!p) return old; const i = typeof k === 'number' ? k : at(k); p[i] = (p[i] + by + N[i]) % N[i]; return code(p); }
  const describe = c => { const p = parse(c); return p ? PARTS.map(([, label, names], i) => `${label}: ${names[p[i]]}`).join(', ') : ''; };

  /* ---------- drawing ---------- */
  // 0 nothing (paper), 1 ink, 2 paper laid over ink
  const HEADS = [ // half widths, top row first, and the top row
    { top: 4, w: [3, 4, 5, 5, 5, 6, 6, 6, 6, 6, 5, 5, 4, 3] },        // round
    { top: 3, w: [2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 2] },     // long
    { top: 4, w: [4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4] },        // square
    { top: 4, w: [3, 4, 4, 5, 5, 5, 5, 5, 5, 4, 4, 3, 2, 1] },        // narrow
    { top: 4, w: [4, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 4] },        // broad
  ];
  const BODY = [[20, 7], [21, 9], [22, 10], [23, 11]];
  function draw(p, state) {
    const g = Array.from({ length: H }, () => new Array(W).fill(0));
    const ok = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
    const put = (x, y, v = 1) => { if (ok(x, y)) g[y][x] = v; };
    const both = (x, y, v = 1) => { put(x, y, v); put(W - 1 - x, y, v); };
    const head = HEADS[p[0]], hw = y => { const i = y - head.top; return i >= 0 && i < head.w.length ? head.w[i] : 0; };
    const chin = head.top + head.w.length - 1;
    const inHead = (x, y) => { const w = hw(y); return w > 0 && x >= 12 - w && x <= 11 + w; };
    const L = y => 12 - hw(y); // the head's leftmost column on a row
    const set = () => new Set(), key = (x, y) => y * W + x;
    // fill a set of cells, then ink round its outside edge
    const paint = (cells, fill = () => 2, edge = true) => {
      for (const k of cells) { const x = k % W, y = (k / W) | 0; put(x, y, fill(x, y)); }
      if (edge) for (const k of cells) { const x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (ok(nx, ny) && !cells.has(key(nx, ny))) put(nx, ny, 1); } }
    };
    const shade = p[7], hairFill = (x, y) => shade === 0 ? 1 : shade === 1 ? ((x + y) % 2 ? 2 : 1) : 2; // dark is solid, grey dithered, fair left white
    const hairStyle = p[6];

    // the hair that falls behind (long, braid, circlet, headscarf's tails)
    const back = set();
    if (hairStyle === 2 || hairStyle === 7) for (let y = 7; y <= 18; y++) for (const x of [L(Math.min(y, chin - 2)) - 2, L(Math.min(y, chin - 2)) - 1]) if (y <= 17 || x < 9) { back.add(key(x, y)); back.add(key(W - 1 - x, y)); }
    if (back.size) paint(back, hairFill);
    // clothes
    const body = set();
    for (const [y, w] of BODY) for (let x = 12 - w; x <= 11 + w; x++) body.add(key(x, y));
    paint(body, () => 2);
    const cl = p[10];
    if (cl === 0) { both(9, 20); both(10, 21); both(11, 21); }
    if (cl === 1) { for (const k of body) { const x = k % W, y = (k / W) | 0; if (Math.abs(x - 11.5) > (y - 19) * 0.5 + 1.5) put(x, y); } both(10, 20, 2); both(11, 20, 1); put(11, 21, 2); put(12, 21, 2); }
    if (cl === 2) { for (const k of body) { const x = k % W, y = (k / W) | 0; if (y >= 21 && (x + y) % 2 === 0) put(x, y); } for (let x = 6; x <= 17; x++) put(x, 21, (x + 21) % 2 ? 1 : 2); }
    if (cl === 3) { for (let y = 20; y < H; y++) { const d = y - 19; both(12 - Math.max(1, 3 - d), y); } both(5, 21); both(4, 22); both(4, 23); }
    if (cl === 4) { for (let i = 0; i < 5; i++) { put(6 + i * 2, 19 + i, 1); put(7 + i * 2, 19 + i, 1); put(7 + i * 2, 20 + i, 1); } put(12, 21, 2); put(11, 21, 1); put(13, 21, 1); }
    // neck, head and ears
    const skin = set();
    for (let y = head.top; y <= chin; y++) for (let x = 0; x < W; x++) if (inHead(x, y)) skin.add(key(x, y));
    for (let y = chin + 1; y <= 19; y++) for (let x = 10; x <= 13; x++) skin.add(key(x, y));
    const ear = p[1], ey = 10;
    const earCells = ear === 0 ? [[-1, 0], [-1, 1], [-1, 2]] : ear === 1 ? [[-1, 0], [-1, 1], [-1, 2], [-2, 0], [-2, -1], [-3, -2]] : [[-1, 0], [-1, 1]];
    const hooded = hairStyle === 4;
    if (!hooded) for (const [dx, dy] of earCells) { const x = L(ey) + dx, y = ey + dy; skin.add(key(x, y)); skin.add(key(W - 1 - x, y)); }
    paint(skin, () => 2);
    if (!hooded && ear !== 2) both(L(ey) - 1, ey + 1); // the hollow of the ear

    // eyes (left one at column 9, the right at 14)
    const eyes = p[2], LX = 9, RX = 14, EY = 10;
    const eye = (x, side) => {
      if (eyes === 0) { put(x, EY); put(x, EY + 1); }
      if (eyes === 1) { put(x, EY); put(x, EY + 1); put(x - side, EY); put(x - side, EY + 1); }
      if (eyes === 2) { put(x, EY); put(x, EY + 1); put(x - side, EY + 1); put(x - side, EY); put(side < 0 ? x : x - side, EY, 2); }
      if (eyes === 3) { put(x, EY + 1); put(x - side, EY + 1); }
      if (eyes === 4) { put(x, EY); put(x - side, EY); put(x, EY + 1); } // a heavy lid
    };
    const patch = eyes === 5 ? -1 : eyes === 6 ? 1 : 0;
    if (patch !== -1) { if (patch) { put(LX, EY); put(LX, EY + 1); } else eye(LX, 1); }
    if (patch !== 1) { if (patch) { put(RX, EY); put(RX, EY + 1); } else eye(RX, -1); }
    if (patch) { // the patch and its strap, up across the brow
      const cx = patch < 0 ? LX : RX, s = -patch;
      for (let y = EY - 1; y <= EY + 2; y++) for (let x = cx - 1; x <= cx + 1; x++) put(x, y);
      for (let i = 1; i <= 5; i++) put(cx + s * (1 + i), EY - 1 - Math.ceil(i / 2));
    }
    // brows (none under a helm, which has its own brow)
    const br = hairStyle === 6 ? 0 : p[3], BY = 8;
    if (br === 1) { both(8, BY); both(9, BY); }
    if (br === 2) { both(8, BY); both(9, BY); both(10, BY); both(9, BY - 1); both(10, BY - 1); }
    if (br === 3) { both(8, BY - 1); both(9, BY); both(10, BY); }
    if (br === 4) { put(8, BY); put(9, BY); put(14, BY - 1); put(15, BY - 1); }
    // nose
    const no = p[4];
    if (no === 0) { put(11, 13); put(12, 13); }
    if (no === 1) { put(12, 11); put(12, 12); put(12, 13); put(11, 13); }
    if (no === 2) { put(12, 11); put(13, 12); put(13, 13); put(12, 13); put(11, 13); }
    if (no === 3) { put(10, 13); put(11, 12); put(12, 12); put(13, 13); }
    if (no === 4) { put(11, 11); put(12, 12); put(12, 13); put(11, 13); }
    // marks on the skin (only where the face is bare)
    const bare = (x, y) => inHead(x, y) && g[y][x] !== 1;
    const mark = (x, y) => { if (bare(x, y)) put(x, y); };
    const mk = p[8];
    if (mk === 1) { mark(14, 12); mark(15, 13); mark(16, 14); mark(14, 14); mark(16, 12); }
    if (mk === 2) { mark(8, 7); mark(9, 8); mark(9, 12); mark(10, 13); }
    if (mk === 3) { mark(7, 12); mark(8, 13); mark(7, 14); mark(8, 15); mark(16, 12); mark(15, 13); mark(16, 14); mark(15, 15); }
    if (mk === 4) { mark(7, 12); mark(9, 13); mark(8, 14); mark(14, 13); mark(16, 12); mark(15, 14); }
    if (mk === 5 && !patch) { for (let x = 6; x <= 17; x++) if (x < 10 || x > 13) mark(x, 12); }
    if (mk === 6) { mark(7, 10); mark(7, 12); mark(16, 10); mark(16, 12); mark(9, 14); mark(14, 14); }
    if (mk === 7) { mark(8, 13); mark(15, 12); mark(16, 14); mark(9, 15); mark(14, 15); }
    // mouth
    const MY = 15, mo = mk === 8 ? -1 : p[5];
    if (mo === 0) for (let x = 10; x <= 13; x++) put(x, MY);
    if (mo === 1) { put(10, MY); put(11, MY); put(12, MY); put(13, MY - 1); }
    if (mo === 2) { put(11, MY); put(12, MY); put(10, MY + 1); put(13, MY + 1); }
    if (mo === 3) { put(11, MY); put(12, MY); put(11, MY + 1); put(12, MY + 1); }
    if (mo === 4) { put(10, MY - 1); put(11, MY); put(12, MY); put(13, MY - 1); }
    if (mo === 5) { for (let x = 9; x <= 14; x++) put(x, MY); both(9, MY - 1); both(11, MY - 1); both(10, MY - 2); }
    if (mo === -1) { for (let x = 10; x <= 13; x++) { put(x, MY - 1); put(x, MY + 1); } put(9, MY); put(14, MY); put(12, MY); }
    // beards take the hair's shade
    const bd = p[9];
    if (bd === 1) for (let y = 14; y <= chin; y++) for (let x = 0; x < W; x++) if (inHead(x, y) && g[y][x] !== 1 && (x + y) % 2 === 0 && x % 2 === 0 && !(y <= MY + 1 && x >= 10 && x <= 13)) put(x, y);
    if (bd === 2) { for (let x = 10; x <= 13; x++) put(x, MY - 1); both(9, MY); both(9, MY + 1); }
    if (bd === 3 || bd === 4) {
      const cells = set();
      for (let y = 13; y <= chin + 1; y++) for (let x = 0; x < W; x++) {
        const w = y > chin ? hw(chin) - 1 : hw(y), inside = x >= 12 - w && x <= 11 + w;
        const lips = y >= MY - 1 && y <= MY && x >= 10 && x <= 13;
        if (inside && !lips && (y >= MY + 1 || Math.abs(x - 11.5) >= w - 1.5)) cells.add(key(x, y));
      }
      if (bd === 4) for (let y = chin + 2; y <= chin + 5; y++) { const w = Math.max(1, hw(chin) - (y - chin)); for (let x = 12 - w; x <= 11 + w; x++) cells.add(key(x, y)); }
      paint(cells, hairFill);
      for (let x = 10; x <= 13; x++) put(x, MY - 1, 2);
      if (mo !== 3 && mo !== -1) for (let x = 10; x <= 13; x++) put(x, MY, x === 10 || x === 13 ? 2 : 1);
      if (mo === 3) { put(11, MY); put(12, MY); }
    }

    // hair and hats on top
    const top = head.top;
    const cap = (from, to, extra = 1) => { const c = set(); for (let y = from; y <= to; y++) { const w = y < top ? hw(top) - 1 : hw(y) + extra; for (let x = 12 - w; x <= 11 + w; x++) c.add(key(x, y)); } return c; };
    const sideburns = (to = 9) => { const c = set(); for (let y = 6; y <= to; y++) { c.add(key(L(y), y)); c.add(key(W - 1 - L(y), y)); } return c; };
    const union = (...ss) => { const u = set(); ss.forEach(s => s.forEach(k => u.add(k))); return u; };
    const hs = hairStyle;
    if (hs === 1) paint(union(cap(top - 1, 6), sideburns()), hairFill);
    if (hs === 2) paint(union(cap(top - 1, 6), sideburns(10)), hairFill);
    if (hs === 3) {
      paint(union(cap(top - 1, 6), sideburns()), hairFill);
      const b = set(); const bx = L(12) - 2; for (let y = 10; y <= 19; y++) { b.add(key(bx, y)); b.add(key(bx + 1, y)); }
      paint(b, (x, y) => (y % 2 ? 1 : (shade === 0 ? (x === bx ? 2 : 1) : 2)));
    }
    if (hs === 4) {
      const c = set();
      for (let y = top - 2; y <= 19; y++) { const w = (y < top ? hw(top) : y > chin ? hw(chin) + 1 : hw(y)) + 2; for (let x = 12 - w; x <= 11 + w; x++) c.add(key(x, y)); }
      for (let y = 7; y <= chin; y++) { const w = hw(y) - 1; for (let x = 12 - w; x <= 11 + w; x++) c.delete(key(x, y)); }
      for (let y = chin + 1; y <= 19; y++) for (let x = 10; x <= 13; x++) c.delete(key(x, y));
      const under = g.map(r => r.slice());
      paint(c, () => 1);
      // the face inside the hood keeps what was drawn
      for (let y = 7; y <= chin; y++) { const w = hw(y) - 1; for (let x = 12 - w; x <= 11 + w; x++) g[y][x] = under[y][x]; }
      for (let y = chin + 1; y <= 19; y++) for (let x = 10; x <= 13; x++) g[y][x] = under[y][x];
    }
    if (hs === 5) { paint(union(sideburns(9)), hairFill); paint(cap(top - 1, 6), (x, y) => (y === 6 ? 2 : 1)); for (let x = 14; x <= 17 + (hw(6) > 5 ? 1 : 0); x++) put(x, 7); }
    if (hs === 6) {
      const c = cap(top - 1, 7);
      for (let y = 8; y <= 9; y++) { c.add(key(L(y), y)); c.add(key(W - 1 - L(y), y)); c.add(key(L(y) - 1, y)); c.add(key(W - L(y), y)); }
      paint(c, (x, y) => (y >= 7 ? (y === 7 ? 1 : 2) : (x + y) % 2 ? 2 : 1)); // a dithered steel cap, a solid rim
      for (let y = 8; y <= 11; y++) { put(11, y, 1); put(12, y, 1); } // the nasal guard
    }
    if (hs === 7) { paint(cap(top - 1, 6), hairFill); for (let x = L(6) - 1; x <= W - L(6); x++) put(x, 6, 1); put(11, 5, 2); put(12, 5, 2); put(11, 6, 2); put(12, 6, 2); put(10, 5); put(13, 5); put(11, 4); put(12, 4); }
    if (hs === 8) {
      paint(sideburns(9), hairFill);
      const crown = set(); const cw = Math.max(3, hw(top) - 1); for (let y = top - 2; y <= 5; y++) for (let x = 12 - cw; x <= 11 + cw; x++) crown.add(key(x, y));
      paint(crown, (x, y) => (y === 5 ? 2 : 1));
      const brim = set(); const bw = hw(7) + 3; for (let x = 12 - bw; x <= 11 + bw; x++) brim.add(key(x, 6));
      paint(brim, () => 1);
    }
    if (hs === 9) {
      const c = union(cap(top - 2, 6, 2), sideburns(10));
      for (let y = 6; y <= 11; y++) { c.add(key(L(y) - 1, y)); c.add(key(W - L(y), y)); }
      for (const k of [...c]) { const x = k % W, y = (k / W) | 0; if (y === top - 2 && (x % 3 === 0)) c.delete(k); }
      [[9, 7], [14, 7], [12, 7]].forEach(([x, y]) => c.add(key(x, y)));
      paint(c, hairFill);
    }
    if (hs === 10) {
      paint(cap(top - 1, 7), (x, y) => (y % 2 ? 1 : 2));
      const t = set(); const tx = W - L(8); [[tx, 8], [tx + 1, 9], [tx, 10], [tx + 1, 11]].forEach(([x, y]) => t.add(key(x, y)));
      paint(t, () => 1, false);
    }
    if (hs === 11) { const c = set(); for (let y = 7; y <= 10; y++) { c.add(key(L(y), y)); c.add(key(W - 1 - L(y), y)); c.add(key(L(y) - 1, y)); c.add(key(W - L(y), y)); } paint(c, hairFill); }
    if (hs === 12) {
      const c = cap(top - 1, 7, 1);
      for (let y = top - 2; y < top - 1; y++) for (let x = 7; x <= 16; x++) if (x % 3 !== 1) c.add(key(x, y));
      for (let y = 8; y <= 11; y++) { c.add(key(L(y) - 1, y)); c.add(key(W - L(y), y)); }
      for (let x = 7; x <= 16; x++) if (x % 3 === 0) c.delete(key(x, 7));
      paint(c, (x, y) => (shade === 0 ? ((x + 2 * y) % 4 === 0 ? 2 : 1) : shade === 1 ? ((x + y) % 2 ? 2 : 1) : ((x + 2 * y) % 4 === 0 ? 1 : 2)));
    }
    if (hs === 13) {
      const k = set(); for (let y = top - 3; y <= top - 1; y++) for (let x = 11; x <= 12; x++) k.add(key(x, y)); k.add(key(10, top - 2)); k.add(key(13, top - 2));
      paint(k, hairFill); for (let x = 10; x <= 13; x++) put(x, top - 1, 1);
    }
    if (hs === 14) paint(cap(top, 5, 0), hairFill);

    // the dead: crosses for eyes; the hurt: a plaster on the cheek
    if (state === 'dead') {
      const x3 = cx => { for (let y = EY - 2; y <= EY + 2; y++) for (let x = cx - 1; x <= cx + 1; x++) if (inHead(x, y)) put(x, y, 2); [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]].forEach(([dx, dy]) => put(cx + dx, EY + dy)); };
      if (patch !== -1) x3(LX); if (patch !== 1) x3(RX);
    }
    if (state === 'hurt') { // a bandage round the brow, over hair and hat alike
      const c = set(), by = 5, w = Math.max(hw(by), hw(by + 1)) + 1;
      for (let y = by; y <= by + 1; y++) for (let x = 12 - w; x <= 11 + w; x++) c.add(key(x, y));
      paint(c, () => 2);
      const tx = 12 + w; put(tx, by + 2); put(tx + 1, by + 3); put(tx - 1, by + 3); put(tx, by + 4);
    }
    return g;
  }

  // the picture: paper square, ink as one path. opts: size (css px), state ('dead', 'hurt'), label (for screen readers)
  function pic(c, opts = {}) {
    const p = parse(c) || parse(make(c || ''));
    const size = opts.size || 48, g = draw(p, opts.state || '');
    let d = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (g[y][x] !== 1) continue;
      let n = 1; while (x + n < W && g[y][x + n] === 1) n++;
      d += `M${x} ${y}h${n}v1h-${n}z`; x += n - 1;
    }
    const a11y = opts.label ? `role="img" aria-label="${String(opts.label).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))}"` : 'aria-hidden="true"';
    return `<svg class="face-pic${opts.cls ? ' ' + opts.cls : ''}${opts.state ? ' face-' + opts.state : ''}" data-face="${code(p)}" width="${size}" height="${size}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" focusable="false" ${a11y}><rect width="${W}" height="${H}" fill="var(--bg)"/><path fill="currentColor" d="${d}"/></svg>`;
  }

  window.Faces = { PARTS, parse, code, valid, make, reroll, change, describe, fromWords, pic, hash, draw };
})();
