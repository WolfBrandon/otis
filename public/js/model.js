// OTIS document model: object factories, geometry, borders, line routing and
// text layout. Pure functions only (no DOM) so it runs in Node tests too.
// See docs/FORMAT.md for the file format.

export const FORMAT_VERSION = 3;

let counter = 0;
export function uid() {
  counter = (counter + 1) % 1296;
  return Math.random().toString(36).slice(2, 7) + counter.toString(36);
}

// ── Border and line styles ──────────────────────────────────────────────────
// Border order: top-left, top, top-right, right, bottom-right, bottom, bottom-left, left

export const BORDERS = {
  single:         '┌─┐│┘─└│',
  double:         '╔═╗║╝═╚║',
  heavy:          '┏━┓┃┛━┗┃',
  rounded:        '╭─╮│╯─╰│',
  dashed:         '┌╌┐╎┘╌└╎',
  'heavy-dashed': '┏╍┓╏┛╍┗╏',
  ascii:          '+-+|+-+|',
  block:          '█▀███▄██',
  half:           '▛▀▜▐▟▄▙▌',
  outer:          '▗▄▖▌▘▀▝▐',
};
export const BORDER_NAMES = {
  none: 'None', single: 'Single', double: 'Double', heavy: 'Heavy', rounded: 'Rounded',
  dashed: 'Dashed', 'heavy-dashed': 'Heavy dashed', ascii: 'ASCII', block: 'Block',
  half: 'Half block (inner)', outer: 'Half block (outer)', custom: 'Custom…',
};

export function borderChars(obj) {
  if (obj.border === 'none' || !obj.border) return null;
  if (obj.border === 'custom') {
    const c = Array.from(obj.borderChars || '');
    if (c.length >= 8) return c.slice(0, 8);
    return Array.from(BORDERS.single);
  }
  return Array.from(BORDERS[obj.border] || BORDERS.single);
}

// Line styles: horizontal, vertical, then corners named by the arms they join:
// se ┌  sw ┐  ne └  nw ┘
export const LINES = {
  single:  { h: '─', v: '│', se: '┌', sw: '┐', ne: '└', nw: '┘' },
  double:  { h: '═', v: '║', se: '╔', sw: '╗', ne: '╚', nw: '╝' },
  heavy:   { h: '━', v: '┃', se: '┏', sw: '┓', ne: '┗', nw: '┛' },
  rounded: { h: '─', v: '│', se: '╭', sw: '╮', ne: '╰', nw: '╯' },
  dashed:  { h: '╌', v: '╎', se: '┌', sw: '┐', ne: '└', nw: '┘' },
  ascii:   { h: '-', v: '|', se: '+', sw: '+', ne: '+', nw: '+' },
};
export const LINE_NAMES = {
  single: 'Single', double: 'Double', heavy: 'Heavy', rounded: 'Rounded corners', dashed: 'Dashed', ascii: 'ASCII',
};

// Line end caps, keyed by the direction the line is travelling when it ends.
export const CAPS = {
  none:     null,
  arrow:    { e: '▶', w: '◀', n: '▲', s: '▼', ascii: { e: '>', w: '<', n: '^', s: 'v' } },
  triangle: { e: '▷', w: '◁', n: '△', s: '▽', ascii: { e: '>', w: '<', n: '^', s: 'v' } },
  dot:      { all: '●', ascii: { all: 'o' } },
  circle:   { all: '○', ascii: { all: 'o' } },
  diamond:  { all: '◆', ascii: { all: '*' } },
  square:   { all: '■', ascii: { all: '#' } },
  bar:      { e: '┤', w: '├', n: '┴', s: '┬', ascii: { all: '+' } },
};
export const CAP_NAMES = {
  none: 'None', arrow: 'Arrow ▶', triangle: 'Triangle ▷', dot: 'Dot ●', circle: 'Circle ○',
  diamond: 'Diamond ◆', square: 'Square ■', bar: 'Bar ┤',
};

