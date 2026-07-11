#version 300 es
precision highp float;
out vec4 frag;

uniform vec2  u_res;
uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_treble;
uniform float u_level;
uniform float u_centroid;
uniform float u_beat;
uniform float u_beatPhase;   // bar-length beat-grid phase [0..1), downbeat at 0 (locked to BPM, soft-snapped to kick onsets)
uniform float u_key;         // estimated key pitch class 0..11 (C..B) — palette accents can follow it
uniform float u_chroma[12];  // 12-bin pitch-class chroma vector (available to user shaders)
uniform float u_snare;
uniform float u_hat;
uniform float u_intensity;   // song-structure arrangement energy [0..1] (0 when drop-detect is off)
uniform float u_drop;        // decaying impulse on a detected drop (0 when drop-detect is off)
uniform float u_stereoWidth; // L/R spectral difference [0..1] (0 when stereo reactivity is off)
uniform float u_stereoBalance; // stereo pan [-1..1] (0 when stereo reactivity is off)
uniform float u_shock;   // 0 at the instant of a beat, rises to 1 as the shockwave expands/fades
uniform float u_paletteShift;
uniform float u_style;
uniform float u_modeA;
uniform float u_modeB;
uniform float u_blend;
uniform float u_orbit;
uniform float u_zoom;
uniform float u_camYaw;
uniform float u_camPitch;
uniform float u_specOn;
uniform float u_reducedMotion;
uniform float u_feedback;
uniform float u_swirl;
uniform float u_glow;
uniform int u_rmSteps;
uniform vec3 u_pa, u_pb, u_pc, u_pd;   // custom cosine-palette vectors
uniform sampler2D u_prev;
uniform sampler2D u_spec;   // R8, 256x1 FFT magnitudes

mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

vec3 palette(float t){
  vec3 a, b, c, d;
  if(u_style > 3.5){ a=u_pa; b=u_pb; c=u_pc; d=u_pd; }            // user-edited custom palette
  else if(u_style < 0.5){ a=vec3(0.5); b=vec3(0.5); c=vec3(1.0); d=vec3(0.00,0.33,0.67); }
  else if(u_style < 1.5){ a=vec3(0.6,0.4,0.5); b=vec3(0.5); c=vec3(1.0); d=vec3(0.30,0.20,0.55); }
  else if(u_style < 2.5){ a=vec3(0.4,0.5,0.6); b=vec3(0.5); c=vec3(1.0); d=vec3(0.55,0.55,0.85); }
  else { a=vec3(0.7,0.35,0.2); b=vec3(0.5); c=vec3(1.0); d=vec3(0.10,0.45,0.75); }
  return a + b*cos(6.28318*(c*t + d) + u_paletteShift);
}

float hash21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 hash22(vec2 p){
  return fract(sin(vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))))*43758.5453);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),       hash21(i+vec2(1,0)), u.x),
             mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v=0.0, a=0.5; mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<5;i++){ v+=a*noise(p); p=m*p; a*=0.5; }
  return v;
}
float gradNoise(vec2 p){
  vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);
  float a=hash21(i)*6.28318, b=hash21(i+vec2(1,0))*6.28318;
  float c=hash21(i+vec2(0,1))*6.28318, d=hash21(i+vec2(1,1))*6.28318;
  float x0=mix(dot(vec2(cos(a),sin(a)),f), dot(vec2(cos(b),sin(b)),f-vec2(1,0)),u.x);
  float x1=mix(dot(vec2(cos(c),sin(c)),f-vec2(0,1)), dot(vec2(cos(d),sin(d)),f-vec2(1,1)),u.x);
  return mix(x0,x1,u.y)*0.5+0.5;
}
float gradFbm(vec2 p){
  float v=0.0, a=0.55;
  for(int i=0;i<4;i++){ v+=a*gradNoise(p); p=rot(0.7)*p*1.95; a*=0.48; }
  return v;
}
vec2 voronoi2(vec2 p){
  vec2 n=floor(p), f=fract(p);
  float nearest=8.0, second=8.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(float(x),float(y));
    vec2 h=hash22(n+g);
    vec2 o=0.5+0.32*sin(u_time*0.14+6.28318*h);
    vec2 q=g+o-f;
    float d=dot(q,q);
    if(d<nearest){ second=nearest; nearest=d; }
    else if(d<second) second=d;
  }
  return vec2(sqrt(nearest),sqrt(second)-sqrt(nearest));
}

