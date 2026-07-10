<instructions>
Each idea has a checkbox that can be marked done.
Work each idea on its own feature branch (see /idea-next).
Commit all work after marking an idea done.
</instructions>

# RESOMANCE — Enhancement Ideas (Batches 2–3)

Ideas for extending the audio-reactive WebGL2 visualizer in `index.html`. The
first batch (playlist, seek bar, bloom, orbit camera, onset detection, palette
editor, PWA, etc.) shipped and is preserved in git history. Batch 2 below also
shipped (all checked) and is kept as a record. Batch 3 is the current open work
and intentionally avoids re-suggesting anything already implemented. Effort is
rough.

## Batch 2 — shipped (record only)

### Audio sources
- [x] **Load audio from a URL or stream** — Accept a pasted URL (or internet-radio stream) in addition to local files, wired via `<audio>` + `MediaElementSource` into the analyser so online tracks and live streams drive the viz without a download. (effort: medium)
- [x] **Persist the full playlist queue across reloads** — Today only the last single track is cached in IndexedDB; store the whole queue (name + decoded audio) so a dropped folder survives a refresh and resumes at the right position. (effort: medium)

### Transport & playback
- [x] **Shuffle + repeat (one / all) transport modes** — Add the usual shuffle and repeat-one/repeat-all toggles to the playlist so long sets vary or loop as intended instead of always advancing linearly. (effort: small)
- [x] **Beat-synced auto-mix** — The scene crossfade currently fires on a fixed timer; snap it to bar/beat boundaries derived from the existing BPM estimate so transitions land on the downbeat and feel musical. (effort: medium)

### Scenes & look
- [x] **Custom user-shader scene** — Add a 5th scene powered by user-pasted GLSL that receives the same audio uniforms (`u_bass`, `u_mid`, `u_treble`, `u_beat`, `u_snare`, `u_hat`, `palette()`), with compile-error reporting, so anyone can drop in their own fragment shader. (effort: large)
- [x] **Additional raymarched scene** — Add a new scene such as an audio-reactive particle galaxy or a scrolling frequency-bar terrain to expand the four current fields (Fractal/Tunnel/Plasma/Vortex) and give auto-mix more variety. (effort: large)
- [x] **Post-FX toggles (vignette / chromatic aberration / film grain)** — Extend the copy/tonemap pass with optional, beat-reactive vignette, chromatic aberration, and film-grain controls in the existing "look" panel for a graded, cinematic finish. (effort: medium)
- [x] **Per-scene palette memory** — Remember a separate palette choice per scene so switching scenes keeps each one's intended mood, rather than one global palette across all four. (effort: small)

### Audio analysis & reactivity
- [x] **Auto-gain / reactivity calibration** — Normalize bass/mid/treble against a rolling loudness estimate so both quiet and loud tracks react at full range, instead of today's fixed thresholds under/over-triggering depending on the master level. (effort: medium)
- [x] **Reactivity router (map kick/snare/hat to visuals)** — The `u_snare`/`u_hat` uniforms are detected but barely wired; add a small mapping UI so users can route kick/snare/hat/bass to chosen visual params (e.g. snare→swirl, hat→glow, kick→shockwave intensity). (effort: medium)

### UX, performance & integration
- [x] **Named look presets / snapshot slots** — Save and recall the full visual state (scene + palette + look sliders + toggles) into named slots switchable with keys, so polished looks can be queued and recalled during a set. (effort: medium)
- [x] **Mobile / touch polish** — Make the HUD responsive with larger hit targets, add pinch-to-zoom and two-finger orbit gestures alongside the existing pointer-drag camera, so the viz is usable on phones/tablets, not just desktop Chromium. (effort: medium)

## Batch 3 — open

### Audio sources & input
- [x] **Live microphone / line-in input** — Add `getUserMedia` as a fourth source feeding the analyser, so the viz reacts to a mic, instrument, or loopback system-audio capture in real time — turning RESOMANCE into a live-performance rig, not just a file player. (effort: medium)

### Capture & output
- [x] **Video recording with audio (WebM export)** — Wire `canvas.captureStream()` plus a `MediaStreamAudioDestinationNode` track into a `MediaRecorder` so users can record a clip of the visualization *with sound* and download a `.webm`, complementing the existing still `S` screenshot. (effort: large)
- [x] **Second-window / projection output** — Open a clean, fullscreen, UI-free copy of the canvas in a separate window (synced over `BroadcastChannel`) so a VJ can control the look from the main window while projecting the pristine viz to a second monitor or projector. (effort: large)

### Audio analysis & reactivity
- [x] **Mel-spaced spectrum + chromagram / key detection** — Replace the linear FFT band split with perceptual (mel/log) binning and add a chroma vector + key estimate, so palette and scene choices can follow the song's actual harmonic content and key instead of only bass/mid/treble energy. (effort: large)
- [x] **Beat-grid / beat-phase tracking** — Promote the raw BPM estimate into a running beat-phase (0..1 across the bar) exposed as a `u_beatPhase` uniform, so scenes can anticipate and pulse on the downbeat rather than only reacting after the onset fires. (effort: medium)

