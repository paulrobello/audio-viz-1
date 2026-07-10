// Automation timeline / parameter recording. Records look-slider + reactivity-router tweaks
// against the current track's timecode into a per-track lane, then replays them on re-listen so
// a rehearsed pass performs itself in sync with the song instead of being played live every time.
//
// Lanes are keyed by the track identity (pb.currentTrackKey() — file name or URL, same key the
// per-track look bindings + cue markers use) and persisted to localStorage. Only file playback has
// a finite timeline (pb.hasBuffer()); demo / mic / live-stream sources have no timecode, so record
// and replay are inert there. controls.js supplies the "apply a param to state + the widget" fn via
// setApplyParam (the same one-directional-import pattern as state.setSyncAllUI), calls recordParam
// from the slider/router handlers while recording, and main.js's frame loop drives tick() for replay.
import { emit, on } from './state.js';
import * as pb from './playback.js';

const LS_LANES = 'resomance_automation';
const LS_REPLAY = 'resomance_auto_replay';

function loadLanes() {
  try { const o = JSON.parse(localStorage.getItem(LS_LANES) ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; }
}
// { [trackKey]: [{ t: seconds, p: 'look.glow' | 'router.kick', v: number | string }, ...] } sorted by t
const lanes = loadLanes();
let recording = false;
let replay = localStorage.getItem(LS_REPLAY) !== '0';   // recorded passes replay by default (inert with no lane)
let curKey = '';        // track whose lane is active for record/replay
let head = 0;           // replay cursor: index of the next event to fire in the current lane
let lastTe = 0;         // previous frame's elapsed time, to detect seek/loop-back
let applyParam = (/** @type {string} */ _p, /** @type {number | string} */ _v) => {};   // injected by controls.js: applies a recorded (param, value) to state + the widget

/** controls.js registers the state+widget writer here (avoids an automation→controls import cycle). */
export function setApplyParam(fn) { applyParam = fn; }

function persistLanes() { try { localStorage.setItem(LS_LANES, JSON.stringify(lanes)); } catch (_) {} }

export function isRecording() { return recording; }
export function isReplayOn() { return replay; }
/** {has, count} for the current track's lane — drives the panel readout. */
export function laneInfo() { const l = lanes[pb.currentTrackKey()]; return { has: !!(l && l.length), count: l ? l.length : 0 }; }

// ---- recording: a fresh pass replaces the track's existing lane ----
export function startRecording() {
  if (!pb.hasBuffer()) { emit('transport', { type: 'toast', msg: 'load a track to record automation' }); return; }
  curKey = pb.currentTrackKey();
  if (!curKey) { emit('transport', { type: 'toast', msg: 'no track to record' }); return; }
  recording = true;
  lanes[curKey] = [];   // overwrite: recording lays down a new pass from scratch
  emit('transport', { type: 'autoState' });
  emit('transport', { type: 'toast', msg: '● automation recording' });
}
export function stopRecording() {
  if (!recording) return;
  recording = false;
  const lane = lanes[curKey];
  if (lane) lane.sort((a, b) => a.t - b.t);   // a backward seek mid-record can append out of order; keep the lane monotonic for replay
  persistLanes();
  head = 0; lastTe = 0;   // re-arm replay from the top of the just-recorded pass
  emit('transport', { type: 'autoState' });
  emit('transport', { type: 'toast', msg: 'automation saved · ' + (lane ? lane.length : 0) + ' pts' });
}
export function toggleRecording() { if (recording) stopRecording(); else startRecording(); }

// ---- replay flag ----
export function setReplay(on) { replay = !!on; head = 0; lastTe = 0; localStorage.setItem(LS_REPLAY, replay ? '1' : '0'); emit('transport', { type: 'autoState' }); }
export function toggleReplay() { setReplay(!replay); emit('transport', { type: 'toast', msg: 'automation replay ' + (replay ? 'on' : 'off') }); }

export function clearLane() {
  const k = pb.currentTrackKey();
  if (k && lanes[k]) { delete lanes[k]; persistLanes(); head = 0; emit('transport', { type: 'autoState' }); emit('transport', { type: 'toast', msg: 'automation cleared' }); }
  else emit('transport', { type: 'toast', msg: 'no automation for this track' });
}

/** Called from controls.js slider/router handlers; captures a change at the current timecode while recording. */
export function recordParam(p, v) {
  if (!recording || !pb.hasBuffer()) return;
  const lane = lanes[curKey] || (lanes[curKey] = []);
  lane.push({ t: +pb.currentElapsed().toFixed(3), p, v });
}

/** Per-frame replay: fire every event the playhead has crossed since last frame. Called from main.js's frame(). */
export function tick() {
  if (recording || !replay || !pb.hasBuffer()) return;
  const key = pb.currentTrackKey();
  if (key !== curKey) { curKey = key; head = 0; lastTe = 0; }   // track changed without a trackLoaded reset — resync
  const lane = lanes[key];
  if (!lane || !lane.length) return;
  const te = pb.currentElapsed();
  if (te < lastTe - 0.05) head = 0;   // seek-back or single-track loop wrap: replay from the top up to te this frame
  lastTe = te;
  while (head < lane.length && lane[head].t <= te) { const ev = lane[head++]; applyParam(ev.p, ev.v); }
}

// a new track resets the replay cursor; recording is per-track, so loading another track ends the pass
on('transport', (e) => {
  if (e.type !== 'trackLoaded') return;
  if (recording) stopRecording();
  curKey = e.key || ''; head = 0; lastTe = 0;
});