// ---------- scene 0: kaleidoscopic IFS fractal ----------
float map0(vec3 p){
  p.xy *= rot(u_time*0.10 + u_beat*1.5);
  p.xz *= rot(u_time*0.07 - u_beat*0.8);
  float s = 2.0 + u_bass*1.4 + u_beat*0.6;
  vec3 offset = vec3(1.0 - u_mid*0.35, 1.0 - u_treble*0.35, 1.0);
  float scale = 1.0;
  for(int i=0;i<11;i++){
    p = abs(p);
    if(p.x < p.y) p.xy = p.yx;
    if(p.x < p.z) p.xz = p.zx;
    if(p.y < p.z) p.yz = p.zy;
    p = p*s - offset*(s-1.0);
    p.xy *= rot(0.27 + u_mid*0.5);
    scale *= s;
  }
  return (length(p) - 0.6) / scale;
}
vec3 sceneFractal(vec2 uv){
  float camDist = (5.8 - u_bass*0.40 - u_beat*0.12) / u_zoom;   // keep the full IFS silhouette in frame instead of flying into a cropped wall
  vec3 ro;
  if(u_orbit > 0.5){ float cp=cos(u_camPitch); ro = camDist*vec3(sin(u_camYaw)*cp, sin(u_camPitch), cos(u_camYaw)*cp); }   // manual spherical orbit
  else { ro = vec3(0.0, 0.0, camDist); ro.xz *= rot(u_time*0.12 + u_centroid*1.2); ro.y = sin(u_time*0.18)*0.6; }          // auto camera
  vec3 fwd = normalize(-ro);
  vec3 rgt = normalize(cross(vec3(0.0,1.0,0.0), fwd));
  vec3 up  = cross(fwd, rgt);
  vec3 rd = normalize(uv.x*rgt + uv.y*up + 1.65*fwd);

  float t = 0.0, glow = 0.0, steps = 0.0;
  bool hit = false; vec3 p = vec3(0.0);
  for(int i=0;i<120;i++){
    if(i>=u_rmSteps) break;
    p = ro + rd*t;
    float d = map0(p);
    glow += exp(-d*7.0) * (0.007 + u_level*0.022);
    if(d < 0.0012){ hit = true; break; }
    t += d*0.9; steps += 1.0;
    if(t > 18.0) break;
  }
  vec3 col = vec3(0.0);
  if(hit){
    vec2 e = vec2(0.0009,0.0);
    vec3 n = normalize(vec3(map0(p+e.xyy)-map0(p-e.xyy), map0(p+e.yxy)-map0(p-e.yxy), map0(p+e.yyx)-map0(p-e.yyx)));
    vec3 lig = normalize(vec3(0.6,0.75,-0.45));
    float dif = clamp(dot(n,lig),0.0,1.0);
    float fre = pow(1.0-clamp(dot(n,-rd),0.0,1.0),3.0);
    float ao = 1.0 - steps/float(u_rmSteps);
    vec3 base = palette(u_centroid*0.6 + t*0.04 + u_time*0.04 + u_style*0.2);
    col = base*(0.13+0.6*dif)*ao + fre*palette(u_time*0.1+0.5)*(0.32+u_treble*0.6) + base*0.10*u_beat;   // toned-down surface lighting
  } else {
    float r = length(uv);
    col = palette(u_centroid*0.5 + r*0.6 + u_time*0.03) * (0.04 + 0.10/(r+0.4)) * (0.4 + u_level);
    col += palette(u_time*0.05) * u_treble * 0.06;
  }
  col += glow * palette(u_time*0.08 + 0.3) * (0.32 + u_bass*0.5);   // accumulated glow — heavily dimmed so loud-bass close-ups don't wash to white
  return col;
}

