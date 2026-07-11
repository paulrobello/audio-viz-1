// Configuration panels + all remaining input, lifted from the former monolith (Task 9).
// Owns: scene segmented selector, palette + custom-palette editor, look panel, reactivity
// router, user-shader panel, quality seg, fps/beat-shift/auto-gain toggles, volume slider,
// ring/autohide/automix checkboxes, the 8 named look presets (snapshot slots), file/url/demo
// loaders + drag-drop folder traversal, and the single keydown handler. Also owns the
// auto-mix crossfade reset on setMode/preset-recall. Every persisted key keeps its original
// on-disk format (bare '1'/'0' tokens, String(number), JSON.stringify objects) — do not
// reformat. syncAllUI() pushes the full state object back into the DOM (and re-writes the
// same localStorage keys) so preset recall + boot both paint every widget from state; it is
// wired into state.js's applySnapshot via setSyncAllUI so a recalled preset refreshes UI.
import { SCENE_COUNT, state, savePref, emit, on, snapshotLook, applySnapshot, setSyncAllUI } from './state.js';
import { audio } from './audio.js';
import * as pb from './playback.js';
import * as automation from './automation.js';
import * as sequencer from './sequencer.js';
import { toggleHelp, toggleFullscreen, toggleHideKey, isHelpOpen, isSeekFocused, poke } from './ui.js';
import { compileUserShader, requestScreenshot, setLut, clearLut } from './render.js';
import { setQuality } from './gl.js';
import { toggleRecording } from './capture.js';
import { openProjection, broadcastLut } from './projection.js';
import { loadLutFile } from './lut.js';

// auto-mix interval clock — shares state.bootT0 (set in state.js, which loads first) so the
// interval timer is provably on the same epoch as main.js's frame clock, not just empirically.
function clockSec() { return (performance.now() - state.bootT0) / 1000; }

// ---------- element refs (DOM is parsed before this module loads — same as ui.js) ----------
const modeSeg = document.getElementById('modeSeg');
const styleSel = /** @type {HTMLSelectElement} */ (document.getElementById('style'));
const lookToggle = document.getElementById('lookToggle'), lookPanel = document.getElementById('lookPanel');
const shaderToggle = document.getElementById('shaderToggle'), shaderPanel = document.getElementById('shaderPanel');
const shaderCode = /** @type {HTMLTextAreaElement} */ (document.getElementById('shaderCode')), shaderCompile = document.getElementById('shaderCompile'), shaderMsg = document.getElementById('shaderMsg');
const qualSeg = document.getElementById('qualSeg');
const ringChk = /** @type {HTMLInputElement} */ (document.getElementById('ring'));
const autohideChk = /** @type {HTMLInputElement} */ (document.getElementById('autohide'));
const autoMixChk = /** @type {HTMLInputElement} */ (document.getElementById('autoMix'));
const beatShiftChk = /** @type {HTMLInputElement} */ (document.getElementById('beatShift')), bpmVal = document.getElementById('bpmVal');
const agcChk = /** @type {HTMLInputElement} */ (document.getElementById('agc'));
const dropsChk = /** @type {HTMLInputElement} */ (document.getElementById('drops'));
const stereoChk = /** @type {HTMLInputElement} */ (document.getElementById('stereo'));
const artPalChk = /** @type {HTMLInputElement} */ (document.getElementById('artPal'));
const xfadeChk = /** @type {HTMLInputElement} */ (document.getElementById('xfade'));
const fpsChk = /** @type {HTMLInputElement} */ (document.getElementById('fpsChk')), fpsVal = document.getElementById('fpsVal');
const volSlider = /** @type {HTMLInputElement} */ (document.getElementById('vol')), volLbl = document.getElementById('volLbl');
const psSave = /** @type {HTMLInputElement} */ (document.getElementById('psSave'));
const drop = document.getElementById('drop');

// ---------- custom cosine-palette editor (a/b/c/d vectors), persisted ----------
function v2h(v) { return '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0')).join(''); }
function h2v(h) { return (h.replace('#', '').match(/.{2}/g) || []).map((x) => parseInt(x, 16) / 255); }
function syncColorInputs() { const map = { cpA: 'a', cpB: 'b', cpC: 'c', cpD: 'd' }; for (const id in map) { const el = /** @type {HTMLInputElement} */ (document.getElementById(id)); if (el) el.value = v2h(state.customPal[map[id]]); } }
function syncPalEditor() { const w = document.getElementById('palEdit'); if (!w) return; w.style.display = state.curStyle === 4 ? 'flex' : 'none'; if (state.curStyle === 4) syncColorInputs(); }

