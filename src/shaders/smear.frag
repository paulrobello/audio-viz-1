#version 300 es
precision highp float;
out vec4 frag;
uniform sampler2D u_cur;    // this frame's freshly-rendered scene
uniform sampler2D u_prev;   // the running long-exposure accumulation
uniform float u_k;          // fraction of the accumulation to retain (0 = off, →1 = long smear)
uniform vec2 u_res;
// Linear temporal accumulation — a smooth long-exposure trail, distinct from the scene pass's
// max-blend phosphor feedback (which is nonlinear and grabbier). u_k is attenuated on beats by
// the caller so transients stay crisp while slow passages smear.
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec3 cur = texture(u_cur, uv).rgb;
  vec3 prev = texture(u_prev, uv).rgb;
  frag = vec4(mix(cur, prev, u_k), 1.0);
}