// ---------- scene 1: epic hyperspace warp tunnel ----------
// centerline of a serpentine, coiling bore; the camera rides the inside of it
vec2 tunnelCenter(float s){
  float cf = 0.16 + u_mid*0.10;          // coiling rate (speeds up with mids)
  float ca = 0.40 + u_bass*0.30;         // coil amplitude (gentle bend so the receding walls stay visible)
  vec2 c = vec2(sin(s*cf), cos(s*cf)) * ca;
  float sCam = u_time*4.0;               // keep the camera on the centerline
  vec2 c0 = vec2(sin(sCam*cf), cos(sCam*cf)) * ca;
  return c - c0;
}
// signed distance to the ribbed tube wall (>0 inside the bore)
float tunnelD(vec3 p){
  float s = p.z + u_time*4.0;            // fly forward
  vec2 q = p.xy - tunnelCenter(s);
  float ang = atan(q.y, q.x);
  float baseR = 1.6 + 0.22*sin(s*2.0 + u_time) + u_bass*0.6;                       // breathing radius
  float flutes = 0.10*sin(ang*24.0 + s*4.0 + u_time*2.0) * (0.5 + u_bass);         // spiral flutes down the wall
  return (baseR + flutes) - length(q);
}
vec3 sceneTunnel(vec2 uv){
  vec3 ro = vec3(0.0);
  vec3 rd = normalize(vec3(uv, 1.3/u_zoom));
  if(u_orbit > 0.5){ rd.yz *= rot(u_camPitch*0.6); rd.xz *= rot(u_camYaw*0.6); }   // look around while flying

  float t = 0.0, glow = 0.0, shaft = 0.0; bool hit = false; vec3 p = vec3(0.0);
  float hitS = 0.0, hitAng = 0.0;
  for(int i=0;i<120;i++){
    if(i>=u_rmSteps) break;
    p = ro + rd*t;
    float s = p.z + u_time*4.0;
    float d = tunnelD(p);
    glow  += exp(-max(d,0.0)*3.0)*0.003 + exp(-abs(d)*9.0)*0.0015;
    vec2 q = p.xy - tunnelCenter(s);
    shaft += exp(-max(length(q),0.0)*2.4) * 0.003 * (0.15 + u_level*0.6); // faint light gathering near the axis
    if(d < 0.02){ hit = true; hitS = s; hitAng = atan(q.y, q.x); break; }
    t += max(d*0.9, 0.015);
    if(t > 40.0) break;
  }

  vec3 col = vec3(0.0);
  float calm = 1.0 - 0.8*u_reducedMotion;   // still the streaks + shockwave under reduced-motion
  if(hit){
    vec2 e = vec2(0.0028, 0.0);
    vec3 nout = normalize(vec3(                                       // wall normal from the SDF gradient
      tunnelD(p+e.xyy) - tunnelD(p-e.xyy),
      tunnelD(p+e.yxy) - tunnelD(p-e.yxy),
      tunnelD(p+e.yyx) - tunnelD(p-e.yyx) ));
    vec3 nin = -nout;                                                 // normal facing the camera (inside the bore)
    vec3 lig = normalize(vec3(0.1, 0.25, -0.7));
    float dif = clamp(dot(nin, lig), 0.0, 1.0);
    float fre = pow(1.0 - clamp(dot(nin, -rd), 0.0, 1.0), 5.0);       // fresnel rim (concentrated on silhouettes)
    vec3 base = palette(hitS*0.05 + u_time*0.06 + u_centroid);
    float ring = 0.5 + 0.5*sin(hitS*1.5 + u_time*2.0);
    vec3 w = base*(0.12 + ring*0.32);                                 // ribbed base wall
    w += palette(u_time*0.1) * u_treble * 0.25;
    w *= (0.40 + 0.80*dif);                                           // key light catches the ribs
    w += fre * palette(u_time*0.15 + 0.5) * (0.10 + u_bass*0.25 + u_treble*0.3); // fresnel rim glow
    // neon energy grooves: bright seams along the flutes + rings around the bore
    float neon = pow(0.5 + 0.5*sin(hitAng*24.0 + hitS*4.0 + u_time*2.0), 8.0);
    float seam = pow(0.5 + 0.5*sin(hitS*1.5), 6.0);
    w += neon * palette(u_time*0.2 + 0.3) * (0.5 + u_treble*1.1 + u_beat*0.9);
    w += seam * palette(u_centroid + 0.2) * (0.18 + u_beat*0.7);
    col = w * exp(-t*0.12);                                           // fade EVERYTHING into depth so the bore recedes to black
  }

  // light-speed streaks: bright radial spokes rushing past (feedback trails smear them outward into warp lines)
  float viewAng = atan(rd.y, rd.x);
  float streak = pow(0.5 + 0.5*sin(viewAng*30.0 + u_time*6.0), 12.0);
  col += streak * palette(u_time*0.3) * (0.05 + u_level*0.25 + u_bass*0.2) * (0.3 + 0.7*exp(-length(uv))) * calm;

  // beat shockwave: a ring blasting outward from the camera and fading
  float rr = length(uv);
  float shockR = u_shock * 1.35;
  float sw = smoothstep(0.05, 0.0, abs(rr - shockR));
  col += sw * palette(u_time*0.2 + 0.5) * (1.0 - u_shock) * 1.3 * calm;

  // volumetric god-ray shafts pouring down the bore
  col += shaft * palette(u_centroid + u_time*0.05) * 0.15 * (1.0 + u_beat*0.5);

  // a restrained beacon at the vanishing point gives the tunnel a readable destination without
  // flattening the dark bore; mids make it breathe while the surrounding ribs stay dominant.
  col += exp(-rr*5.5) * palette(u_time*0.08 + 0.62) * (0.025 + u_mid*0.05) * calm;

  col += glow * palette(u_time*0.2 + 0.4) * (0.7 + u_bass*0.5);
  return col;
}

// ---------- scene 2: liquid plasma ----------
vec3 scenePlasma(vec2 uv){
  vec2 st = uv * (1.6 + u_bass*0.6);
  st *= rot(u_time*0.05);
  vec2 q = vec2(fbm(st + 0.12*u_time), fbm(st + vec2(5.2,1.3) + 0.10*u_time));
  vec2 r = vec2(fbm(st + 3.5*q + vec2(1.7,9.2) + 0.15*u_time + u_mid),
                fbm(st + 3.5*q + vec2(8.3,2.8) + 0.13*u_time + u_treble));
  float f = fbm(st + 3.5*r);
  float ridge = pow(1.0 - abs(f*2.0 - 1.0), 4.0);       // luminous folds between darker liquid basins
  float shear = smoothstep(0.08, 0.62, abs(q.x-r.y));   // break up the flat all-over colour wash
  vec3 c = palette(f*0.9 + u_centroid + u_bass*0.3 + u_style*0.15);
  c *= (0.07 + 0.34*f*f) * (0.58 + 0.62*shear);
  c += palette(f*0.55 + u_time*0.08 + 0.42) * ridge * (0.13 + u_mid*0.22);
  c += (q.x*q.x) * 0.09 * palette(u_time*0.2);
  c += pow(ridge, 3.0) * palette(u_time*0.18 + 0.7) * u_treble * 0.22;
  c += u_beat * 0.14 * palette(f + u_time*0.3);
  return c;
}