// derive a cosine-palette (a/b/c/d vectors) from cover-art pixels: baseline brightness from the
// average color + phase offsets tinted to the most-saturated hue, so the viz inherits the art's mood.
function derivePalette(data) {
  let rs=0,gs=0,bs=0,n=0, bestSat=-1, bestHue=0;
  for(let i=0;i<data.length;i+=4){
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
    rs+=r; gs+=g; bs+=b; n++;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2;
    if(d>0){ const s=d/((1-Math.abs(2*l-1))||1); let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4; if(h<0)h+=6; h/=6; if(s>bestSat){bestSat=s;bestHue=h;} }
  }
  const a=[(rs/n)||0.5,(gs/n)||0.5,(bs/n)||0.5].map((v)=>Math.max(0,Math.min(1, v*0.5+0.15)));
  const dVec=[bestHue, bestHue+0.15, bestHue+0.3].map((v)=>v-Math.floor(v));
  return { a, b:[0.5,0.5,0.5], c:[1,1,1], d:dVec };
}
// load the artwork, sample it, and apply the derived Custom palette to the current scene
function applyArtPalette(mime, bytes) {
  try {
    const blob=new Blob([bytes], { type: mime || 'image/jpeg' });
    const url=URL.createObjectURL(blob);
    const img=new Image();
    img.onload=()=>{
      try {
        const cv=document.createElement('canvas'); cv.width=24; cv.height=24; const cx=cv.getContext('2d');
        if(cx){ cx.drawImage(img,0,0,24,24); state.customPal=derivePalette(cx.getImageData(0,0,24,24).data); localStorage.setItem('resomance_custompal', JSON.stringify(state.customPal)); setStyle(4); syncColorInputs(); }
      } catch(_) {} finally { URL.revokeObjectURL(url); }
      emit('transport', { type:'toast', msg:'palette from album art' });
    };
    img.onerror=()=>URL.revokeObjectURL(url);
    img.src=url;
  } catch(_) {}
}
// tie the current look (scene + palette + look + router) to the current track/URL, or clear it
function bindCurrentTrackLook() {
  const key = pb.currentTrackKey();
  if (!key) { emit('transport', { type:'toast', msg:'load a track first' }); return; }
  state.trackBindings[key] = snapshotLook();
  localStorage.setItem('resomance_track_bindings', JSON.stringify(state.trackBindings));
  emit('transport', { type:'toast', msg:'look bound to track' });
}
function unbindCurrentTrackLook() {
  const key = pb.currentTrackKey();
  if (!key || !state.trackBindings[key]) { emit('transport', { type:'toast', msg:'no binding for this track' }); return; }
  delete state.trackBindings[key];
  localStorage.setItem('resomance_track_bindings', JSON.stringify(state.trackBindings));
  emit('transport', { type:'toast', msg:'look unbound' });
}

// ---------- scene segmented selector ----------
export function applyModeUI() { [...modeSeg.children].forEach((x) => x.classList.toggle('on', parseInt(/** @type {HTMLElement} */ (x).dataset.mode, 10) === state.curMode)); }
// recall a scene's remembered palette into the active uniform + UI
export function applyScenePalette(m) { const s = state.scenePalette[m] || 0; state.curStyle = s; styleSel.value = String(s); syncPalEditor(); state.look = state.sceneLook[m] || state.look; syncLookSliders(); }
export function setMode(m) {
  state.curMode = m; state.modeA = state.modeB = m; state.blend = 0; state.mixTrans = null; state.mixArmedAt = null;
  applyModeUI(); applyScenePalette(m); localStorage.setItem('resomance_scene', String(m));
  if (state.autoMixOn) state.autoMixNext = clockSec() + state.autoMixInterval;
}
function setStyle(s) { state.curStyle = s; state.scenePalette[state.curMode] = s; styleSel.value = String(s); localStorage.setItem('resomance_scene_palette', JSON.stringify(state.scenePalette)); syncPalEditor(); }
// cycle the current scene's palette forward/backward (keyboard-friendly wrapper over setStyle)
function cycleStyle(dir) { setStyle((state.curStyle + dir + 5) % 5); }
// push the live per-scene look (state.look) back into the six look sliders
function syncLookSliders() {
  for (const k of ['feedback', 'swirl', 'glow', 'vig', 'ca', 'grain', 'smear', 'kaleido', 'lutAmt']) { const el = /** @type {HTMLInputElement} */ (document.getElementById('lk' + k.charAt(0).toUpperCase() + k.slice(1))); if (el) el.value = state.look[k]; }
}
function setRing(on) { state.ringOn = on; ringChk.checked = on; localStorage.setItem('resomance_ring', on ? '1' : '0'); }

