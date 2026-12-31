import { createStudioAudio } from './audio.js';
import { difficulty, exercise } from './practice.js';
import { createStudio } from './scene.js';
import { N, clamp, clays, paints, glazes, freshPiece, snapshot, mold, cutMarks } from './clay.js';
import { icon } from './icons.js';
import { setupGallery } from './gallery.js';
import { initialize, redistribute } from './physics.js';
import { throwing, setPiece } from './throwing.js';
import { lessons, lump, taskIndex, isMound, nextStep } from './lesson.js';

const $ = (s) => document.querySelector(s);
const btns = document.querySelectorAll('[data-icon]');
btns.forEach((b) => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)));
$('#gallery').setAttribute('aria-label', 'Gallery');
document.querySelectorAll('.round[aria-label]:not(.x)').forEach((b) => (b.dataset.tip = b.ariaLabel));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hints = {
  center: lessons.center.hint,
  open: lessons.open.hint,
  pull: 'Lift slowly from the base. Pulling too far thins the walls.',
  shape: 'Drag in or out as the clay turns. Keep the pressure steady.',
  pinch: 'Press or drag on the clay to pinch a narrow groove.',
  smooth: 'Rub over the clay to soften ridges and curves.',
  trim: 'Drag down to cut clay from the rim.',
  carve: 'Trace a line on the clay to carve a groove.',
  paint: 'Choose a pigment and paint directly on the clay.',
  glaze: 'Choose a glaze to give the vessel a glossy finish.',
};
const tools = Object.keys(hints);
const title = (s) => s[0].toUpperCase() + s.slice(1);
let tool = 'shape',
  pen = 0,
  erase = false,
  brush = 4,
  spin = !reduced,
  rotating = spin,
  toastTimer;
let draft,
  keyboardHeight = 0.55;
// Open the filmed example on its own wheel. Viewing or working on a copy
// must never overwrite a pot already in progress on the main wheel.
const example = new URLSearchParams(location.search).get('piece') === 'jj';
const draftSlot = example ? 'forma.example' : 'forma.draft';
try {
  if (!example || location.hash === '#draft') draft = JSON.parse(localStorage.getItem(draftSlot));
  if (example) {
    if (!draft) {
      const response = await fetch(new URL('./assets/nocturne.json', import.meta.url));
      if (response.ok) draft = await response.json();
    }
    if (draft) {
      tool = 'glaze';
      spin = rotating = false;
    }
  }
} catch {}
const piece = draft?.piece ?? freshPiece();
if (!piece.volumes && !isMound(piece)) initialize(piece);
let autoCut = true;
let rpm = 32,
  lessonDialog;
function section(show) {
  $('#section').setAttribute('aria-pressed', String(show));
  studio.cutaway(show);
}
$('#section').onclick = () => {
  autoCut = false;
  section($('#section').getAttribute('aria-pressed') !== 'true');
};
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}
const history = [],
  future = [];
function sync() {
  $('#undo').disabled = !history.length;
  $('#redo').disabled = !future.length;
  try {
    localStorage.setItem(draftSlot, JSON.stringify({ piece, angle: studio.direction() }));
    if (example && location.hash !== '#draft') window.history.replaceState(null, '', '#draft');
  } catch {
    toast('Draft storage is full. Finish the piece to save it.');
  }
}
function remember(previous) {
  history.push(previous);
  if (history.length > 60) history.shift();
  future.length = 0;
  sync();
}
function restore(a, b) {
  if (!a.length) return;
  b.push(snapshot(piece));
  setPiece(piece, a.pop());
  studio.update();
  physics.reset();
  sync();
  followLesson();
}
$('#undo').onclick = () => restore(history, future);
$('#redo').onclick = () => restore(future, history);
function replace(next, angle = 0, fallback = 'shape') {
  autoCut = true;
  $('#toast').hidden = true;
  section(false);
  const prev = snapshot(piece);
  setPiece(piece, next);
  if (!piece.volumes && !isMound(piece)) initialize(piece);
  studio.rotate(angle - studio.direction());
  studio.update();
  remember(prev);
  physics.reset();
  followLesson(fallback);
}