export const BLOCK_GLYPHS = ['█', '▓', '▒', '░', '▀', '▄', '▌', '▐', '■', '▪', '●', '·', '╳', ' '];
export const CURSOR_GLYPHS = ['█', '▌', '▏', '▁', '_', '▶', '❯', '›', '>', '●', '◆', '▸'];

// ── Factories ────────────────────────────────────────────────────────────────

const base = () => ({
  id: uid(), name: '', fg: null, bg: null,
  attrs: { bold: false, italic: false, underline: false, dim: false, strike: false },
  font: null,
});

export function makeBox(x, y, w, h, opts = {}) {
  return {
    ...base(), type: 'box', x, y, w, h,
    border: 'single', borderChars: null, borderFg: null, fill: null,
    title: '', titleAlign: 'left',
    text: '', spans: [], align: 'left', valign: 'top', padding: 1, autoSize: false, transparent: false,
    ...opts,
  };
}

export function makeText(x, y, text = '', opts = {}) {
  const o = {
    ...base(), type: 'text', x, y, w: 1, h: 1,
    border: 'none', borderChars: null, borderFg: null, fill: null,
    title: '', titleAlign: 'left',
    text, spans: [], align: 'left', valign: 'top', padding: 0, autoSize: true, transparent: false,
    ...opts,
  };
  if (o.autoSize) fitText(o);
  return o;
}

export function makeLine(x1, y1, x2, y2, opts = {}) {
  return {
    ...base(), type: 'line', points: [[x1, y1], [x2, y2]], route: 'hv',
    style: 'single', start: 'none', end: 'arrow', ...opts,
  };
}

export function makeBlock(x, y, w, h, glyph = '█', opts = {}) {
  return { ...base(), type: 'block', x, y, w, h, glyph, ...opts };
}

export function makeCursor(x, y, glyph = '█', opts = {}) {
  return { ...base(), type: 'cursor', x, y, glyph, blink: true, ...opts };
}

export function makePaint(x, y, opts = {}) {
  return { ...base(), type: 'paint', x, y, cells: [], ...opts };
}

export function makeTable(x, y, cols = 3, rows = 3, opts = {}) {
  const t = {
    ...base(), type: 'table', x, y,
    colWidths: Array(cols).fill(12), rowHeights: Array(rows).fill(1),
    cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r === 0 ? `Column ${c + 1}` : '')),
    aligns: Array(cols).fill('left'),
    border: 'single', borderFg: null, header: true, headerFg: null, headerBg: null,
    colLines: true, rowLines: false, padding: 1, cellStyles: {},
    ...opts,
  };
  return t;
}

export function makeGroup(children, opts = {}) {
  return { ...base(), type: 'group', children, ...opts };
}

export function makeLayer(name = 'Layer') {
  return { id: uid(), name, visible: true, locked: false, objects: [] };
}

// A tab is one screen of the design, with its own canvas size and layers.
export function makeTab(name = 'Main', cols = 100, rows = 30, id = uid()) {
  return { id, name, cols, rows, layers: [makeLayer('Layer 1')] };
}

// `cols` and `rows` size the first tab.
export function makeProject({ cols = 100, rows = 30, ...opts } = {}) {
  return {
    otis: FORMAT_VERSION,
    id: uid(),
    name: 'Untitled',
    font: { family: 'JetBrainsMono Nerd Font', size: 16, lineHeight: 1.2 },
    palette: null,
    background: 'background',
    foreground: 'foreground',
    mergeJunctions: true,
    tabs: [makeTab('Main', cols, rows, 'main')],
    ...opts,
  };
}

export const TYPE_NAMES = {
  box: 'Box', text: 'Text', line: 'Arrow', block: 'Block', cursor: 'Cursor', paint: 'Drawing', group: 'Group', table: 'Table',
};

export function displayName(o) {
  if (o.name) return o.name;
  if (o.art) return 'TextArt “' + String(o.art.text).slice(0, 20) + '”';
  if (o.type === 'text' && o.text) return '“' + o.text.split('\n')[0].slice(0, 24) + '”';
  if (o.type === 'box' && o.title) return 'Box “' + o.title.slice(0, 20) + '”';
  if (o.type === 'table') return `Table ${o.colWidths.length}×${o.rowHeights.length}`;
  return TYPE_NAMES[o.type] || o.type;
}