// map each reactivity-router source to its <select> id (used by cycleRouter + automation replay)
const RT_ID = { kick: 'rtKick', snare: 'rtSnare', hat: 'rtHat', bass: 'rtBass' };
// apply one automation-recorded param (look.<slider> or router.<src>) to state + its widget.
// Registered with automation.setApplyParam so replay drives both the live state and the DOM control.
function applyParam(/** @type {string} */ p, /** @type {number | string} */ v) {
  if (p.startsWith('look.')) {
    const k = p.slice(5);
    if (!(k in state.look)) return;
    state.look[k] = Number(v);
    const el = /** @type {HTMLInputElement | null} */ (document.getElementById('lk' + k.charAt(0).toUpperCase() + k.slice(1)));
    if (el) el.value = String(v);
    localStorage.setItem('resomance_look', JSON.stringify(state.look));
    localStorage.setItem('resomance_scene_look', JSON.stringify(state.sceneLook));
  } else if (p.startsWith('router.')) {
    const src = p.slice(7);
    if (!(src in state.router)) return;
    state.router[src] = String(v);
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById(RT_ID[src]));
    if (sel) sel.value = String(v);
    localStorage.setItem('resomance_router', JSON.stringify(state.router));
  }
}

// ---------- presets (snapshot slots), recalled with Shift+1..8 ----------
while (state.presets.length < 8) state.presets.push(null);
function savePreset(i) { state.presets[i] = snapshotLook(); savePref('resomance_presets', state.presets); updatePresetUI(); emit('transport', { type: 'toast', msg: 'saved preset ' + (i + 1) }); }
function recallPreset(i, silent) { if (!state.presets[i]) { emit('transport', { type: 'toast', msg: 'preset ' + (i + 1) + ' empty' }); return; } applySnapshot(state.presets[i]); if (!silent) emit('transport', { type: 'toast', msg: 'recalled preset ' + (i + 1) }); }
function updatePresetUI() { document.querySelectorAll('.ps').forEach((b) => { const btn = /** @type {HTMLElement} */ (b); b.classList.toggle('filled', !!state.presets[+btn.dataset.s - 1]); }); }

// ---------- re-render EVERY widget from state (used by applySnapshot + boot) ----------
// Replaces the former applyLook's DOM dispatchEvent('change') approach with a direct,
// state-driven refresh. Re-writes each localStorage key in its original on-disk format so a
// recalled preset persists exactly as the old applyLook did (harmless no-op at boot).
export function syncAllUI() {
  // auto-mix crossfade machine: hard-cut to the (possibly restored) current scene, mirroring
  // the old applyLook -> setMode side effect.
  state.modeA = state.modeB = state.curMode; state.blend = 0; state.mixTrans = null; state.mixArmedAt = null;
  if (state.autoMixOn) state.autoMixNext = clockSec() + state.autoMixInterval;
  // scene seg
  applyModeUI();
  localStorage.setItem('resomance_scene', String(state.curMode));
  // palette select + custom editor + color inputs
  state.curStyle = state.scenePalette[state.curMode] || 0;
  styleSel.value = String(state.curStyle);
  syncPalEditor(); syncColorInputs();
  localStorage.setItem('resomance_scene_palette', JSON.stringify(state.scenePalette));
  // look sliders (feedback/swirl/glow/vig/ca/grain) — per-scene: repoint the live look, repaint, persist the array
  state.look = state.sceneLook[state.curMode];
  syncLookSliders();
  localStorage.setItem('resomance_look', JSON.stringify(state.look));
  localStorage.setItem('resomance_scene_look', JSON.stringify(state.sceneLook));
  // reactivity router selects
  for (const [id, src] of [['rtKick', 'kick'], ['rtSnare', 'snare'], ['rtHat', 'hat'], ['rtBass', 'bass']]) { const s = /** @type {HTMLSelectElement} */ (document.getElementById(id)); if (s) s.value = state.router[src]; }
  localStorage.setItem('resomance_router', JSON.stringify(state.router));
  // custom palette vectors
  localStorage.setItem('resomance_custompal', JSON.stringify(state.customPal));
  // checkboxes (byte-identical '1'/'0' tokens); beat-shift/fps also blank their readout when off
  ringChk.checked = state.ringOn; localStorage.setItem('resomance_ring', state.ringOn ? '1' : '0');
  autohideChk.checked = state.autoHide; localStorage.setItem('resomance_autohide', state.autoHide ? '1' : '0');
  autoMixChk.checked = state.autoMixOn; localStorage.setItem('resomance_automix', state.autoMixOn ? '1' : '0');
  beatShiftChk.checked = state.beatShiftOn; localStorage.setItem('resomance_beatshift', state.beatShiftOn ? '1' : '0'); if (!state.beatShiftOn) bpmVal.textContent = '--';
  agcChk.checked = state.autoGainOn; localStorage.setItem('resomance_autogain', state.autoGainOn ? '1' : '0');
  dropsChk.checked = state.dropDetectOn; localStorage.setItem('resomance_drops', state.dropDetectOn ? '1' : '0');
  stereoChk.checked = state.stereoOn; localStorage.setItem('resomance_stereo', state.stereoOn ? '1' : '0');
  artPalChk.checked = state.artPaletteOn; localStorage.setItem('resomance_artpal', state.artPaletteOn ? '1' : '0');
  xfadeChk.checked = state.crossfadeOn; localStorage.setItem('resomance_xfade', state.crossfadeOn ? '1' : '0');
  fpsChk.checked = state.showFps; localStorage.setItem('resomance_fps', state.showFps ? '1' : '0'); if (!state.showFps) fpsVal.textContent = '';
  // quality seg highlight
  [...qualSeg.children].forEach((b) => b.classList.toggle('on', parseInt(/** @type {HTMLElement} */ (b).dataset.q, 10) === state.qualIdx));
  // volume
  volSlider.value = String(state.volume); volLbl.textContent = Math.round(state.volume * 100) + '%';
  localStorage.setItem('resomance_vol', String(state.volume));
  // preset slot fill indicators
  updatePresetUI();
}

