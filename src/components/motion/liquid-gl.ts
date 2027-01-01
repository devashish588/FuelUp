/** How many points describe the surface. Packed four to a vec4 for the shader. */
export const COLUMNS = 72;
export const MAX_BUBBLES = 18;

export interface Bubble { x: number; y: number; r: number; v: number; sway: number }
export interface LiquidFrame { width: number; tall: number; top: number; height: Float32Array; time: number; color: [number, number, number]; bubbles: Bubble[] }

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

// Juice in a glass, seen from slightly above: you see the top of the liquid as well
// as its front, light is absorbed with depth, and ripples focus it into moving bands.
const FRAGMENT = `
precision highp float;
uniform vec2 uSize; uniform float uScale; uniform float uTop; uniform float uTime; uniform vec3 uColor;
uniform vec4 uSurface[${COLUMNS / 4}]; uniform vec4 uBubble[${MAX_BUBBLES}];
float at(int i) {
  for (int k = 0; k < ${COLUMNS / 4}; k++) {
    if (k == i / 4) { vec4 v = uSurface[k]; int r = i - k * 4; return r == 0 ? v.x : r == 1 ? v.y : r == 2 ? v.z : v.w; }
  }
  return 0.;
}
float surface(float x) {
  float f = clamp(x, 0., 1.) * ${COLUMNS - 1}.; int i = int(floor(f)); float t = fract(f);
  int j = i < ${COLUMNS - 1} ? i + 1 : i;
  return mix(at(i), at(j), t * t * (3. - 2. * t));
}
float band(vec2 q) {
  // Slow, soft-edged folds of light, not lines.
  for (int i = 0; i < 3; i++) { float n = float(i); q += vec2(sin(q.y * .9 + uTime * .45 + n * 2.1), cos(q.x * .8 - uTime * .35 + n * 1.3)) * .55; }
  float v = .5 + .5 * sin(q.x * 1.4 + q.y * .7);
  return v * v * v;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  float x = p.x / uSize.x, u = x * 2. - 1.;
  float front = uTop + surface(x);
  float back = uTop - 13. * sqrt(max(0., 1. - u * u * .8)) + surface(1. - x) * .55;
  back = min(back, front - 1.);
  float cover = smoothstep(back - .7, back + .7, p.y);
  if (cover <= 0.) { gl_FragColor = vec4(0.); return; }

  vec3 bright = mix(uColor, vec3(1., .86, .74), .22), deep = uColor * vec3(.93, .78, .86);
  vec3 c;
  if (p.y < front) {
    float t = (p.y - back) / max(1., front - back);
    float slope = clamp(surface(1. - x - .02) - surface(1. - x + .02), -4., 4.);
    c = mix(bright * 1.04, mix(bright, vec3(1.), .34), t) + slope * .025;
  } else {
    float d = (p.y - front);
    float absorb = 1. - exp(-d / uSize.y * 2.1);
    c = mix(bright, deep, absorb);
    vec2 q = vec2(p.x, d) * .021;
    c += vec3(1., .82, .7) * band(q + vec2(surface(x) * .03, 0.)) * .15 * exp(-d / uSize.y * 2.2);
    c += vec3(1., .9, .82) * exp(-d * .55) * .5;                       // the lit rim where liquid meets glass
    c -= vec3(.10, .09, .08) * exp(-abs(d - 5.) * .5) * .5;            // and the thin shade under it
    c *= 1. - .13 * pow(abs(u), 7.);                                   // it thickens towards the sides
    for (int i = 0; i < ${MAX_BUBBLES}; i++) {
      vec4 b = uBubble[i];
      if (b.z <= 0.) continue;
      vec2 o = (p - b.xy) / b.z; float r = length(o);
      if (r > 1.2) continue;
      float shell = smoothstep(1.12, .98, r);
      float rim = smoothstep(.55, .98, r) * shell;
      c = mix(c, c * .9 + vec3(.06), shell * .6);
      c += vec3(1., .93, .88) * rim * (.24 + .4 * max(0., dot(normalize(o + 1e-4), vec2(-.6, -.8))));
      c += vec3(1.) * smoothstep(.3, .05, length(o - vec2(-.38, -.42))) * .8;
    }
  }
  gl_FragColor = vec4(clamp(c, 0., 1.) * cover, cover);
}`;

/** Returns a painter, or null where WebGL isn't available. */
export function createLiquid(canvas: HTMLCanvasElement): { paint: (f: LiquidFrame, scale: number) => void; dispose: () => void } | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const where = { size: at('uSize'), scale: at('uScale'), top: at('uTop'), time: at('uTime'), color: at('uColor'), surface: at('uSurface'), bubble: at('uBubble') };
  const packed = new Float32Array(MAX_BUBBLES * 4);
  return {
    paint(f, scale) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(where.size, f.width, f.tall);
      gl.uniform1f(where.scale, scale);
      gl.uniform1f(where.top, f.top);
      gl.uniform1f(where.time, f.time);
      gl.uniform3f(where.color, ...f.color);
      gl.uniform4fv(where.surface, f.height);
      packed.fill(0);
      f.bubbles.slice(0, MAX_BUBBLES).forEach((b, i) => packed.set([b.x, b.y, b.r, 0], i * 4));
      gl.uniform4fv(where.bubble, packed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
