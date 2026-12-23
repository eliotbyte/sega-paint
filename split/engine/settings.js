// The settings both applications have: the size of the pixels and the sound (playback.js).
import { ui, text, button, resizeScreen } from './gui.js';
import { textWidth, THEMES } from './pixel.js';
import { dialogBox } from './dialog.js';
import { S, SOUND_PRESETS, setPreset, setSound, setOutput, loadSound } from './playback.js';

const THEME_KEY = 'segapaint:theme', SCALE_KEY = 'segapaint:scale';
const SCALES = [2, 3, 4, 5, 6];
const WORDS = {
  en: { title: 'SETTINGS', close: 'Close · Esc', size: 'SCREEN SIZE', big: 'Too big for this window: shown smaller', px: 'Pixels x', small: 'WINDOW TOO SMALL: x', sound: 'SOUND', done: 'DONE', version: 'VERSION',
    sega: ['ANALOG SEGA', 'A Mega Drive 2 through its amp, as the console sounds'], digital: ['DIGITAL CLEAN', 'The chips as they are, notes fade out smoothly'], custom: ['CUSTOM', 'Choose the chip and the output'],
    chip: 'CHIP', model1: ['MODEL 1', 'First Mega Drive, gritty DAC'], model2: ['MODEL 2', 'Mega Drive 2: fading notes turn metallic'], clean: ['CLEAN', 'No grit, notes fade out smoothly'],
    output: 'OUTPUT', dig: ['DIGITAL', 'The chips as they are'], ana: ['ANALOG', 'Through a console amp: warmer, a little hiss'] },
  ru: { title: 'НАСТРОЙКИ', close: 'Закрыть · Esc', size: 'РАЗМЕР ЭКРАНА', big: 'Слишком крупно для этого окна: показано мельче', px: 'Пиксели x', small: 'ОКНО СЛИШКОМ МАЛО: x', sound: 'ЗВУК', done: 'ГОТОВО', version: 'ВЕРСИЯ',
    sega: ['АНАЛОГ SEGA', 'Mega Drive 2 через её усилитель, как звучит приставка'], digital: ['ЧИСТАЯ ЦИФРА', 'Чипы как есть, ноты затихают плавно'], custom: ['СВОЙ', 'Выбрать чип и выход'],
    chip: 'ЧИП', model1: ['МОДЕЛЬ 1', 'Первая Mega Drive, шершавый ЦАП'], model2: ['МОДЕЛЬ 2', 'Mega Drive 2: затихающие ноты звенят металлом'], clean: ['ЧИСТЫЙ', 'Без шероховатостей, ноты затихают плавно'],
    output: 'ВЫХОД', dig: ['ЦИФРОВОЙ', 'Чипы как есть'], ana: ['АНАЛОГОВЫЙ', 'Через усилитель приставки: теплее, с лёгким шипением'] },
};

// Before the screen is made (initScreen): the theme, the pixels and the sound as they were left.
export function loadSettings() {
  setTheme('dark'); // the only theme
  try { const k = +localStorage.getItem(SCALE_KEY); if (SCALES.includes(k)) ui.scale = k; } catch (e) { /* ignore */ }
  loadSound();
}
function setTheme(name) {
  ui.T = THEMES[name];
  document.body.style.background = ui.T.bg;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ui.T.bg);
  try { localStorage.setItem(THEME_KEY, name); } catch (e) { /* ignore */ }
}
function setPixelScale(k) {
  ui.scale = k;
  try { localStorage.setItem(SCALE_KEY, String(k)); } catch (e) { /* ignore */ }
  resizeScreen();
}
export function drawSettings(lang, version, close) {
  const T = ui.T, w = WORDS[lang];
  const custom = S.preset === 'custom';
  const r = dialogBox(200, 14 + (custom ? 164 : 108), w.title, close, w.close);
  text(w.size, r.x + 8, r.y + 7, T.dim);
  let x = r.x + 8;
  for (const k of SCALES) {
    x += button(x, r.y + 15, 'x' + k, { id: 'scale' + k, w: 23, primary: ui.scale === k, tip: k > ui.fit ? w.big : w.px + k, click: () => setPixelScale(k) }) + 3;
  }
  if (ui.scale > ui.fit) text(w.small + ui.SC, r.x + 8, r.y + 31, T.red);
  text(w.sound, r.x + 8, r.y + 43, T.dim);
  const pick = (by, id, [label, tip], primary, click) => { x += button(x, by, label, { id, primary, tip, click }) + 3; };
  x = r.x + 8;
  for (const k of Object.keys(SOUND_PRESETS)) pick(r.y + 51, 'preset-' + k, w[k], S.preset === k, () => setPreset(k));
  pick(r.y + 51, 'preset-custom', w.custom, custom, () => setPreset('custom'));
  let y = r.y + 71;
  if (custom) {
    text(w.chip, r.x + 8, y, T.dim);
    x = r.x + 8;
    pick(y + 8, 'soundModel1', w.model1, S.sound === 'model1', () => setSound('model1'));
    pick(y + 8, 'soundModel2', w.model2, S.sound === 'model2', () => setSound('model2'));
    pick(y + 8, 'soundClean', w.clean, S.sound === 'clean', () => setSound('clean'));
    text(w.output, r.x + 8, y + 28, T.dim);
    x = r.x + 8;
    pick(y + 36, 'outDigital', w.dig, !S.analog, () => setOutput(false));
    pick(y + 36, 'outAnalog', w.ana, S.analog, () => setOutput(true));
    y += 56;
  }
  const wDone = textWidth(w.done) + 10;
  text(w.version, r.x + 8, y, T.dim);
  text(version, r.x + 8 + textWidth(w.version) + 6, y, T.ink);
  button(r.x + r.w - 8 - wDone, r.y + r.h - 19, w.done, { id: 'setDone', primary: true, click: close });
}