// ---------- scene 3: spiral vortex (energy maelstrom draining into a dark eye) ----------
vec3 sceneVortex(vec2 uv){
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  // logarithmic swirl: wind the angle by log(r) so filaments spiral tightly into the eye; rotates over time
  float swirl = a - (2.2 + u_bass*1.8)*log(r + 0.05) + u_time*0.5 + u_beat*1.2;

  // turbulent energy streaming along the swirl (co-rotates and flows inward)
  vec2 suv = vec2(cos(swirl), sin(swirl)) * pow(r, 0.8);
  float n = fbm(suv*3.0 + vec2(u_time*0.4, 0.0) + u_centroid*2.0);
  // sharp spiral filaments (ridged) broken up by the turbulence → distinct energy arms, not a smear
  float fil = pow(0.5 + 0.5*sin(swirl*3.0 + n*3.0), 3.5);

  // radial profile: dark eye/drain at the centre + fade at the rim → contrast and a real focal point
  float eye   = smoothstep(0.0, 0.16, r);
  float shell = eye * smoothstep(1.3, 0.15, r);

  vec3 c = vec3(0.0);
  c += palette(n*0.6 + 0.12*sin(swirl) + u_centroid + u_style*0.2) * (fil * (0.4 + n*0.7)) * shell;   // coloured energy filaments (sin(swirl) keeps colour continuous across the atan branch cut)
  float micro = pow(0.5 + 0.5*sin(swirl*9.0 + n*8.0 - u_time*0.7), 12.0);                           // fine strands riding the main arms
  c += micro * shell * palette(n + u_time*0.12 + 0.2) * (0.05 + u_treble*0.28);
  float ring = exp(-pow((r - 0.2)*7.0, 2.0));                                                    // hot accretion ring around the eye
  c += ring * palette(u_time*0.15 + 0.4) * (0.35 + u_bass*0.8 + u_beat*1.2);                     // ...pulsing on bass/beat
  c += pow(0.5 + 0.5*sin(swirl*3.0 + n*3.0), 10.0) * shell * palette(u_time*0.1 + 0.6) * u_treble * 0.7;   // treble sparkle on the ridges
  c += palette(u_time*0.05) * (1.0 - eye) * 0.04 * (0.5 + u_bass);                               // faint ember in the eye (not a hard black disc)
  return c * (0.55 + u_level*0.4);
}

// ---------- scene 4: audio-reactive scrolling frequency-bar terrain (raymarched heightmap) ----------
float terrH(vec2 p){ return fbm(p*0.45)*0.35 + texture(u_spec, vec2(fract(p.x*0.08), 0.5)).r*0.9 + u_bass*0.35; }
vec3 sceneTerrain(vec2 uv){
  vec3 ro = vec3(0.0, 1.9, u_time*2.0);                 // balanced flight height: enough sky, but the spectrum landscape remains the subject
  vec3 rd = normalize(vec3(uv*1.1, 1.0) + vec3(0.0, -0.14, 0.0));
  float t=0.0; bool hit=false; vec3 p=vec3(0.0);
  for(int i=0;i<120;i++){
    if(i>=u_rmSteps) break;
    p = ro + rd*t;
    float h = terrH(p.xz);
    if(p.y < h){ hit=true; break; }
    t += max(0.04, (p.y - h)*0.8);
    if(t>24.0) break;
  }
  float horizon = exp(-pow((uv.y + 0.12)*5.0, 2.0));
  vec3 col = palette(u_centroid + u_time*0.04)*(0.018 + 0.018*max(0.0, 0.5-uv.y));
  col += palette(u_time*0.025 + 0.58) * horizon * (0.025 + u_mid*0.035);   // atmospheric horizon separates sky from distant peaks
  if(hit){
    vec2 e=vec2(0.06,0.0);
    vec3 n = normalize(vec3(terrH(p.xz-e.xy)-terrH(p.xz+e.xy), 2.0*e.x, terrH(p.xz-e.yx)-terrH(p.xz+e.yx)));
    float dif = clamp(dot(n, normalize(vec3(0.3,0.8,-0.4))),0.0,1.0);
    float spec = texture(u_spec, vec2(fract(p.x*0.08), 0.5)).r;
    vec3 base = palette(terrH(p.xz)*1.5 + u_centroid + u_time*0.06);
    vec2 guv = p.xz*0.55;
    vec2 fw = max(fwidth(guv), vec2(0.001));
    vec2 gd = abs(fract(guv + 0.5) - 0.5);
    vec2 gln = 1.0 - smoothstep(vec2(0.0), fw*1.6, gd);
    float grid = max(gln.x, gln.y);                       // anti-aliased contour grid makes the moving surface legible at a glance
    col = base*(0.08+0.42*dif) + palette(u_time*0.15+0.3)*spec*0.24 + palette(u_time*0.1)*u_beat*0.12;
    col += palette(terrH(p.xz) + 0.68) * grid * (0.05 + spec*0.12);
    col *= exp(-t*0.075);                                 // enough distance fog for depth without dissolving the foreground
  }
  return col;
}