for (let i = 0; i < tools.length; i++) {
  const name = tools[i],
    button = document.createElement('button');
  button.className = 'tool';
  button.dataset.name = name;
  button.setAttribute('aria-label', title(name));
  button.setAttribute('aria-description', difficulty[name] + ' difficulty');
  button.innerHTML = icon(name) + '<span>' + title(name) + '</span><small>' + difficulty[name] + '</small>';
  button.setAttribute('aria-keyshortcuts', String((i + 1) % 10));
  button.onclick = () => choose(name);
  $('#techniques').append(button);
}
function play(value) {
  rotating = value;
  studio.play(value);
  const button = $('#spin');
  button.innerHTML = icon(value ? 'pause' : 'play');
  button.dataset.tip = value ? 'Pause wheel' : 'Spin wheel';
  button.ariaLabel = value ? 'Pause wheel' : 'Spin wheel';
  button.setAttribute('aria-pressed', String(value));
}
$('#spin').onclick = () => {
  if (!drawing()) spin = !rotating;
  play(!rotating);
};
const drawing = () => tool === 'paint' || tool === 'carve';
function setSpeed(value) {
  rpm = value;
  studio.speed(rpm);
  $('#speed').value = rpm;
  $('#speed-toggle span').textContent = rpm + ' rpm';
}
function showSpeed(show) {
  $('#speeds').hidden = !show;
  $('#speed-toggle').setAttribute('aria-expanded', String(show));
}
$('#speed').oninput = (e) => setSpeed(+e.target.value);
$('#speed-toggle').onclick = () => showSpeed($('#speeds').hidden);
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#wheel-controls')) showSpeed(false);
});
function followLesson(fallback = tool) {
  if (autoCut) section(piece.task === 'open' || piece.task === 'widen');
  const lesson = lessons[piece.task];
  if (lesson) {
    setSpeed(piece.task === 'center' ? 60 : isMound(piece) ? 44 : 30);
    spin = true;
    play(true);
    select(lesson.tool);
  } else select(['open', 'center'].includes(fallback) ? 'shape' : fallback);
}
function choose(name) {
  if (studio.busy() || physics.block()) return;
  const current = lessons[piece.task];
  if (current?.tool === name && piece.task !== 'widen') return;
  if (name === 'center' || name === 'open') {
    replace(exercise(piece.clay, name));
    return;
  }
  if (isMound(piece)) {
    // Direct practice from any point. Keep the previous form available via Undo.
    const prior = history.findLast((p) => !isMound(p));
    const ready =
      name === 'pull'
        ? exercise(piece.clay, 'lift')
        : prior
          ? { ...snapshot(prior), task: null, clay: piece.clay }
          : exercise(piece.clay);
    replace(ready, 0, name);
    return;
  }
  if (piece.task) {
    piece.task = null;
    physics.reset();
    sync();
  }
  select(name);
}
function select(name) {
  const wasDrawing = drawing();
  if (tool !== name) $('#toast').hidden = true;
  if (name !== tool) erase = false;
  tool = name;
  if (drawing()) play(false);
  else if (wasDrawing) play(spin);
  $('.instructions').dataset.mode = name;
  $('#technique').textContent = piece.task === 'widen' ? 'Widen' : title(tool);
  const task = lessons[piece.task];
  $('#step').textContent = task ? 'Lesson ' + taskIndex(piece) + ' of 5' : 'Technique';
  $('#difficulty').textContent = difficulty[piece.task === 'widen' ? 'widen' : tool];
  $('#hint').textContent = task?.hint || hints[tool];
  $('#finish').disabled = isMound(piece);
  $('#balance').hidden = drawing() || tool === 'glaze';
  $('.detail-line').hidden = $('#balance').hidden;
  $('#reading').hidden = isMound(piece) && piece.task !== 'widen';
  if ($('#balance').hidden) section(false);
  $('#size-wrap').hidden = !drawing();
  $('label[for=size]').textContent = tool === 'paint' ? 'Brush size' : 'Tip size';
  for (const b of $('.tool').parentNode.children)
    b.setAttribute('aria-pressed', String(b.dataset.name === tool));
  palette();
  studio.frame();
}
$('#size').oninput = (e) => (brush = +e.target.value);
function palette() {
  const isGlaze = tool === 'glaze',
    isPaint = tool === 'paint',
    isCarve = tool === 'carve';
  const list = isGlaze ? glazes : isPaint ? paints : clays;
  const active = isGlaze
    ? piece.glaze
    : isPaint
      ? erase
        ? null
        : pen
      : isCarve && erase
        ? null
        : piece.clay;
  const kind = isGlaze ? 'glaze' : isPaint ? 'paint' : 'clay';
  $('#palette-name').textContent = title(kind);
  const host = $('#palette');
  host.replaceChildren();
  const name = active === null ? (isGlaze ? 'Matte' : 'Eraser') : list[active][0];
  $('#sample-name').textContent = name;
  function add(index, label, color, symbol) {
    const button = document.createElement('button');
    button.className = 'swatch ' + (symbol ? 'eraser' : kind);
    button.dataset.tip = label;
    button.ariaLabel = label;
    button.setAttribute('aria-pressed', String(active === index));
    if (symbol) button.innerHTML = icon(symbol);
    else {
      button.style.setProperty('--pigment', color);
      button.innerHTML = '<i></i>';
    }
    button.onclick = () => {
      const keyboard = button.matches(':focus-visible');
      if (isPaint) {
        erase = index === null;
        if (!erase) pen = index;
      } else if (isCarve && symbol) {
        erase = !erase;
      } else {
        const before = snapshot(piece);
        if (isGlaze) piece.glaze = index;
        else {
          piece.clay = index;
          erase = false;
          piece.glaze = null;
        }
        if (piece.clay !== before.clay || piece.glaze !== before.glaze) {
          remember(before);
          studio.update('color');
        }
      }
      palette();
      if (keyboard) host.children[index ?? host.children.length - 1].focus();
    };
    host.append(button);
  }
  list.forEach(([label, color], index) => add(index, label, color));
  if (drawing()) add(null, isCarve ? 'Erase carving' : 'Erase paint', null, 'erase');
  if (isGlaze) add(null, 'Remove glaze', null, 'clear');
}
function inkSize() {
  return (tool === 'paint' ? 0.012 : 0.006) * brush + 0.009;
}
function drawAt(stroke, contact) {
  const { x: u, y: v } = contact.uv;
  if (contact.faceIndex >= (N + 6) * 192 * 2) return;
  const r = piece.radii[Math.round(v * N)];
  const size = inkSize();
  const p = [u, v, size / (Math.PI * 2 * r), size / (piece.height - 0.066)];
  const prev = stroke.points.at(-1);
  if (prev && Math.hypot(u - prev[0], v - prev[1]) < 0.0005) return;
  stroke.points.push(p);
  studio.stroke(stroke, stroke.points.length - 1);
}
const physics = throwing(piece, {
  scene: () => studio,
  speed: () => (rotating ? rpm : 0),
  fail(reason) {
    section(false);
    $('#reason').textContent = reason;
    $('#failed-title').textContent = isMound(piece) ? 'The clay gave way' : 'The clay collapsed';
    $('#failure').showModal();
  },
});
function recover(restart) {
  $('#failure').close();
  physics.retry();
  if (restart) replace(lump(piece.clay));
  else {
    setSpeed(Math.min(rpm, 32));
    followLesson();
  }
}
$('#retry').onclick = () => recover(false);
$('#again').onclick = () => recover(true);
$('#failure').oncancel = (e) => {
  e.preventDefault();
  recover(false);
};
function completeStep(before) {
  const message = nextStep(piece, before);
  remember(before);
  studio.update();
  physics.reset();
  followLesson();
  if (message === 'Lesson complete') lessonDialog.complete();
  else if (message) toast(message);
}
const audio = createStudioAudio();
const studio = createStudio($('#scene'), piece, {
  tool: () => tool,
  continuous: drawing,
  load: () => physics.balance,
  impact: () => audio.collapse(piece.height),
  sound: (dt, speed, active, pressure) => audio.update(dt, speed, tool, active, pressure),
  tick: (dt, a, speed) => physics.tick(dt, a, speed),
  cursorSize: (scale) => (drawing() ? Math.max(7, inkSize() * 2 * scale) : tool === 'smooth' ? 52 : 36),
  start(a, c) {
    a.before = snapshot(piece);
    a.t = c.uv.y;
    a.name = tool;
    if (!rotating && !drawing() && tool !== 'glaze' && tool !== 'smooth') {
      a.stopped = true;
      toast('Start the wheel to work the clay evenly.');
      return;
    }
    physics.start(a, c);
    if (drawing()) {
      a.mark = { tool, color: erase ? 'erase' : paints[pen][1], points: [] };
      piece.marks.push(a.mark);
    }
    if (tool === 'glaze') {
      piece.glaze = piece.glaze ?? 0;
      studio.update('color');
      palette();
    }
  },
  move(a, c, dx, dy, pressure) {
    if (a.stopped || a.name !== tool) return;
    if (a.mark) {
      if (c) drawAt(a.mark, c);
      return;
    }
    if (tool === 'glaze') return;
    physics.move(a, dx, dy, pressure);
    if (isMound(piece)) return;
    const smooth = tool === 'smooth';
    const target = smooth && c ? c.uv.y : a.t;
    const start = smooth ? snapshot(piece) : a.before;
    const lift = tool === 'pull' ? dy * (1 - 0.65 * a.t) : dy;
    mold(piece, start, tool, target, dx * a.side, lift, 1);
    physics.after(a, start);
    if (tool === 'trim') studio.trim(piece.height / a.before.height);
    studio.update('shape');
  },
  end(a) {
    if (a.stopped) return;
    if (!physics.end(a)) return;
    if (piece.task) {
      completeStep(a.before);
      return;
    }
    if (a.name === 'trim') {
      cutMarks(piece, piece.height / a.before.height);
      studio.update();
    }
    if (a.mark && !a.mark.points.length) piece.marks.pop();
    if (
      a.mark?.points.length ||
      piece.glaze !== a.before.glaze ||
      piece.height !== a.before.height ||
      piece.radii.some((r, i) => r !== a.before.radii[i] || piece.softness[i] !== a.before.softness[i])
    )
      remember(a.before);
    else if (a.name === 'shape') toast('Drag sideways on the clay to change its width.');
  },
});
if (draft?.angle) studio.rotate(draft.angle);
physics.reset();
followLesson();
play(spin);
lessonDialog = setupGallery({
  getPiece: () => snapshot(piece),
  replace,
  studio,
  toast,
  start: (stage) => replace(exercise(piece.clay, stage)),
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') showSpeed(false);
  if ($('#modal').open || physics.block() || studio.busy() || e.target.matches('input,textarea')) return;
  const code = e.key.toLowerCase();
  if (e.metaKey || e.ctrlKey) {
    if (code === 'z' || code === 'y') {
      e.preventDefault();
      $(e.shiftKey || code === 'y' ? '#redo' : '#undo').click();
    }
    return;
  }
  if (code === ' ' && !e.target.matches('button')) {
    e.preventDefault();
    $('#spin').click();
  }
  if (/^[0-9]$/.test(code)) choose(tools[(Number(code) + 9) % 10]);
  if (e.target !== $('#scene')) return;
  if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(code)) return;
  e.preventDefault();
  const horizontal = code === 'arrowleft' || code === 'arrowright',
    amount = code === 'arrowup' || code === 'arrowright' ? 1 : -1;
  if (e.shiftKey) {
    studio.rotate(amount * 0.15);
    return;
  }
  if (isMound(piece)) {
    const before = snapshot(piece);
    const a = { before, name: tool, t: 0.5, hitX: 0, physical: true, turns: 0.52 };
    physics.move(a, piece.task === 'widen' ? 0.14 : 0, piece.task === 'open' ? -0.115 : 0, 0);
    if (physics.end(a)) completeStep(before);
    return;
  }
  if (!horizontal && tool !== 'pull' && tool !== 'trim') {
    keyboardHeight = clamp(keyboardHeight + 0.08 * amount, 0, 1);
    studio.focus(keyboardHeight);
    toast('Working at ' + Math.round(keyboardHeight * 100) + '% of the height');
    return;
  }
  const before = snapshot(piece);
  if (drawing()) {
    const s = { tool, color: erase ? 'erase' : paints[pen][1], points: [] };
    const r = piece.radii[Math.round(keyboardHeight * N)];
    for (let i = 0; i < 3; i++)
      s.points.push([
        (0.5 - studio.direction() / (2 * Math.PI) + i * 0.008 * amount + 2) % 1,
        keyboardHeight,
        inkSize() / (2 * Math.PI * r),
        inkSize() / piece.height,
      ]);
    piece.marks.push(s);
    studio.rotate(-amount * 0.095);
  } else if (tool === 'glaze') {
    piece.glaze = ((piece.glaze ?? -1) + amount + glazes.length) % glazes.length;
    palette();
  } else {
    mold(piece, before, tool, keyboardHeight, amount * 0.08, amount * 0.1, 1);
    redistribute(piece, before, tool);
    if (tool === 'trim') cutMarks(piece, piece.height / before.height);
  }
  physics.measure();
  if (!physics.end({ physical: true, before })) return;
  if (piece.task) completeStep(before);
  else {
    remember(before);
    studio.update();
  }
});

$('#sound').onclick = async function () {
  this.disabled = true;
  try {
    const on = await audio.toggle();
    this.setAttribute('aria-pressed', String(on));
    this.ariaLabel = this.dataset.tip = on ? 'Mute sound' : 'Enable sound';
    this.innerHTML = icon(on ? 'sound' : 'silent');
  } catch {
    toast('Studio sound is unavailable in this browser.');
  } finally {
    this.disabled = false;
  }
};

if (!reduced)
  for (let i = 0; i < 66; i++) {
    const dot = document.createElement('i');
    const x = 5 + Math.random() * 48;
    dot.style.cssText =
      'left:' +
      x +
      '%;top:' +
      (x * 0.65 + Math.random() * 28) +
      '%;animation-duration:' +
      (9 + Math.random() * 14) +
      's;animation-delay:-' +
      Math.random() * 20 +
      's';
    $('#dust').append(dot);
  }
