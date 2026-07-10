// Setlist / cue sequencer. An ordered list of steps, each recalling one of the 8 look-preset
// snapshot slots, that auto-advances after a hold of N musical bars or N seconds (hold 0 = manual)
// or is stepped one-key at a time. A whole set can be pre-programmed and stepped through instead of
// recalling slots by hand mid-performance.
//
// The setlist ({ unit, steps:[{preset, hold}] }) is persisted to localStorage. Preset recall is
// injected via setRecall (the same one-directional-import pattern automation/state use) so this
// module never imports controls.js. main.js drives advancement: onBar() on each beat-grid bar
// boundary (bars unit) and tick(dt) each frame (seconds unit), both gated to active playback there.
import { emit } from './state.js';

const LS = 'resomance_setlist';

function load() {
  try {
    const o = JSON.parse(localStorage.getItem(LS) ?? 'null');
    if (o && Array.isArray(o.steps)) {
      return {
        unit: o.unit === 'sec' ? 'sec' : 'bars',
        steps: o.steps
          .filter((s) => s && Number.isFinite(s.preset))
          .map((s) => ({ preset: Math.max(0, Math.min(7, s.preset | 0)), hold: Math.max(0, +s.hold || 0) })),
      };
    }
  } catch (_) {}
  return { unit: 'bars', steps: [] };
}

const setlist = load();   // { unit: 'bars'|'sec', steps: [{ preset: 0..7, hold: number }] }
let running = false;
let cur = -1;             // active step index (-1 when stopped)
let barsLeft = 0, secLeft = 0;   // countdown to the next auto-advance for the current step
let recall = (/** @type {number} */ _i) => {};   // injected: recall preset slot i (silently)

/** controls.js registers the (silent) preset-recall fn here. */
export function setRecall(fn) { recall = fn; }

export function getSteps() { return setlist.steps; }
export function getUnit() { return setlist.unit; }
export function getCur() { return cur; }
export function isRunning() { return running; }

function persist() { try { localStorage.setItem(LS, JSON.stringify(setlist)); } catch (_) {} }

// ---- setlist editing ----
export function setUnit(u) { setlist.unit = u === 'sec' ? 'sec' : 'bars'; persist(); emit('transport', { type: 'seqEdit' }); }
export function addStep() { setlist.steps.push({ preset: setlist.steps.length % 8, hold: setlist.unit === 'sec' ? 8 : 4 }); persist(); emit('transport', { type: 'seqEdit' }); }
export function removeStep(i) { if (i >= 0 && i < setlist.steps.length) { setlist.steps.splice(i, 1); if (cur >= setlist.steps.length) cur = setlist.steps.length - 1; persist(); emit('transport', { type: 'seqEdit' }); } }
export function setStepPreset(i, p) { if (setlist.steps[i]) { setlist.steps[i].preset = Math.max(0, Math.min(7, p | 0)); persist(); } }
export function setStepHold(i, h) { if (setlist.steps[i]) { setlist.steps[i].hold = Math.max(0, h || 0); persist(); } }

// ---- running the set ----
function applyStep(i) {
  if (i < 0 || i >= setlist.steps.length) return;
  cur = i;
  const st = setlist.steps[i];
  barsLeft = st.hold; secLeft = st.hold;   // reset the countdown for this step
  recall(st.preset);
  emit('transport', { type: 'seqState' });
  emit('transport', { type: 'toast', msg: 'setlist ▸ ' + (i + 1) + '/' + setlist.steps.length + ' · preset ' + (st.preset + 1) });
}

export function start() {
  if (!setlist.steps.length) { emit('transport', { type: 'toast', msg: 'setlist is empty' }); return; }
  running = true; applyStep(0);
}
export function stop() { running = false; cur = -1; emit('transport', { type: 'seqState' }); emit('transport', { type: 'toast', msg: 'setlist stopped' }); }
export function toggle() { if (running) stop(); else start(); }

// one-key step (also starts the set if stopped); wraps at the ends so a set loops
export function nextStep() { if (!setlist.steps.length) return; running = true; applyStep(((cur < 0 ? -1 : cur) + 1) % setlist.steps.length); }
export function prevStep() { if (!setlist.steps.length) return; running = true; applyStep(((cur < 0 ? 0 : cur) - 1 + setlist.steps.length) % setlist.steps.length); }

// bar boundary (bars unit): count down the current step's hold, advance at 0
export function onBar() {
  if (!running || setlist.unit !== 'bars' || cur < 0) return;
  const st = setlist.steps[cur]; if (!st || st.hold <= 0) return;   // hold 0 = manual only
  if (--barsLeft <= 0) applyStep((cur + 1) % setlist.steps.length);
}
// per-frame elapsed seconds (seconds unit): count down the current step's hold, advance at 0
export function tick(dt) {
  if (!running || setlist.unit !== 'sec' || cur < 0) return;
  const st = setlist.steps[cur]; if (!st || st.hold <= 0) return;
  secLeft -= dt;
  if (secLeft <= 0) applyStep((cur + 1) % setlist.steps.length);
}