// ---------- setlist / cue sequencer UI (rebuilt on structural edits; highlight refreshed on step) ----------
// Build the step-row editor from the sequencer's steps: each row picks a preset slot + a hold count
// (bars or seconds) and can be removed. Kept out of syncAllUI (the setlist is not part of a look snapshot).
function renderSetlist() {
  const cont = document.getElementById('setSteps'); if (!cont) return;
  const steps = sequencer.getSteps(); const cur = sequencer.getCur();
  cont.innerHTML = '';
  steps.forEach((st, i) => {
    const row = document.createElement('div'); row.className = 'setStep row' + (i === cur ? ' cur' : ''); row.dataset.i = String(i); row.style.gap = '6px';
    const num = document.createElement('span'); num.className = 'label'; num.textContent = String(i + 1); row.appendChild(num);
    const pl = document.createElement('label'); pl.className = 'chk'; pl.appendChild(document.createTextNode('preset '));
    const psel = document.createElement('select');
    for (let p = 0; p < 8; p++) { const o = document.createElement('option'); o.value = String(p); o.textContent = String(p + 1); psel.appendChild(o); }
    psel.value = String(st.preset); psel.addEventListener('change', () => sequencer.setStepPreset(i, parseInt(psel.value, 10)));
    pl.appendChild(psel); row.appendChild(pl);
    const hl = document.createElement('label'); hl.className = 'chk'; hl.appendChild(document.createTextNode('hold '));
    const hin = document.createElement('input'); hin.type = 'number'; hin.min = '0'; hin.max = '512'; hin.value = String(st.hold); hin.style.width = '52px';
    hin.addEventListener('change', () => sequencer.setStepHold(i, parseInt(hin.value, 10) || 0));
    hl.appendChild(hin); row.appendChild(hl);
    const unit = document.createElement('span'); unit.className = 'label'; unit.textContent = sequencer.getUnit(); row.appendChild(unit);
    const del = document.createElement('button'); del.className = 'setDel'; del.textContent = '×'; del.title = 'remove step'; del.addEventListener('click', () => sequencer.removeStep(i)); row.appendChild(del);
    cont.appendChild(row);
  });
}
// Refresh the transport chrome (start/stop label, unit seg, step readout) + the current-step highlight.
function refreshSetUI() {
  const sb = document.getElementById('setStart'); if (sb) { sb.textContent = sequencer.isRunning() ? '■ stop' : '▶ start'; sb.classList.toggle('on', sequencer.isRunning()); }
  const seg = document.getElementById('setUnitSeg'); if (seg) [...seg.children].forEach((b) => b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.u === sequencer.getUnit()));
  const info = document.getElementById('setInfo'); if (info) { const s = sequencer.getSteps(); const c = sequencer.getCur(); info.textContent = s.length ? (sequencer.isRunning() && c >= 0 ? 'step ' + (c + 1) + '/' + s.length : s.length + ' steps') : 'empty'; }
  const cont = document.getElementById('setSteps'); if (cont) [...cont.children].forEach((r, i) => r.classList.toggle('cur', i === sequencer.getCur()));
}