// ---------- scene 6: audio-reactive spiral galaxy ----------
// Two logarithmic spiral arms of blue-white stars wind out of a small warm core bulge, laced with
// nebula gas and a dark dust lane, set on a field of background stars. The disk is inclined (a 3/4
// tilt) and rotates rigidly with the music. Replaces the former 64-blob field.
vec3 sceneGalaxy(vec2 uv){
  vec3 col = vec3(0.0);

  // background field stars: two density octaves in screen space, static behind the disk
  for(int k=0;k<2;k++){
    float sc = 42.0 + float(k)*74.0;
    vec2 g = uv*sc; vec2 gi = floor(g), gf = fract(g)-0.5;
    float h = hash21(gi + float(k)*57.0);
    float tw = 0.5 + 0.5*sin(u_time*3.0 + h*99.0);
    col += smoothstep(0.30, 0.0, length(gf)) * step(0.965, h) * tw * (0.10 + 0.30*h) * vec3(0.72,0.8,1.0);
  }

  // disk coordinate: zoom out (leave dark margin for the star field), tilt the ellipse, then incline
  vec2 p = uv * 1.9;
  p *= rot(0.6);            // orient the ellipse's major axis
  p.y /= 0.55;              // inclination: foreshorten Y into a tilted disk
  float r = length(p);
  float ang = atan(p.y, p.x);
  // rigid rotation for animation + a gentle inner-faster differential (kept small so it winds, not rings)
  float aRot = ang + u_time*(0.12 + u_mid*0.25) + 0.35/(r + 0.4) + u_beat*0.25;

  // two-arm logarithmic spiral density, broken up by turbulent gas and carved by a dust lane
  float w    = aRot + (2.6 + u_bass*0.6)*log(r + 0.06);   // log winding → arms spiral outward
  float arm  = pow(0.5 + 0.5*cos(w*2.0), 5.0);            // two sharp grand-design arms
  float rim  = smoothstep(1.15, 0.16, r);                 // outer fade
  float gas  = fbm(vec2(cos(aRot), sin(aRot))*r*2.6 + u_time*0.05);
  float dust = fbm(vec2(cos(aRot+2.0), sin(aRot+2.0))*r*3.2 + 7.0);
  float density = arm * rim * (0.45 + 0.8*gas);
  density *= mix(1.0, 0.25, smoothstep(0.40, 0.70, dust));  // dark dust lanes

  // resolved stars riding the arms (co-rotate with the disk, concentrate on the density peaks)
  float stars = 0.0;
  vec2 sp = vec2(cos(aRot), sin(aRot))*r;
  for(int k=0;k<2;k++){
    float sc = 55.0 + float(k)*90.0;
    vec2 g = sp*sc; vec2 gi = floor(g), gf = fract(g)-0.5;
    float h = hash21(gi + float(k)*31.0);
    float tw = 0.55 + 0.45*sin(u_time*5.0 + h*70.0);
    stars += smoothstep(0.28, 0.0, length(gf)) * step(0.82, h) * tw * (0.35 + h);
  }
  stars *= arm * rim * (0.5 + 0.9*gas);

  // colours: blue-white young stars in the arms, warm golden core, dim indigo/magenta gas
  float spec   = texture(u_spec, vec2(fract(r*0.6), 0.5)).r;
  vec3 armCol  = mix(vec3(0.45,0.6,1.0), palette(0.55 + gas*0.3 + u_centroid*0.3), 0.55);
  vec3 gasCol  = palette(0.10 + gas*0.4 + u_time*0.03)*0.5;
  vec3 coreCol = mix(vec3(1.0,0.82,0.5), palette(0.06), 0.35);

  float core = exp(-r*r*40.0)*1.2 + exp(-r*6.0)*0.5;      // small bright bulge + a modest halo
  col += coreCol * core * (0.9 + u_bass*1.3);             // bass swells the core
  col += gasCol * density * (0.7 + u_treble*0.4);         // nebula gas bed
  col += armCol * density * (0.45 + spec*1.0 + u_beat*0.3);   // spectrum-lit arm light
  col += (armCol*0.5 + vec3(0.7,0.8,1.0)*0.5) * stars * (0.7 + u_treble*1.0);   // resolved stars, treble-sparkled
  col += palette(0.3 + u_time*0.02) * exp(-r*2.5) * 0.04;     // faint halo
  return col * (0.9 + u_level*0.2);
}

// ---------- scene 5: user-pasted shader (body replaced at runtime; compile errors reported in the UI) ----------
vec3 sceneUser(vec2 uv){
  // USER_SHADER_BEGIN
  vec2 p = uv * (5.0 + u_bass);
  p *= rot(u_time*0.06);
  float xWave = sin(p.x + sin(p.y*0.55 + u_time*0.5)*1.8);
  float yWave = sin(p.y + cos(p.x*0.55 - u_time*0.4)*1.8);
  float field = xWave*yWave;
  float weave = pow(1.0 - abs(field), 7.0);
  float nodes = pow(max(0.0, field), 6.0);
  return palette(field*0.22 + length(uv)*0.32 + u_time*0.035) * weave * (0.18 + u_mid*0.35)
       + palette(nodes*0.35 + 0.58) * nodes * (0.08 + u_treble*0.35);   // useful starter body — replace with any custom GLSL
  // USER_SHADER_END
}

