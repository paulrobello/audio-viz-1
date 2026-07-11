# RESOMANCE

A mind-bending, audio-reactive visualizer that runs entirely in the browser via
WebGL2. It analyzes a local audio file, a pasted URL/stream, a microphone, or a
built-in synthetic demo and drives eleven GPU-rendered scenes — a kaleidoscopic
fractal field, an epic hyperspace-warp tunnel, liquid plasma, a spiral vortex, an
audio-reactive terrain, a spiral particle galaxy, a Chladni-plate cymatics field,
layered aurora curtains, a gravitational-lens event horizon, a crystalline
spectrum lattice, and a user-pasted shader — with phosphor-style feedback trails,
a circular FFT spectrum ring, beat and musical-key detection, and a master volume
control.

Live sources include local files, a pasted URL/stream, the built-in demo, and a
microphone/line-in. A VJ can crossfade between tracks, record a clip with sound
as `.webm`, and open a clean UI-free projection window (synced over
`BroadcastChannel`) for a second monitor or projector. A whole performance can be
rehearsed and replayed: record look/router automation against a track's timecode,
and pre-program a setlist of look presets that steps or auto-advances through a set.

The **Tunnel** scene raymarches a coiling, serpentine bore: ribbed neon walls
twist down the tube, light-speed streaks tear past, fresnel rims blaze on the
silhouettes, volumetric god-rays pour down the bore, and a shockwave ring blasts
outward from the camera on every beat.

## Run

Requires a Chromium browser (Chrome / Edge / Brave) on Apple Silicon for full GPU
acceleration. WebGL2 is required.

- **Dev** — `npm install && make dev` → http://localhost:5173/
- **Build single-file PWA** — `make build` → `dist/index.html` (self-contained,
  installable, offline)
- **Preview the build** — `make preview` → http://localhost:4173/
- **Quality gate** — `make checkall` (lint + typecheck + build)

The app is now built by Vite from modular ES-module source under `src/` into a
single self-contained `dist/index.html`. The old "double-click the raw file /
zero dependencies" workflow is gone — there is a one-time `npm install` and a
build step — but runtime behavior is unchanged.

## Use

- **Load audio** — click *Load audio*, drag a file/folder onto the window, or
  paste a URL/stream. The full queue and your position are remembered across
  reloads and resume on first click.
- **Demo synth** — built-in generative audio so it animates with no file loaded.
- **Scene** — `1` Fractal · `2` Tunnel · `3` Plasma · `4` Vortex · `5` Terrain ·
  `6` User · `7` Galaxy · `8` Cymatics · `9` Aurora · `0` Horizon · `-` Crystal.
- **Palette** — Aether / Plasma Tomb / Cold Circuit / Ember Bloom / Custom; each
  scene remembers its own. `P` cycles palettes.
- **Transport** — shuffle + repeat (off / all / one); `←`/`→` skip; optional
  track crossfade. Mark an A-B loop (`A`) and drop cue points (`M`) on the seek bar.
- **Look panel** — feedback / swirl / glow, long-exposure **smear**, a global
  **kaleidoscope**, vignette / chroma / grain post-FX, a custom `.cube` / PNG
  **LUT** color grade, a reactivity router (kick/snare/hat/bass →
  swirl/glow/feedback), and 8 named look presets (`Shift+1`–`8` recall,
  `Ctrl+Shift+1`–`8` save). Look parameters are remembered per scene.
- **Automation timeline** — arm *● rec* in the look panel to record look-slider and
  router tweaks against the current track's timecode; they replay in sync on
  re-listen (per-track, persisted). *replay* toggles playback of the lane, *clear*
  wipes it. Inert on demo / mic / stream sources, which have no fixed timeline.
- **Setlist sequencer** — *≣ setlist* opens an ordered list of preset slots that
  auto-advances after a per-step hold of N bars or seconds (`0` = manual), or steps
  one-key with `]` (next) / `[` (prev), so an entire set can be pre-programmed.
- **User shader** — paste your own `vec3` GLSL body (`uv`, `u_bass`, `u_mid`,
  `u_treble`, `u_beat`, `u_beatPhase`, `u_key`, `u_chroma[12]`, `u_snare`,
  `u_hat`, `palette()`, `fbm()`, `u_time`) for a custom scene; compile errors are
  reported.
- **Reactive analysis** — auto-mix (beat-synced scene crossfades), auto-gain
  (loudness-normalized reactivity), beat-shift (tempo-driven palette rotation),
  drop detection (build-up/drop-triggered intensity and scene cuts), and stereo
  width (left/right spatial reactivity).
- **Spectrum ring** — `R` toggles the circular FFT overlay
- **Camera** — drag to orbit; pinch-zoom / two-finger orbit on touch.
- **Volume** — slider (persists); the visualizer reads the pre-volume signal so it
  stays full-strength at any listening level.
- **Space** play/pause · **H** hide UI · **?** shortcuts

## How it works

A single fullscreen fragment shader raymarches or synthesizes one of eleven scenes
each frame; the User scene (`6`) is a user-pasted shader compiled at runtime. Audio
is captured with the Web Audio `AnalyserNode` (FFT 2048): perceptual (mel/log)
bass / mid / treble bands, spectral centroid, spectral-flux kick/snare/hat onsets, a
12-bin chromagram with key estimate, a build-up/drop detector, and a left/right
channel split (stereo width) feed the shader uniforms. A GPU ping-pong framebuffer
provides the phosphor feedback trails, and a 256-bin R8 texture drives the spectrum
ring.

The scene is composited through an optional long-exposure smear, a bloom
(bright-pass + separable blur), and a final tonemap pass that also applies the
kaleidoscope fold, custom LUT grade, and vignette / chroma / grain post-FX.

```mermaid
graph LR
    Audio[Audio source<br/>file / URL / mic / demo]
    Analyser[AnalyserNode<br/>FFT · L/R split]
    Uniforms[Shader uniforms<br/>bands · onsets · chroma/key · drop · stereo]
    Scene[Scene pass<br/>raymarch / synthesize<br/>+ phosphor feedback]
    Smear[Long-exposure smear]
    Bloom[Bright-pass + blur]
    Composite[Composite<br/>tonemap · kaleidoscope · LUT · vignette/chroma/grain]
    Screen[Canvas]

    Audio --> Analyser --> Uniforms --> Scene
    Scene --> Smear --> Bloom --> Composite --> Screen
    Scene -. ping-pong feedback .-> Scene

    class Audio external
    class Analyser info
    class Uniforms warning
    class Scene primary
    class Smear,Bloom active
    class Composite success
    class Screen neutral

    classDef primary fill:#e65100,stroke:#ff9800,stroke-width:3px,color:#ffffff
    classDef active fill:#1b5e20,stroke:#4caf50,stroke-width:2px,color:#ffffff
    classDef success fill:#2e7d32,stroke:#66bb6a,stroke-width:2px,color:#ffffff
    classDef warning fill:#ff6f00,stroke:#ffa726,stroke-width:2px,color:#ffffff
    classDef info fill:#0d47a1,stroke:#2196f3,stroke-width:2px,color:#ffffff
    classDef external fill:#4a148c,stroke:#9c27b0,stroke-width:2px,color:#ffffff
    classDef neutral fill:#37474f,stroke:#78909c,stroke-width:2px,color:#ffffff
```

The whole thing is built by Vite from modular source under `src/` into a single
self-contained `index.html` PWA — one file at runtime, no external network
dependencies.

## License

MIT — see [LICENSE](./LICENSE).