// ---------- wire every panel + input + hotkey (called once from boot) ----------
export function initControls() {
  if (modeSeg.querySelectorAll('button[data-mode]').length !== SCENE_COUNT) throw new Error('scene selector does not match SCENE_COUNT');
  // file / demo / URL sources
  const fileIn = /** @type {HTMLInputElement} */ (document.getElementById('file'));
  fileIn.addEventListener('change', () => { if (fileIn.files && fileIn.files.length) pb.loadFiles(fileIn.files); });
  document.getElementById('demo').addEventListener('click', pb.startDemo);
  document.getElementById('mic').addEventListener('click', pb.startMic);
  const urlIn = /** @type {HTMLInputElement} */ (document.getElementById('urlIn'));
  document.getElementById('urlLoad').addEventListener('click', () => { const u = urlIn.value.trim(); if (u) pb.playUrl(u); });
  urlIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('urlLoad').click(); } });

  // scene segmented buttons
  modeSeg.addEventListener('click', (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('button[data-mode]')); if (b) setMode(parseInt(b.dataset.mode, 10)); });

  // palette select
  styleSel.addEventListener('change', () => setStyle(parseFloat(styleSel.value)));
  // custom palette a/b/c/d color pickers
  [['cpA', 'a'], ['cpB', 'b'], ['cpC', 'c'], ['cpD', 'd']].forEach(([id, k]) => { const el = /** @type {HTMLInputElement} */ (document.getElementById(id)); el.addEventListener('input', () => { state.customPal[k] = h2v(el.value); localStorage.setItem('resomance_custompal', JSON.stringify(state.customPal)); }); });

  // ring toggle
  ringChk.addEventListener('change', () => setRing(ringChk.checked));
  // auto-hide HUD toggle
  autohideChk.addEventListener('change', () => { state.autoHide = autohideChk.checked; localStorage.setItem('resomance_autohide', state.autoHide ? '1' : '0'); if (!state.autoHide) poke(); });
  // auto-mix scene cycling (crossfade to next scene on a timer)
  autoMixChk.addEventListener('change', () => {
    state.autoMixOn = autoMixChk.checked; localStorage.setItem('resomance_automix', state.autoMixOn ? '1' : '0');
    if (state.autoMixOn) { state.mixTrans = null; state.mixArmedAt = null; state.autoMixNext = clockSec() + state.autoMixInterval; }
    else { state.modeA = state.modeB = state.curMode; state.blend = 0; state.mixTrans = null; state.mixArmedAt = null; }
  });

  // volume (master gain ramp)
  volSlider.addEventListener('input', () => {
    const v = parseFloat(volSlider.value);
    if (audio.master) audio.master.gain.setTargetAtTime(v, audio.ctx.currentTime, 0.02);
    volLbl.textContent = Math.round(v * 100) + '%';
    localStorage.setItem('resomance_vol', String(v));
  });

  // look panel: feedback / swirl / glow / vig / ca / grain sliders, persisted like volume
  lookToggle.addEventListener('click', () => (lookPanel.style.display = lookPanel.style.display === 'none' ? 'flex' : 'none'));
  const LK = [['lkFeedback', 'feedback'], ['lkSwirl', 'swirl'], ['lkGlow', 'glow'], ['lkVig', 'vig'], ['lkCa', 'ca'], ['lkGrain', 'grain'], ['lkSmear', 'smear'], ['lkKaleido', 'kaleido'], ['lkLutAmt', 'lutAmt']];
  LK.forEach(([id, key]) => { const el = /** @type {HTMLInputElement} */ (document.getElementById(id)); el.addEventListener('input', () => { state.look[key] = parseFloat(el.value); localStorage.setItem('resomance_look', JSON.stringify(state.look)); localStorage.setItem('resomance_scene_look', JSON.stringify(state.sceneLook)); automation.recordParam('look.' + key, state.look[key]); }); });

  // user shader: paste a vec3 scene body, compiled into the scene program at runtime (compile errors reported)
  shaderToggle.addEventListener('click', () => (shaderPanel.style.display = shaderPanel.style.display === 'none' ? 'flex' : 'none'));
  shaderCompile.addEventListener('click', () => {
    const r = compileUserShader(shaderCode.value);
    if (r.ok) { shaderMsg.textContent = 'compiled ✓'; shaderMsg.style.color = '#7fd0a0'; shaderCode.title = ''; }
    else { shaderMsg.textContent = 'compile error (see tooltip/console)'; shaderMsg.style.color = '#ff7a8a'; shaderCode.title = r.error; }
  });
  shaderCode.value = localStorage.getItem('resomance_usershader') || 'vec2 p = uv * (5.0 + u_bass);\np *= rot(u_time*0.06);\nfloat xWave = sin(p.x + sin(p.y*0.55 + u_time*0.5)*1.8);\nfloat yWave = sin(p.y + cos(p.x*0.55 - u_time*0.4)*1.8);\nfloat field = xWave*yWave;\nfloat weave = pow(1.0 - abs(field), 7.0);\nfloat nodes = pow(max(0.0, field), 6.0);\nreturn palette(field*0.22 + length(uv)*0.32 + u_time*0.035) * weave * (0.18 + u_mid*0.35)\n     + palette(nodes*0.35 + 0.58) * nodes * (0.08 + u_treble*0.35);';
  // initRender() (called at boot in main.js) recompiles the saved user shader, if any.

  // reactivity router: source -> target selects (kick/snare/hat/bass -> none/swirl/glow/feedback), persisted
  const RT_OPTS = ['none', 'swirl', 'glow', 'feedback'];
  [['rtKick', 'kick'], ['rtSnare', 'snare'], ['rtHat', 'hat'], ['rtBass', 'bass']].forEach(([id, src]) => {
    const sel = /** @type {HTMLSelectElement} */ (document.getElementById(id));
    RT_OPTS.forEach((o) => { const op = document.createElement('option'); op.value = o; op.textContent = o; sel.appendChild(op); });
    sel.addEventListener('change', () => { state.router[src] = sel.value; localStorage.setItem('resomance_router', JSON.stringify(state.router)); automation.recordParam('router.' + src, sel.value); });
  });
  // keyboard nudge for a router source's target (none→swirl→glow→feedback), mirrored into the select UI + toasted (RT_ID is module-scope)
  function cycleRouter(src, dir) {
    const cur = RT_OPTS.indexOf(state.router[src]);
    const next = RT_OPTS[((cur < 0 ? 0 : cur) + dir + RT_OPTS.length) % RT_OPTS.length];
    state.router[src] = next;
    localStorage.setItem('resomance_router', JSON.stringify(state.router));
    automation.recordParam('router.' + src, next);
    const sel = /** @type {HTMLSelectElement} */ (document.getElementById(RT_ID[src])); if (sel) sel.value = next;
    emit('transport', { type: 'toast', msg: src + ' → ' + next });
  }

  // quality preset (DPR cap + raymarch steps)
  qualSeg.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('button[data-q]'));
    if (b) { setQuality(parseInt(b.dataset.q, 10)); [...qualSeg.children].forEach((x) => x.classList.toggle('on', parseInt(/** @type {HTMLElement} */ (x).dataset.q, 10) === state.qualIdx)); }
  });
  // FPS meter
  fpsChk.addEventListener('change', () => { state.showFps = fpsChk.checked; localStorage.setItem('resomance_fps', state.showFps ? '1' : '0'); if (!state.showFps) fpsVal.textContent = '--'; });
  // beat-aware palette shift (BPM estimate drives palette rotation)
  beatShiftChk.addEventListener('change', () => { state.beatShiftOn = beatShiftChk.checked; localStorage.setItem('resomance_beatshift', state.beatShiftOn ? '1' : '0'); if (!state.beatShiftOn) bpmVal.textContent = '--'; });
  // auto-gain
  agcChk.addEventListener('change', () => { state.autoGainOn = agcChk.checked; localStorage.setItem('resomance_autogain', state.autoGainOn ? '1' : '0'); });
  // drop detection: auto-intensity lift + drop-triggered scene cuts (the latter needs auto-mix on too)
  dropsChk.addEventListener('change', () => { state.dropDetectOn = dropsChk.checked; localStorage.setItem('resomance_drops', state.dropDetectOn ? '1' : '0'); });
  // stereo width / L-R reactivity: field sway + horizontally-split feedback trail
  stereoChk.addEventListener('change', () => { state.stereoOn = stereoChk.checked; localStorage.setItem('resomance_stereo', state.stereoOn ? '1' : '0'); });
  // album-art palette: derive a Custom palette from loaded cover art
  artPalChk.addEventListener('change', () => { state.artPaletteOn = artPalChk.checked; localStorage.setItem('resomance_artpal', state.artPaletteOn ? '1' : '0'); });
  // track crossfade: overlap outgoing + incoming on track change for seamless transitions
  xfadeChk.addEventListener('change', () => { state.crossfadeOn = xfadeChk.checked; localStorage.setItem('resomance_xfade', state.crossfadeOn ? '1' : '0'); });
  // ID3 meta → (optionally) derive a palette from the cover art
  on('transport', (e) => { if (e.type === 'meta' && state.artPaletteOn && e.picture) applyArtPalette(e.picture.mime, e.picture.bytes); });
  // per-track look binding: auto-recall a bound look when a track/URL loads
  on('transport', (e) => { if (e.type === 'trackLoaded' && e.key && state.trackBindings[e.key]) applySnapshot(state.trackBindings[e.key]); });

  // preset slot buttons (save when psSave checked, else recall)
  document.querySelectorAll('.ps').forEach((b) => b.addEventListener('click', () => { const btn = /** @type {HTMLElement} */ (b); const i = +btn.dataset.s - 1; if (psSave.checked) savePreset(i); else recallPreset(i); }));

  // video recording (canvas + audio → MediaRecorder → .webm); button reflects recording state
  const recBtn = document.getElementById('recToggle');
  if (recBtn) {
    recBtn.addEventListener('click', () => toggleRecording());
    on('transport', (e) => { if (e.type === 'recState') { recBtn.classList.toggle('rec', !!e.on); recBtn.textContent = e.on ? '■ Stop rec' : '⏺ Rec'; } });
  }
  // second-window / projection output: open a clean UI-free viz window synced over BroadcastChannel
  const projBtn = document.getElementById('projectToggle');
  if (projBtn) projBtn.addEventListener('click', () => openProjection());

  // custom LUT color grade: load a .cube / PNG-strip LUT into the composite pass (and broadcast to
  // the projection). Not persisted across reloads — the file is re-picked each session.
  const lutFile = /** @type {HTMLInputElement} */ (document.getElementById('lutFile'));
  if (lutFile) lutFile.addEventListener('change', () => {
    const f = lutFile.files && lutFile.files[0]; if (!f) return;
    loadLutFile(f).then((lut) => { setLut(lut.size, lut.data); broadcastLut(lut); emit('transport', { type: 'toast', msg: 'LUT loaded (' + lut.size + '³)' }); })
      .catch((e) => emit('transport', { type: 'toast', msg: 'LUT: ' + (e && e.message || 'load failed') }));
    lutFile.value = '';   // allow re-picking the same file
  });
  const lutClear = document.getElementById('lutClear');
  if (lutClear) lutClear.addEventListener('click', () => { clearLut(); broadcastLut(null); emit('transport', { type: 'toast', msg: 'LUT cleared' }); });

  // automation timeline: record look + router tweaks against the current track's timecode and replay them on re-listen.
  // The record writer (applyParam) is registered so replay drives both state and the DOM; recordParam is called inline
  // from the slider/router handlers above. The readout reflects record state + this track's point count.
  const autoRecBtn = document.getElementById('autoRec');
  const autoReplayChk = /** @type {HTMLInputElement} */ (document.getElementById('autoReplay'));
  const autoClearBtn = document.getElementById('autoClear');
  const autoInfo = document.getElementById('autoInfo');
  function refreshAutoUI() {
    if (autoRecBtn) { autoRecBtn.classList.toggle('rec', automation.isRecording()); autoRecBtn.textContent = automation.isRecording() ? '■ rec' : '● rec'; }
    if (autoReplayChk) autoReplayChk.checked = automation.isReplayOn();
    if (autoInfo) { const i = automation.laneInfo(); autoInfo.textContent = automation.isRecording() ? 'recording…' : (i.has ? i.count + ' pts' : ''); }
  }
  if (autoRecBtn) autoRecBtn.addEventListener('click', () => automation.toggleRecording());
  if (autoReplayChk) autoReplayChk.addEventListener('change', () => automation.setReplay(autoReplayChk.checked));
  if (autoClearBtn) autoClearBtn.addEventListener('click', () => automation.clearLane());
  on('transport', (e) => { if (e.type === 'autoState' || e.type === 'trackLoaded') refreshAutoUI(); });
  automation.setApplyParam(applyParam);
  refreshAutoUI();

  // setlist / cue sequencer: an ordered list of preset slots that auto-advances on bar counts or
  // seconds (hold 0 = manual), or is stepped one-key with [ / ]. Preset recall is injected silently
  // (the sequencer emits its own step toast); main.js drives onBar()/tick() for advancement.
  const setToggle = document.getElementById('setToggle'), setPanel = document.getElementById('setPanel');
  if (setToggle && setPanel) setToggle.addEventListener('click', () => (setPanel.style.display = setPanel.style.display === 'none' ? 'flex' : 'none'));
  const setStart = document.getElementById('setStart'); if (setStart) setStart.addEventListener('click', () => sequencer.toggle());
  const setAdd = document.getElementById('setAdd'); if (setAdd) setAdd.addEventListener('click', () => sequencer.addStep());
  const setUnitSeg = document.getElementById('setUnitSeg');
  if (setUnitSeg) setUnitSeg.addEventListener('click', (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('button[data-u]')); if (b) sequencer.setUnit(b.dataset.u); });
  sequencer.setRecall((i) => recallPreset(i, true));
  on('transport', (e) => { if (e.type === 'seqEdit') { renderSetlist(); refreshSetUI(); } else if (e.type === 'seqState') refreshSetUI(); });
  renderSetlist(); refreshSetUI();

  // keyboard: player keys -> pb, display keys -> ui, scene/look keys -> local
  window.addEventListener('keydown', (e) => {
    if (e.key === '?') { toggleHelp(); return; }
    if (e.key === 'Escape' && isHelpOpen()) { toggleHelp(false); return; }
    if (isHelpOpen()) return;                       // modal: swallow other keys while the cheat sheet is open
    if (e.code === 'Space') { e.preventDefault(); pb.togglePlay(); }
    if (e.key === 'h' || e.key === 'H') { toggleHideKey(); return; }
    if (e.shiftKey && e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5), 10); if (n >= 1 && n <= 8) { e.preventDefault(); if (e.ctrlKey || e.metaKey) savePreset(n - 1); else recallPreset(n - 1); return; } }
    if (!e.shiftKey && e.key >= '1' && e.key <= '9') setMode(parseInt(e.key, 10) - 1);
    else if (!e.shiftKey && e.key === '0') setMode(9);
    else if (!e.shiftKey && e.key === '-') setMode(10);
    if (e.key === 'r' || e.key === 'R') setRing(!state.ringOn);
    if (e.key === 's' || e.key === 'S') requestScreenshot();
    if (e.key === 'f' || e.key === 'F') toggleFullscreen();
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !isSeekFocused()) { e.preventDefault(); e.key === 'ArrowRight' ? pb.nextTrack() : pb.prevTrack(); }
    // live-tweak hotkeys: cycle palette (p) and nudge router targets (k kick / n sNare / t haT / b bass); Shift reverses
    if (e.key === 'p') cycleStyle(1); else if (e.key === 'P') cycleStyle(-1);
    if (e.key === 'k' || e.key === 'K') cycleRouter('kick', e.shiftKey ? -1 : 1);
    if (e.key === 'n' || e.key === 'N') cycleRouter('snare', e.shiftKey ? -1 : 1);
    if (e.key === 't' || e.key === 'T') cycleRouter('hat', e.shiftKey ? -1 : 1);
    if (e.key === 'b' || e.key === 'B') cycleRouter('bass', e.shiftKey ? -1 : 1);
    // A-B loop (A: set A → set B → clear) + cue points (M drop / Shift+M clear) on the seek bar
    if (e.key === 'a' || e.key === 'A') pb.setABPoint();
    if (e.key === 'm') pb.dropCue(); else if (e.key === 'M') pb.clearCues();
    if (e.key === 'l') bindCurrentTrackLook(); else if (e.key === 'L') unbindCurrentTrackLook();
    // setlist step: ] next · [ prev (one-key stepping; auto-starts the set)
    if (e.key === ']') sequencer.nextStep(); else if (e.key === '[') sequencer.prevStep();
    poke();                                         // any other key counts as activity
  });

  // drag & drop (folder traversal via webkitGetAsEntry)
  window.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('on'); });
  window.addEventListener('dragleave', (e) => { if (e.relatedTarget === null) drop.classList.remove('on'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault(); drop.classList.remove('on');
    const dt = e.dataTransfer;
    if (dt.items && dt.items.length && typeof dt.items[0].webkitGetAsEntry === 'function') {
      const entries = []; for (const it of dt.items) { const en = it.webkitGetAsEntry(); if (en) entries.push(en); }
      if (entries.length) { pb.collectEntries(entries).then(pb.loadFiles); return; }
    }
    if (dt.files && dt.files.length) pb.loadFiles(dt.files);
  });

  // wire syncAllUI into state.js so applySnapshot (preset recall) repaints every widget,
  // then paint everything from state once for boot.
  setSyncAllUI(syncAllUI);
  syncAllUI();
}