// ---------- scene 7: cymatics / Chladni-plate standing waves ----------
// A square vibrating plate: sand collects on the nodal lines where the membrane's displacement
// crosses zero. Six standing-wave modes are superposed, each mode's amplitude read from the FFT
// (bass→treble across the modes) so the nodal figure morphs with the song's spectral content —
// a geometric, physics-flavoured field distinct from the raymarched and particle scenes.
vec3 sceneCymatics(vec2 uv){
  vec2 q = uv * 1.15 + 0.5;                       // map the field into the unit plate [0,1]^2 (slight margin)
  vec2 edg = min(q, 1.0 - q);
  float inside = smoothstep(0.0, 0.02, min(edg.x, edg.y));   // dark rim outside the plate

  float ns[6] = float[6](2.0, 3.0, 4.0, 5.0, 6.0, 8.0);      // mode index pairs (n,m); higher = finer figure
  float ms[6] = float[6](3.0, 1.0, 5.0, 2.0, 4.0, 3.0);
  float v = 0.0, amp = 0.0;
  for(int i = 0; i < 6; i++){
    float fc = (float(i) + 0.5) / 6.0;                       // this mode's spectrum sample position (low i = bass)
    float a = texture(u_spec, vec2(fc * 0.5, 0.5)).r;        // modal amplitude from the FFT magnitude
    a = 0.15 + a * a * 2.2;                                  // emphasise the loud, active modes
    float n = ns[i], m = ms[i];
    float ph = u_time * 0.15 * (1.0 + float(i) * 0.1);       // gentle per-mode drift keeps the figure alive
    v += a * (cos(n * 3.14159 * q.x + ph) * cos(m * 3.14159 * q.y)
            - cos(m * 3.14159 * q.x) * cos(n * 3.14159 * q.y - ph));
    amp += a;
  }
  v /= max(0.5, amp);                                         // normalise → stable line width across energy

  float aa = max(fwidth(v), 0.0015);                          // screen-space AA width for crisp nodal lines
  float node = smoothstep(aa * 4.0, 0.0, abs(v));            // visible sand band where displacement ≈ 0
  float halo = smoothstep(aa * 11.0, 0.0, abs(v));           // soft deposited-sand halo supports the fine line
  node *= 0.6 + 0.4 * noise(q * 220.0 + u_time * 0.2);        // granular "sand" texture along the lines

  float plateGrain = noise(q*95.0) * 0.6 + noise(q*210.0) * 0.4;
  vec3 col = palette(0.62 + q.y*0.10) * inside * (0.012 + plateGrain*0.018);   // dark, subtly textured metal plate
  vec3 sand = palette(0.15 + v * 0.25 + u_centroid * 0.4 + u_style * 0.15);
  col += sand * halo * 0.18;
  col += sand * node * (0.88 + u_beat * 0.7 + u_treble * 0.5);
  float anti = smoothstep(0.16, 0.70, abs(v));                // moving-membrane shimmer in the antinodes
  col += palette(u_time * 0.05 + 0.6) * anti * (0.025 + u_bass * 0.055);
  float rim = smoothstep(0.045, 0.006, min(edg.x, edg.y)) * inside;
  col += palette(0.82 + u_time*0.02) * rim * 0.16;            // plate edge anchors the composition
  col *= inside;
  return col * (1.0 + u_level * 0.35);
}

// ---------- scene 8: layered aurora curtains ----------
vec3 sceneAurora(vec2 uv){
  vec3 col=vec3(0.002,0.006,0.022);
  col+=palette(0.62+uv.y*0.08+u_key*0.0833)*max(0.0,0.045-uv.y*0.018);

  // Sparse stars stay behind the translucent curtains.
  vec2 sg=uv*vec2(92.0,58.0), si=floor(sg), sf=fract(sg)-0.5;
  float sh=hash21(si), twinkle=0.55+0.45*sin(u_time*2.5+sh*80.0);
  col+=vec3(0.65,0.75,1.0)*(1.0-smoothstep(0.0,0.18,length(sf)))*step(0.982,sh)*twinkle*0.55;

  for(int i=0;i<4;i++){
    float fi=float(i), depth=fi/3.0;
    float x=uv.x*(1.05+depth*0.24)+fi*4.7;
    float n=gradFbm(vec2(x*0.72+u_time*(0.035+fi*0.009),fi*6.3));
    float crest=0.12+depth*0.10+(n-0.52)*0.34+sin(x*1.55+u_time*(0.16+u_mid*0.14))*0.045;
    float below=max(0.0,crest-uv.y);
    float under=1.0-smoothstep(crest,crest+0.025,uv.y);
    float tail=under*smoothstep(-0.58,crest,uv.y)*exp(-below*(3.2+depth*1.8));
    float folds=pow(0.5+0.5*sin(x*(13.0+fi*1.7)+n*7.0-u_time*(0.45+fi*0.08)),6.0);
    float edge=1.0-smoothstep(0.0,0.035+depth*0.012,abs(uv.y-crest));
    float curtain=(tail*(0.10+folds*0.72)+edge*0.38)*(1.0-depth*0.13);
    vec3 hue=palette(0.18+depth*0.19+n*0.13+u_centroid*0.35);
    col+=hue*curtain*(0.22+u_bass*0.36+u_mid*0.18);
    col+=vec3(0.35,0.65,1.0)*folds*tail*u_treble*0.10;
  }
  float horizon=1.0-smoothstep(0.0,0.22,abs(uv.y+0.47));
  col+=palette(0.68+u_time*0.02)*horizon*(0.012+u_bass*0.025);
  return col*(0.92+u_level*0.25);
}