// ── Geometry ─────────────────────────────────────────────────────────────────

export function bounds(o) {
  switch (o.type) {
    case 'line': {
      const xs = o.points.map(p => p[0]), ys = o.points.map(p => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
    }
    case 'cursor':
      return { x: o.x, y: o.y, w: 1, h: 1 };
    case 'paint': {
      if (!o.cells.length) return { x: o.x, y: o.y, w: 1, h: 1 };
      let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
      for (const [dx, dy] of o.cells) {
        if (dx < minx) minx = dx; if (dx > maxx) maxx = dx;
        if (dy < miny) miny = dy; if (dy > maxy) maxy = dy;
      }
      return { x: o.x + minx, y: o.y + miny, w: maxx - minx + 1, h: maxy - miny + 1 };
    }
    case 'group':
      return unionBounds(o.children.map(bounds));
    case 'table': {
      const t = tableLayout(o);
      return { x: o.x, y: o.y, w: t.w, h: t.h };
    }
    default:
      return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
}

export function unionBounds(list) {
  if (!list.length) return { x: 0, y: 0, w: 0, h: 0 };
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const b of list) {
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function translate(o, dx, dy) {
  if (o.type === 'line') o.points = o.points.map(([x, y]) => [x + dx, y + dy]);
  else if (o.type === 'group') o.children.forEach(c => translate(c, dx, dy));
  else { o.x += dx; o.y += dy; }
}

export const RESIZABLE = new Set(['box', 'text', 'block']);

export function rectsIntersect(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// Does cell (x, y) hit the object?
export function hitTest(o, x, y) {
  switch (o.type) {
    case 'line': return linePath(o).some(c => c.x === x && c.y === y);
    case 'paint': return o.cells.some(([dx, dy]) => o.x + dx === x && o.y + dy === y);
    case 'group': return o.children.some(c => hitTest(c, x, y));
    default: {
      const b = bounds(o);
      return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
    }
  }
}

// Deep copy with fresh ids.
export function cloneObject(o) {
  const c = structuredClone(o);
  const reid = n => { n.id = uid(); if (n.children) n.children.forEach(reid); };
  reid(c);
  return c;
}

// Walk every object including group children.
export function* walk(objects) {
  for (const o of objects) {
    yield o;
    if (o.type === 'group') yield* walk(o.children);
  }
}

// ── Line routing ─────────────────────────────────────────────────────────────

// Cells along the line, each with the set of directions it connects to.
// Returns [{ x, y, dirs: Set('n'|'e'|'s'|'w') }] in path order.
export function linePath(o) {
  const pts = [];
  const push = (x, y) => {
    const last = pts[pts.length - 1];
    if (!last || last[0] !== x || last[1] !== y) pts.push([x, y]);
  };
  const walkTo = (x1, y1, x2, y2) => {
    // straight run from (x1,y1) to (x2,y2), one axis only
    const sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1);
    let x = x1, y = y1;
    push(x, y);
    while (x !== x2 || y !== y2) { x += sx; y += sy; push(x, y); }
  };
  const p = o.points;
  for (let i = 0; i < p.length - 1; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[i + 1];
    if (o.route === 'vh') { walkTo(x1, y1, x1, y2); walkTo(x1, y2, x2, y2); }
    else { walkTo(x1, y1, x2, y1); walkTo(x2, y1, x2, y2); }
  }
  if (!pts.length) pts.push([p[0][0], p[0][1]]);
  const dirTo = (a, b) => b[0] > a[0] ? 'e' : b[0] < a[0] ? 'w' : b[1] > a[1] ? 's' : 'n';
  return pts.map((pt, i) => {
    const dirs = new Set();
    if (i > 0) dirs.add(dirTo(pt, pts[i - 1]));
    if (i < pts.length - 1) dirs.add(dirTo(pt, pts[i + 1]));
    return { x: pt[0], y: pt[1], dirs };
  });
}

const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

// Character for one path cell.
export function lineChar(style, dirs) {
  const L = LINES[style] || LINES.single;
  const has = d => dirs.has(d);
  if (dirs.size === 0) return L.h;
  if (has('s') && has('e')) return L.se;
  if (has('s') && has('w')) return L.sw;
  if (has('n') && has('e')) return L.ne;
  if (has('n') && has('w')) return L.nw;
  if (has('e') || has('w')) return L.h;
  return L.v;
}

// Cap glyph for an end of the line. `heading` is the direction of travel.
export function capChar(cap, style, heading) {
  const c = CAPS[cap];
  if (!c) return null;
  const set = style === 'ascii' ? c.ascii : c;
  return set.all || set[heading] || null;
}

// Full list of { x, y, ch } for a line object.
export function lineCells(o) {
  const path = linePath(o);
  const cells = path.map(c => ({ x: c.x, y: c.y, dirs: c.dirs, ch: lineChar(o.style, c.dirs) }));
  if (path.length > 1) {
    const first = path[0], last = path[path.length - 1];
    const startHeading = OPPOSITE[[...first.dirs][0]];   // travelling away from the line
    const endHeading = OPPOSITE[[...last.dirs][0]];
    const s = capChar(o.start, o.style, startHeading);
    const e = capChar(o.end, o.style, endHeading);
    if (s) cells[0].ch = s;
    if (e) cells[cells.length - 1].ch = e;
  }
  return cells;
}

// ── Text layout ──────────────────────────────────────────────────────────────

export const chars = s => Array.from(s ?? '');

// Text inset inside a frame: the border on every side, plus `padding`
// columns left and right (TUI panels put text right under the border).
export function frameInset(o) {
  const b = o.border && o.border !== 'none' ? 1 : 0;
  return { x: b + (o.padding || 0), y: b };
}

// Lay out text inside a w×h area. Returns rows of
// { start, end, x, y } where start/end index into Array.from(text) and x/y are
// the cell offset of the row inside the area.
export function layoutText(text, w, h, { wrap = true, align = 'left', valign = 'top' } = {}) {
  const cs = chars(text.replace(/\t/g, '    '));
  const rows = [];
  let i = 0;
  while (i <= cs.length) {
    // one hard line: i .. nl
    let nl = cs.indexOf('\n', i);
    if (nl === -1) nl = cs.length;
    let s = i;
    if (!wrap || w <= 0 || nl - s <= w) rows.push({ start: s, end: nl });
    else {
      while (nl - s > w) {
        // break at the last space inside the width, else hard break
        let br = -1;
        for (let k = s + w; k > s; k--) if (cs[k] === ' ') { br = k; break; }
        if (br === -1) { rows.push({ start: s, end: s + w }); s = s + w; }
        else { rows.push({ start: s, end: br, soft: true }); s = br + 1; }
      }
      rows.push({ start: s, end: nl });
    }
    i = nl + 1;
  }
  const offY = valign === 'middle' ? Math.floor((h - rows.length) / 2)
    : valign === 'bottom' ? h - rows.length : 0;
  rows.forEach((r, n) => {
    const len = r.end - r.start;
    r.x = align === 'center' ? Math.floor((w - len) / 2) : align === 'right' ? w - len : 0;
    r.y = Math.max(0, offY) + n;
  });
  return { chars: cs, rows };
}

// Size a text object (autoSize) to fit its text.
export function fitText(o) {
  const lines = (o.text || '').replace(/\t/g, '    ').split('\n');
  const ins = frameInset(o);
  const titleW = o.title ? chars(o.title).length + 4 : 0;
  o.w = Math.max(1, ...lines.map(l => chars(l).length), titleW - ins.x * 2) + ins.x * 2;
  o.h = Math.max(1, lines.length) + ins.y * 2;
  return o;
}

// Where the caret for text index `idx` sits, relative to the object origin.
export function caretCell(o, idx) {
  const ins = frameInset(o);
  const { rows } = layoutText(o.text || '', o.w - ins.x * 2, o.h - ins.y * 2,
    { wrap: !o.autoSize, align: o.align, valign: o.valign });
  let row = rows[rows.length - 1];
  for (let n = 0; n < rows.length; n++) {
    const r = rows[n];
    const next = rows[n + 1];
    if (idx >= r.start && (idx < r.end || idx === r.end && (!next || next.start > idx || !r.soft))) { row = r; break; }
  }
  return { x: ins.x + row.x + (idx - row.start), y: ins.y + row.y, rows };
}

// Text index nearest to a cell (relative to the object origin).
export function indexAtCell(o, cx, cy) {
  const ins = frameInset(o);
  const { rows } = layoutText(o.text || '', o.w - ins.x * 2, o.h - ins.y * 2,
    { wrap: !o.autoSize, align: o.align, valign: o.valign });
  let best = rows[0];
  for (const r of rows) if (Math.abs(ins.y + r.y - cy) < Math.abs(ins.y + best.y - cy)) best = r;
  const col = cx - ins.x - best.x;
  return best.start + Math.max(0, Math.min(best.end - best.start, col));
}

// The word (or run of spaces or punctuation) at text index `i` → [start, end].
export function wordAt(text, i) {
  const cs = chars(text);
  const kind = k => cs[k] === '\n' ? 0 : /[\p{L}\p{N}_]/u.test(cs[k]) ? 1 : /\s/.test(cs[k]) ? 2 : 3;
  if ((i >= cs.length || cs[i] === '\n') && i > 0 && cs[i - 1] !== '\n') i--;
  if (i >= cs.length || cs[i] === '\n') return [i, i];
  let a = i, b = i + 1;
  while (a > 0 && kind(a - 1) === kind(i)) a--;
  while (b < cs.length && kind(b) === kind(i)) b++;
  return [a, b];
}

// Cells (relative to the frame) covered by the characters from index a to b,
// for drawing a text selection. A line break shows as a cell at its line's end.
export function rangeCells(o, a, b) {
  const ins = frameInset(o);
  const iw = o.w - ins.x * 2, ih = o.h - ins.y * 2;
  const { chars: cs, rows } = layoutText(o.text || '', iw, ih, { wrap: !o.autoSize, align: o.align, valign: o.valign });
  const at = laidIndex(o.text || '');
  const A = at[a] ?? a, B = at[b] ?? b;
  const out = [];
  for (const r of rows) {
    if (r.y >= ih) break;
    const x = i => r.x + i - r.start;
    for (let i = Math.max(r.start, A); i < Math.min(r.end, B); i++) if (x(i) >= 0 && x(i) < iw) out.push({ x: ins.x + x(i), y: ins.y + r.y });
    // the line break, or the space the line wraps at
    if ((r.soft || cs[r.end] === '\n') && r.end >= A && r.end < B && x(r.end) <= iw) out.push({ x: ins.x + x(r.end), y: ins.y + r.y });
  }
  return out;
}

// Where each character of `text` lands after layoutText turns tabs into 4 spaces.
function laidIndex(text) {
  const out = [];
  let k = 0;
  for (const c of chars(text)) { out.push(k); k += c === '\t' ? 4 : 1; }
  out.push(k);
  return out;
}

// ── Text styles ──────────────────────────────────────────────────────────────
// `spans` color parts of a text: [{ start, end, fg, bg, attrs }], indexes into
// chars(text), the end not included. A span sets only what it overrides, and
// its attrs only the attributes it changes ({ bold: true }).

// Each character's style: what the spans set ({ fg, bg, attrs }), or null.
export function charStyles(spans, n) {
  const out = new Array(n).fill(null);
  for (const s of spans || []) {
    for (let i = Math.max(0, s.start | 0); i < Math.min(n, s.end | 0); i++) {
      const c = out[i] = { ...out[i] };
      if (s.fg != null) c.fg = s.fg;
      if (s.bg != null) c.bg = s.bg;
      if (s.attrs) c.attrs = { ...c.attrs, ...s.attrs };
    }
  }
  return out;
}

// Styles per character → spans, joining neighbours that look the same.
export function packSpans(styles) {
  const out = [];
  styles.forEach((s, i) => {
    if (!s || !Object.keys(s).length) return;
    const last = out[out.length - 1];
    const { start, end, ...prev } = last || {};
    if (last && end === i && JSON.stringify(prev) === JSON.stringify(s)) last.end = i + 1;
    else out.push({ start: i, end: i + 1, ...structuredClone(s) });
  });
  return out;
}

// Spans with `patch` ({ fg }, { bg } or { attrs: { bold: true } }) applied to
// the characters from a to b of a text n characters long. A null value takes
// the override off, so the text shows the object's own style again.
export function styleRange(spans, n, a, b, patch) {
  const styles = charStyles(spans, n);
  for (let i = Math.max(0, a); i < Math.min(n, b); i++) {
    const s = { ...styles[i] };
    for (const k of ['fg', 'bg']) if (k in patch) { if (patch[k] == null) delete s[k]; else s[k] = patch[k]; }
    if (patch.attrs) {
      const at = { ...s.attrs };
      for (const [k, v] of Object.entries(patch.attrs)) { if (v == null) delete at[k]; else at[k] = v; }
      if (Object.keys(at).length) s.attrs = at; else delete s.attrs;
    }
    styles[i] = Object.keys(s).length ? s : null;
  }
  return packSpans(styles);
}

// Spans moved along with an edit from `before` to `after`. The edit is found by
// comparing the two; `caret` (where the caret ends up in `after`) says where
// it was when that's ambiguous, as when typing a letter next to the same
// letter. New characters take the style of the first one they replace, else
// of the one before them, like typing in a word processor.
export function retext(before, after, spans, caret = null) {
  if (!spans?.length) return [];
  const a = chars(before), b = chars(after);
  const n = Math.min(a.length, b.length);
  let p = 0, s = 0;
  const pre = lim => { while (p < lim && a[p] === b[p]) p++; };
  const suf = lim => { while (s < lim && a[a.length - 1 - s] === b[b.length - 1 - s]) s++; };
  if (caret == null) { pre(n); suf(n - p); }
  else { suf(Math.max(0, Math.min(n, b.length - caret))); pre(n - s); }
  const st = charStyles(spans, a.length);
  const like = a.length - s > p ? st[p] : p > 0 ? st[p - 1] : st[0] ?? null;
  return packSpans([...st.slice(0, p), ...Array(b.length - p - s).fill(like), ...st.slice(a.length - s)]);
}

// The styles layoutText's characters get (it turns a tab into 4 spaces).
export function laidStyles(text, spans) {
  const cs = chars(text), st = charStyles(spans, cs.length);
  return cs.flatMap((c, i) => c === '\t' ? [st[i], st[i], st[i], st[i]] : [st[i]]);
}

// ── Tables ───────────────────────────────────────────────────────────────────
// colWidths/rowHeights are the cell sizes; borders and divider lines add one
// cell each. A header row always gets a line under it; `rowLines` adds lines
// between the other rows too.

export const TABLE_BORDERS = ['single', 'double', 'heavy', 'rounded', 'dashed', 'ascii', 'none'];

export function tableLayout(o) {
  const b = o.border && o.border !== 'none' ? 1 : 0;
  const nc = o.colWidths.length, nr = o.rowHeights.length;
  const xs = [], ys = [], vlines = [], hlines = [];
  let x = o.x + b;
  o.colWidths.forEach((w, i) => {
    xs.push(x);
    x += w;
    if (i < nc - 1 && o.colLines) { vlines.push(x); x += 1; }
  });
  let y = o.y + b;
  o.rowHeights.forEach((h, j) => {
    ys.push(y);
    y += h;
    if (j < nr - 1 && (o.rowLines || (o.header && j === 0))) { hlines.push(y); y += 1; }
  });
  return { b, xs, ys, vlines, hlines, w: x + b - o.x, h: y + b - o.y };
}

// The cell at (x, y); a point on a divider counts as the cell before it.
export const cellKey = (r, c) => r + ',' + c;

export function tableCellAt(o, x, y) {
  const t = tableLayout(o);
  let c = 0, r = 0;
  t.xs.forEach((cx, i) => { if (x >= cx) c = i; });
  t.ys.forEach((ry, j) => { if (y >= ry) r = j; });
  return [r, c];
}

// A table cell as a borderless frame, so text layout and editing can treat it
// like a text object.
export function cellFrame(o, r, c) {
  const t = tableLayout(o);
  return {
    x: t.xs[c], y: t.ys[r], w: o.colWidths[c], h: o.rowHeights[r],
    border: 'none', padding: Math.min(o.padding ?? 1, Math.floor((o.colWidths[c] - 1) / 2)),
    align: o.aligns?.[c] || 'left', valign: 'top', autoSize: false,
    text: o.cells[r]?.[c] ?? '', spans: o.cellStyles?.[cellKey(r, c)]?.spans || [],
  };
}

// A table row's style: the header row has its own colors and is bold, the
// other rows take the table's.
export function rowStyle(o, r) {
  return o.header && r === 0 ? { fg: o.headerFg ?? null, bg: o.headerBg ?? null, attrs: { bold: true } }
    : { fg: o.fg ?? null, bg: o.bg ?? null, attrs: { ...o.attrs } };
}

// A cell's style: its row's, with the cell's own on top.
export function cellStyle(o, r, c) {
  const row = rowStyle(o, r), own = o.cellStyles?.[cellKey(r, c)] || {};
  return { fg: own.fg ?? row.fg, bg: own.bg ?? row.bg, attrs: { ...row.attrs, ...own.attrs } };
}

// Change one cell's style ({ fg, bg, attrs, spans }); a null or empty field
// is taken off, so the cell shows its row's style again.
export function setCellStyle(o, r, c, patch) {
  const k = cellKey(r, c);
  const s = { ...o.cellStyles?.[k], ...patch };
  for (const f of Object.keys(s)) if (s[f] == null || (typeof s[f] === 'object' && !Object.keys(s[f]).length)) delete s[f];
  o.cellStyles = { ...o.cellStyles };
  if (Object.keys(s).length) o.cellStyles[k] = s;
  else delete o.cellStyles[k];
}

// Where each column's right edge and each row's bottom edge sit, in
// fractional cells (the middle of the divider line, or the gap between cells).
export function tableEdges(o) {
  const t = tableLayout(o);
  const cols = o.colWidths.map((w, i) => {
    const end = t.xs[i] + w;
    const line = !!(i < o.colWidths.length - 1 ? o.colLines : t.b);
    return { i, x: line ? end + 0.5 : end, line };
  });
  const rows = o.rowHeights.map((h, j) => {
    const end = t.ys[j] + h;
    const line = !!(j < o.rowHeights.length - 1 ? t.hlines.includes(end) : t.b);
    return { j, y: line ? end + 0.5 : end, line };
  });
  return { cols, rows, w: t.w, h: t.h };
}

// Spread a table over a w×h area (the table tool's drag).
export function fitTableTo(o, w, h) {
  const b = o.border && o.border !== 'none' ? 1 : 0;
  const nc = o.colWidths.length, nr = o.rowHeights.length;
  const lines = o.rowLines ? nr - 1 : o.header && nr > 1 ? 1 : 0;
  const spread = (total, n) => Array.from({ length: n }, (_, i) => Math.max(1, Math.floor(total / n) + (i < total % n ? 1 : 0)));
  o.colWidths = spread(w - 2 * b - (o.colLines ? nc - 1 : 0), nc);
  o.rowHeights = spread(h - 2 * b - lines, nr);
  return o;
}

export function resizeTable(o, cols, rows) {
  cols = Math.max(1, Math.min(50, cols));
  rows = Math.max(1, Math.min(200, rows));
  while (o.colWidths.length < cols) { o.colWidths.push(o.colWidths[o.colWidths.length - 1] || 12); o.aligns.push('left'); }
  o.colWidths.length = cols;
  o.aligns.length = cols;
  while (o.rowHeights.length < rows) o.rowHeights.push(1);
  o.rowHeights.length = rows;
  while (o.cells.length < rows) o.cells.push([]);
  o.cells.length = rows;
  o.cells = o.cells.map(row => { row = row.slice(0, cols); while (row.length < cols) row.push(''); return row; });
  for (const k of Object.keys(o.cellStyles || {})) {
    const [r, c] = k.split(',').map(Number);
    if (!(r < rows && c < cols)) delete o.cellStyles[k];
  }
  return o;
}

// ── Scaling ──────────────────────────────────────────────────────────────────
// Copies of `objects` scaled from the area `from` to the area `to` (both
// { x, y, w, h } in cells). Cells map so the area's first and last cells stay
// first and last, and objects that share a cell (a divider ending on a
// border, boxes sharing an edge) still share it. What can't change size (text
// that fits itself, cursors) keeps its size and moves with its middle.
export function scaleObjects(objects, from, to) {
  const axis = (a0, n0, a1, n1) => n0 > 1 ? c => a1 + Math.round((c - a0) * (n1 - 1) / (n0 - 1)) : () => a1;
  const fx = axis(from.x, from.w, to.x, to.w), fy = axis(from.y, from.h, to.y, to.h);
  // first and last cell of a run → [start, length]
  const span = (f, start, len, min) => { const a = f(start); return [a, Math.max(min, f(start + len - 1) - a + 1)]; };
  // same size, middle cell mapped, kept inside the new area
  const keep = (f, start, len, a1, n1) => Math.max(a1, Math.min(a1 + n1 - len, f(start + (len >> 1)) - (len >> 1)));
  // drawn cells tile like pixels: cell c becomes the cells from edge c to edge c + 1
  const edge = (a0, n0, a1, n1) => e => a1 + Math.round((e - a0) * n1 / n0);
  const ex = edge(from.x, from.w, to.x, to.w), ey = edge(from.y, from.h, to.y, to.h);
  const cover = (e, c) => [e(c), Math.max(e(c), e(c + 1) - 1)];
  const scale = o => {
    switch (o.type) {
      case 'group': o.children.forEach(scale); break;
      case 'line': o.points = o.points.map(([x, y]) => [fx(x), fy(y)]); break;
      case 'cursor': o.x = fx(o.x); o.y = fy(o.y); break;
      case 'paint': {
        const ax = ex(o.x), ay = ey(o.y), out = new Map();
        for (const [dx, dy, ...rest] of o.cells) {
          const [x1, x2] = cover(ex, o.x + dx), [y1, y2] = cover(ey, o.y + dy);
          for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) out.set(x + ',' + y, [x - ax, y - ay, ...rest]);
        }
        o.x = ax; o.y = ay; o.cells = [...out.values()];
        break;
      }
      case 'table': {
        const t = tableLayout(o);
        const [x, w] = span(fx, o.x, t.w, 0), [y, h] = span(fy, o.y, t.h, 0);
        const sum = a => a.reduce((s, v) => s + v, 0);
        o.colWidths = spread(o.colWidths, w - (t.w - sum(o.colWidths)));
        o.rowHeights = spread(o.rowHeights, h - (t.h - sum(o.rowHeights)));
        o.x = x; o.y = y;
        break;
      }
      default:   // box, text, block
        if (o.autoSize) { o.x = keep(fx, o.x, o.w, to.x, to.w); o.y = keep(fy, o.y, o.h, to.y, to.h); break; }
        { const min = o.border && o.border !== 'none' ? 2 : 1;
          [o.x, o.w] = span(fx, o.x, o.w, min); [o.y, o.h] = span(fy, o.y, o.h, min); }
    }
  };
  return objects.map(o => { const c = structuredClone(o); scale(c); return c; });
}

// Split `total` cells over sizes in proportion (at least 1 each).
function spread(sizes, total) {
  const all = sizes.reduce((s, v) => s + v, 0);
  const raw = sizes.map(v => v * total / all);
  const out = raw.map(r => Math.max(1, Math.floor(r)));
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) { if (left <= 0) break; out[i]++; left--; }
  return out;
}
