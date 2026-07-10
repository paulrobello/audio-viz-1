#version 300 es
precision highp float;
out vec4 frag;
uniform sampler2D u_tex;
uniform sampler2D u_bloom;
uniform vec2 u_res;
uniform float u_bloomAmt;
uniform float u_vig, u_ca, u_grain, u_beat, u_time;   // optional post-FX (vignette / chromatic aberration / film grain), beat-reactive
uniform float u_kaleido;   // N-fold kaleidoscope segments (0 = off) — mirror symmetry applied to ANY scene
uniform highp sampler3D u_lut;   // custom color-grade LUT (identity when none loaded)
uniform float u_lutOn, u_lutAmt;   // LUT enable + blend amount
vec3 tonemap(vec3 x){ return (x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14); }   // ACES-approx curve (unclamped; hue handled in main)
float hash21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
// N-fold mirror fold of the sampling UV about the frame centre (aspect-corrected so wedges stay
// symmetric), slowly rotating and kicked on the beat → instant mandala output from any scene.
vec2 kaleido(vec2 uv){
  float asp = u_res.x/u_res.y;
  vec2 p = (uv - 0.5) * vec2(asp, 1.0);
  float ang = atan(p.y, p.x), rad = length(p);
  float seg = 6.28318 / u_kaleido;
  float rot = u_time*0.05 + u_beat*0.35;                // slow drift + beat kick
  ang = abs(mod(ang - rot, seg) - seg*0.5) + rot;       // mirror within each wedge
  return vec2(cos(ang), sin(ang)) * rad / vec2(asp, 1.0) + 0.5;
}
void main(){
  vec2 suv = gl_FragCoord.xy/u_res;                      // screen-space UV (vignette + grain stay screen-space)
  vec2 uv = (u_kaleido > 0.5) ? clamp(kaleido(suv), 0.0, 1.0) : suv;   // kaleidoscope-folded sampling UV
  vec2 d = uv-0.5; float r = length(d);
  // chromatic aberration: shift R/B outward, scaled by radius and the beat (applied before tonemap)
  float ca = u_ca*(0.4+0.6*u_beat)*r*0.06;
  vec2 dir = d/max(r,1e-4);
  vec3 c = vec3(texture(u_tex, uv+dir*ca).r, texture(u_tex, uv).g, texture(u_tex, uv-dir*ca).b);
  c += texture(u_bloom, uv).rgb * u_bloomAmt;   // add blurred bright-pass before tonemap
  c *= 0.85;                                     // exposure: pull the whole image down so bright peaks don't slam to white
  // hue-preserving tonemap: the per-channel ACES curve washes saturated highlights toward white,
  // so blend it with a luminance-scaled version that keeps the colour's hue at high brightness.
  vec3 perCh = tonemap(c);
  float l = dot(c, vec3(0.2126,0.7152,0.0722));
  vec3 hue = c * (tonemap(vec3(l)).x / max(l, 1e-4));
  c = clamp(mix(perCh, hue, 0.65), 0.0, 1.0);   // favour hue-preserving highlights, keep a per-channel safety net
  c = pow(c, vec3(0.4545));
  if(u_lutOn > 0.5){ vec3 g = texture(u_lut, clamp(c, 0.0, 1.0)).rgb; c = mix(c, g, u_lutAmt); }   // custom LUT color grade
  float rs = length(suv-0.5);   // screen-space vignette radius (independent of the kaleidoscope fold)
  c *= mix(0.78, 1.0, smoothstep(1.15, 0.35, rs));   // existing subtle base vignette
  c *= mix(1.0, 0.2, u_vig*(0.7+0.3*u_beat)*smoothstep(0.25, 0.85, rs));   // optional beat-reactive vignette
  c += (hash21(floor(gl_FragCoord.xy) + u_time*60.0)-0.5)*u_grain*0.15;   // animated film grain
  frag = vec4(c, 1.0);
}