// ---------- scene 9: gravitational lens / event horizon ----------
vec3 sceneEventHorizon(vec2 uv){
  vec2 p=uv;
  float r=max(length(p),1e-4), ang=atan(p.y,p.x);
  float hole=0.155+u_bass*0.035;
  vec3 col=vec3(0.0);

  // Warp the background star coordinates around the mass to suggest gravitational lensing.
  vec2 lp=p*(1.0+0.075/(r*r+0.018));
  vec2 sg=lp*74.0, si=floor(sg), sf=fract(sg)-0.5;
  float sh=hash21(si), star=(1.0-smoothstep(0.0,0.16,length(sf)))*step(0.974,sh);
  col+=vec3(0.65,0.76,1.0)*star*(0.18+0.72*sh);

  // Thin inclined accretion disk: turbulent hot bands, a brighter approaching side, and dark gaps.
  vec2 dq=vec2(p.x,p.y*4.1);
  float dr=length(dq), bend=0.095/(r+0.055);
  float disk=smoothstep(0.20,0.27,dr)*(1.0-smoothstep(0.72,0.88,dr));
  float bands=pow(0.5+0.5*sin(dr*38.0-ang*2.0-u_time*(1.0+u_mid*0.6)+bend*4.0),3.0);
  float turbulence=gradNoise(vec2(ang*2.4,dr*8.0-u_time*0.35));
  disk*=0.22+bands*0.62+turbulence*0.22;
  float doppler=mix(0.42,1.45,smoothstep(-0.58,0.58,p.x));
  vec3 diskCol=mix(vec3(1.0,0.24,0.05),palette(dr*0.8+u_time*0.04+0.08),0.48);
  col+=diskCol*disk*doppler*(0.45+u_bass*0.75+u_beat*0.35);

  float jet=exp(-abs(p.x)*30.0)*smoothstep(hole+0.045,hole+0.16,abs(p.y))*(1.0-smoothstep(0.55,0.82,abs(p.y)));
  col+=palette(0.58+u_time*0.03)*jet*(0.025+u_treble*0.08);
  col*=smoothstep(hole,hole+0.014,r);                          // absolute black event-horizon shadow
  float photon=1.0-smoothstep(0.0,0.018,abs(r-(hole+0.032))); // sharp photon ring survives the shadow mask
  col+=mix(vec3(1.0,0.55,0.16),palette(0.72),0.35)*photon*(0.48+u_bass*0.75+u_beat*0.55);
  float halo=exp(-pow((r-hole-0.055)*7.5,2.0));
  col+=palette(0.76+ang*0.03)*halo*0.025;
  return col;
}

// ---------- scene 10: audio-reactive crystalline Voronoi lattice ----------
vec3 sceneCrystal(vec2 uv){
  vec2 p=uv*(5.1+u_bass*1.1);
  p*=rot(0.08*sin(u_time*0.25)+u_mid*0.08);
  vec2 warp=vec2(gradNoise(p*0.22+u_time*0.04),gradNoise(p*0.22+vec2(7.1,2.3)-u_time*0.035))-0.5;
  p+=warp*(0.38+u_mid*0.28);
  float pixel=max(fwidth(p.x),fwidth(p.y));                    // derivative from continuous p, before cell discontinuities
  vec2 v=voronoi2(p);
  float edge=1.0-smoothstep(pixel*0.55,pixel*1.9,v.y);
  float inner=1.0-smoothstep(0.06,0.48,v.x);
  float facet=1.0-smoothstep(0.18,0.72,v.x);
  float angle=atan(uv.y,uv.x)/6.28318+0.5;
  float spec=texture(u_spec,vec2(fract(angle),0.5)).r;
  float pulse=0.5+0.5*cos(length(uv)*18.0-u_time*1.2-u_beatPhase*6.28318);
  vec3 col=palette(v.x*0.42+u_centroid*0.55+u_time*0.025)*facet*0.10;
  col+=palette(angle+u_time*0.045+0.18)*edge*(0.42+spec*0.76+u_beat*0.34);
  col+=palette(v.x+0.62)*inner*pow(pulse,5.0)*(0.06+u_treble*0.20);
  col+=vec3(0.5,0.72,1.0)*edge*inner*u_hat*0.14;
  return col*(0.88+u_level*0.30);
}