### Playback & library
- [x] **A-B loop / cue points** — Let users mark in/out points to loop a section, plus drop per-track cue markers on the seek bar, for rehearsing or looping specific drops instead of whole-track linear playback. (effort: small)
- [x] **Waveform overview scrubber** — Decode each track's PCM once and downsample it into a mini waveform drawn on the seek bar, so the bar shows the track's energy/structure (drops, breaks) instead of a bare progress line. (effort: medium)
- [x] **ID3 metadata + album-art palette tint** — Read ID3v2 tags (title/artist/artwork) from loaded files, surface them in the HUD, and optionally derive a palette from the cover art so the viz inherits the album's mood automatically. (effort: medium)
- [x] **Per-track look binding** — Tie a look preset (scene + palette + look + router) to a specific track or URL so loading it auto-recalls its intended visual, falling back to the global preset for unbound tracks. (effort: small)
- [x] **Crossfade between tracks** — Overlap the outgoing and incoming audio (and optionally crossfade the scene) on track change for seamless DJ-style transitions, instead of the current hard cut at `onTrackEnd`. (effort: medium)

### Scenes & look
- [x] **Per-scene look params** — Extend per-scene memory from palette alone to the full look-slider set (feedback / swirl / glow / vignette / chroma / grain), so each scene keeps its own tuned feel rather than sharing one global look. (effort: small)
- [x] **Audio-reactive particle / galaxy scene (7th scene)** — Add a GPU-instanced particle field (star swirl / galaxy) driven by the spectrum texture, giving auto-mix a distinctly different aesthetic alongside the raymarched scenes. (effort: large)

### UX & platform
- [x] **Hotkeys for palette + reactivity router** — Add keyboard shortcuts to cycle palettes and nudge router mappings without opening the look panel, rounding out the existing scene/preset hotkeys for fast live tweaking. (effort: small)

## Batch 4 — open

Fresh ideas that intentionally avoid everything already shipped above. Grounded in
the current `src/` module layout (audio/analysis, render pipeline, controls, playback,
projection, capture).

### External control & input
- [ ] **Web MIDI controller mapping ("MIDI learn")** — Use the Web MIDI API to bind hardware knobs/faders/pads to look sliders, scene selection, and the 8 preset slots, with a learn mode that captures the next incoming CC/note. Turns any MIDI controller into a live VJ surface alongside the existing hotkeys. (effort: large)
- [ ] **Tap-tempo / manual BPM override** — Add a tap button (and key) to set BPM by hand and phase-lock the existing `u_beatPhase`, plus a nudge to realign the beat grid. Rescues auto-mix and beat-shift on ambient, rubato, or broken-beat material where onset detection drifts. (effort: small)
- [ ] **Gamepad / controller navigation** — Read the Gamepad API so a wireless controller can drive camera orbit, scene/preset switching, and look nudges from across the room, useful when the laptop is out of reach during a set. (effort: small)

### Automation & sequencing
- [ ] **Automation timeline / parameter recording** — Record look-slider and router tweaks against the track's timecode and replay them on re-listen, so a rehearsed pass replays itself synced to the song instead of being performed live every time. (effort: large)
- [ ] **Setlist / cue sequencer** — An ordered list of look presets that auto-advance on bar counts or timecodes (or one-key step), so an entire set can be pre-programmed and stepped through rather than recalled slot-by-slot. (effort: medium)

### Look & rendering
- [ ] **Global kaleidoscope / mirror post-FX** — Add an N-fold symmetry pass in the composite stage that applies to *any* scene (not just the fractal's built-in IFS), exposed as a beat-reactive look knob for instant mandala-style output on Tunnel/Plasma/Galaxy. (effort: medium)
- [ ] **Custom LUT color grading** — Let users drop in a `.cube` or PNG LUT applied in the tonemap/copy pass, so a look can match a film grade or brand palette beyond the five built-in palettes. (effort: medium)
- [x] **Motion-blur / long-exposure smear toggle** — Accumulate a velocity-weighted temporal trail distinct from the existing phosphor feedback, for a smoother cinematic long-exposure look on slow passages. (effort: medium)

### Audio analysis & reactivity
- [ ] **Song-structure / drop detection → auto-intensity** — Track rolling energy and low-frequency build-ups to detect drops, then spike scene intensity or fire a scene cut on the drop, so auto-mix feels arranged to the music rather than fired on a timer. (effort: large)
- [ ] **Stereo width / L-R reactivity** — Analyze left and right channels separately (analysis is mono today) to drive spatial effects — left/right split of the field, stereo-panned bloom, or width-driven camera sway. (effort: medium)

### UX & sharing
- [ ] **Shareable look permalink / export-import** — Encode the full look state (scene + palette + look + router) into a URL hash or a small JSON file, so looks can be shared, diffed, or restored across machines instead of living only in localStorage slots. (effort: small)
- [ ] **"Surprise me" randomizer with per-param locks** — Generate a coherent random look on a keypress, with a lock toggle beside each param so you pin the parts you like and re-roll the rest — fast idea discovery mid-set. (effort: small)

### Accessibility & safety
- [ ] **Photosensitivity-safe / flash limiter** — A safety mode that clamps rapid full-frame luminance swings and strobe rate below a threshold (beyond today's reduced-motion scaling), so the output is safe to project to a general audience. (effort: medium)

### Performance & output
- [ ] **Adaptive resolution (auto quality)** — Dynamically scale render DPR to hold a target framerate using the existing `fpsEMA`, replacing the manual quality segment so it stays smooth on weaker GPUs without fiddling. (effort: medium)
- [ ] **WebRTC remote projection** — Extend the projection output (currently same-machine `BroadcastChannel`) with an optional WebRTC path so the pristine viz can stream to a phone, tablet, or off-machine display for monitoring or a remote second screen. (effort: large)

### Scenes
- [x] **Cymatics / Chladni-plate scene** — A new scene rendering standing-wave nodal patterns whose modal frequencies follow the spectrum, giving auto-mix a geometric, physics-flavored aesthetic distinct from the raymarched and particle scenes. (effort: large)
