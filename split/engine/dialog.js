// Dialog boxes: a frame with a title bar and a close button; everything else is blocked meanwhile.
import { ui, region, fill, frame, round, text, dither, strip, SMALL, button } from './gui.js';
import { textWidth } from './pixel.js';

function wrapText(t, w) {
  const lines = [];
  let line = '';
  for (const word of t.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (textWidth(next) > w && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

let last = null; // the box drawn last
export function dialogBox(w, h, title, close, tip = 'Close · Esc') {
  const T = ui.T;
  w = Math.min(w, ui.W - 8); h = Math.min(h, ui.H - 8);
  const x = (ui.W - w) >> 1, y = (ui.H - h) >> 1;
  last = { x, y, w, h };
  region(0, 0, ui.W, ui.H, { block: true, down: () => {} });
  dither(0, 0, ui.W, ui.H, T.shade);
  fill(x + 2, y + h, w, 2, T.dropShadow); fill(x + w, y + 2, 2, h, T.dropShadow); // its drop shadow
  frame(x, y, w, h, T.edge, 'button', 'copy');
  fill(x + 1, y + 1, w - 2, h - 2, T.face);
  ui.under = T.face; // what goes in it is on its face
  fill(x + 1, y + 1, w - 2, 12, T.sel);
  text(title, x + 4, y + 4, T.selInk);
  fill(x, y + 13, w, 1, T.edge);
  round(x, y, w, h);
  strip(x + w - 14, y, [{ id: 'dlgClose', icon: 'close', tip, click: () => close() }], SMALL);
  return { x, y: y + 14, w, h: h - 14 };
}

// The status line is under the dialog's shade: a dialog shows the tip of what is hovered right under its box.
export function drawDialogTip() {
  const tip = ui.hover?.tip, b = last, T = ui.T;
  if (!tip || !b) return;
  const lines = wrapText(tip, Math.max(60, b.w - 8));
  const h = lines.length * 8 + 5, w = Math.min(b.w, Math.max(...lines.map(textWidth)) + 8);
  const x = b.x + ((b.w - w) >> 1), y = Math.min(ui.H - h - 1, b.y + b.h + 5);
  frame(x, y, w, h, T.edge, 'button', 'copy');
  fill(x + 1, y + 1, w - 2, h - 2, T.face);
  lines.forEach((l, i) => text(l, x + 4, y + 3 + i * 8, T.ink));
}

// A message, or a question with a verb / Cancel. d: { text, ok (the button), info: only that button }
export function drawMessage(d, close) {
  const T = ui.T, lines = wrapText(d.text, 180);
  const r = dialogBox(196, 14 + 10 + lines.length * 8 + 22, 'SEGA PAINT', close);
  lines.forEach((l, i) => text(l, r.x + 8, r.y + 8 + i * 8, T.ink));
  const by = r.y + r.h - 19;
  const wOk = textWidth(d.ok) + 10, wC = textWidth('CANCEL') + 10;
  button(r.x + r.w - 8 - wOk, by, d.ok, { id: 'askOk', primary: true, click: () => close(true) });
  if (!d.info) button(r.x + r.w - 8 - wOk - 4 - wC, by, 'CANCEL', { id: 'askCancel', click: () => close(false) });
}