float crispMode(float id){
  float galaxy=1.0-step(0.5,abs(id-6.0));
  float cymatics=1.0-step(0.5,abs(id-7.0));
  float horizon=1.0-step(0.5,abs(id-9.0));
  float crystal=1.0-step(0.5,abs(id-10.0));
  return max(max(galaxy,cymatics),max(horizon,crystal));
}

vec3 sceneById(float id, vec2 uv){
  if(id < 0.5)      return sceneFractal(uv);
  else if(id < 1.5) return sceneTunnel(uv);
  else if(id < 2.5) return scenePlasma(uv);
  else if(id < 3.5) return sceneVortex(uv);
  else if(id < 4.5) return sceneTerrain(uv);
  else if(id < 5.5) return sceneUser(uv);
  else if(id < 6.5) return sceneGalaxy(uv);
  else if(id < 7.5) return sceneCymatics(uv);
  else if(id < 8.5) return sceneAurora(uv);
  else if(id < 9.5) return sceneEventHorizon(uv);
  else              return sceneCrystal(uv);
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5*u_res) / u_res.y;
  uv.x += u_stereoBalance * 0.03;   // stereo balance sways the whole field toward the louder channel

  // crossfade between two scenes; only the second is evaluated during a transition
  vec3 colA = sceneById(u_modeA, uv);
  vec3 col  = (u_blend <= 0.001) ? colA : mix(colA, sceneById(u_modeB, uv), u_blend);

  // the beat accents below are added across the WHOLE frame, which strobes dark backgrounds (terrain
  // sky, galaxy/tunnel/vortex space). Gate them by local scene brightness so only lit content reacts —
  // fully-lit scenes (plasma/fractal) keep their full-frame breathe since their luminance stays high.
  float accentMask = smoothstep(0.06, 0.30, dot(col, vec3(0.333)));
  // Crisp scenes heavily damp feedback so stars, nodal lines, photon rings, and crystal edges stay sharp.
  float crispOn = (u_blend <= 0.001) ? crispMode(u_modeA)
                 : max(crispMode(u_modeA) * (1.0 - u_blend), crispMode(u_modeB) * u_blend);

  // snare / hat onset accents (spectral-flux onsets) for richer reactivity
  col += palette(u_time*0.15 + 0.2) * u_snare * 0.10 * accentMask;
  col += palette(u_time*0.35 + 0.6) * u_hat   * 0.06 * accentMask;

  // beat-phase downbeat accent: a bar-length phase that anticipates (phase→1) and pulses on (phase→0)
  // the downbeat, so the field breathes with the grid even between detected onsets.
  float _db = 1.0 - smoothstep(0.0, 0.14, min(u_beatPhase, 1.0 - u_beatPhase));
  col += palette(u_time*0.12 + 0.7 + u_key*0.0833) * _db * (0.04 + u_bass*0.12 + u_beat*0.08) * (1.0 - 0.8*u_reducedMotion) * accentMask;

  // song-structure auto-intensity: a gentle exposure lift with the arrangement energy + a brief
  // flash on a detected drop (both zero unless the drop-detector is on; flash gated so dark
  // backgrounds don't strobe). The scene cut itself is fired in main.js on the drop edge.
  col *= 1.0 + u_intensity*0.15;
  col += palette(u_time*0.2 + 0.35) * u_drop * (0.10 + u_bass*0.12) * accentMask;

  // circular FFT spectrum ring overlay
  if(u_specOn > 0.5){
    float r = length(uv);
    float ang = atan(uv.y, uv.x);
    float af = ang/6.28318 + 0.5;
    float v = texture(u_spec, vec2(af, 0.5)).r;
    float inner = 0.62;
    float barLen = 0.40*v + 0.015;
    float d = r - inner;
    float edge = smoothstep(0.0,0.012,d) * (1.0 - smoothstep(barLen-0.04, barLen, d));
    col += palette(af*2.0 + u_time*0.1) * edge * (0.7 + v*2.2);
    col += palette(af + u_time*0.05) * smoothstep(0.007,0.0,abs(d)) * 0.7; // base ring
  }

  // feedback trails (phosphor persistence + swirl); damped under reduced-motion
  float rm = u_reducedMotion;
  // crispOn (computed above) also damps the trail + swirl heavily for detail-sensitive scenes.
  vec2 c = gl_FragCoord.xy / u_res - 0.5;
  float zoom = 1.0 - (0.0035 + u_bass*0.012);
  float a = (u_swirl + u_beat*0.02 + u_mid*0.01) * (1.0 - 0.85*rm) * mix(1.0, 0.12, crispOn);
  c *= rot(a) * zoom;
  float decay = mix(u_feedback - u_beat*0.05, 0.15, rm) * mix(1.0, 0.30, crispOn);
  // stereo width splits the phosphor trail horizontally per channel — the trail literally widens
  // with the stereo image (0 offset when stereo reactivity is off → identical to before)
  float sw = u_stereoWidth * 0.004;
  vec3 trail = vec3(texture(u_prev, c + 0.5 + vec2(sw, 0.0)).r, texture(u_prev, c + 0.5).g, texture(u_prev, c + 0.5 - vec2(sw, 0.0)).b) * decay;
  col = max(col, trail);
  col += trail * u_glow * (1.0 - rm);

  frag = vec4(col, 1.0);
}
