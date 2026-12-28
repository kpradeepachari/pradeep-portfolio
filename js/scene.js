import * as THREE from "../vendor/three.module.min.js";
import { makeShapes, flow, edgePoint, hand } from "./shapes.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const canvas = document.querySelector("#scene");
const sections = [...document.querySelectorAll("main > section")];
const root = document.documentElement;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
const group = new THREE.Group();
scene.add(group);

const COUNT = innerWidth < 900 ? 8000 : 14000;
const shapes = makeShapes(COUNT);

// ---------- The point cloud ----------
const geometry = new THREE.BufferGeometry();
const attribute = (name, size) => {
  const a = new THREE.BufferAttribute(new Float32Array(COUNT * size), size);
  geometry.setAttribute(name, a);
  return a;
};
const position = attribute("position", 3), target = attribute("target", 3);
const colorA = attribute("colorA", 3), colorB = attribute("colorB", 3), chance = attribute("chance", 1);
for (let i = 0; i < COUNT; i++) chance.array[i] = Math.random();

const uniforms = {
  uMix: { value: 0 }, uTime: { value: 0 }, uSize: { value: 1 }, uIntro: { value: calm.matches ? 1 : 0 },
  uPointer: { value: new THREE.Vector2(9, 9) }, uAspect: { value: 1 }, uDrift: { value: calm.matches ? 0 : 1 },
};
const material = new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec3 target, colorA, colorB; attribute float chance;
    uniform float uMix, uTime, uSize, uIntro, uAspect, uDrift; uniform vec2 uPointer;
    varying vec3 vColor; varying float vFade;
    void main() {
      // Each point leaves at its own moment, so shapes dissolve instead of sliding
      float t = smoothstep(0.0, 1.0, clamp(uMix * 1.6 - chance * 0.6, 0.0, 1.0));
      vec3 p = mix(position, target, t);
      float air = sin(3.14159 * t);
      float a = chance * 40.0;
      p += air * 0.75 * vec3(sin(a + p.y * 2.0), cos(a * 1.3 + p.x * 2.0), sin(a * 0.7 + p.z * 2.0));
      p += uDrift * 0.012 * vec3(sin(uTime + a), cos(uTime * 1.2 + a * 2.0), sin(uTime * 0.8 + a * 3.0));
      p *= mix(2.6 + chance * 2.0, 1.0, uIntro);
      vec4 view = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * view;
      // Points step aside for the cursor
      vec2 away = (clip.xy / clip.w - uPointer) * vec2(uAspect, 1.0);
      float push = smoothstep(0.24, 0.0, length(away)) * 0.07;
      clip.xy += normalize(away + 0.0001) / vec2(uAspect, 1.0) * push * clip.w;
      gl_Position = clip;
      gl_PointSize = uSize * (0.75 + chance * 0.5) / -view.z;
      vColor = mix(colorA, colorB, t);
      vFade = mix(1.0, 0.5, smoothstep(-1.8, 2.0, -(view.z - modelViewMatrix[3].z))) * uIntro;
    }`,
  fragmentShader: `
    varying vec3 vColor; varying float vFade;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4(vColor, smoothstep(0.5, 0.32, d) * vFade);
    }`,
});
const cloud = new THREE.Points(geometry, material);
cloud.frustumCulled = false;
group.add(cloud);

let loaded = "";
function load(a, b) {
  if (loaded === `${a}-${b}`) return;
  loaded = `${a}-${b}`;
  for (const [attr, data] of [[position, shapes[a].pos], [target, shapes[b].pos], [colorA, shapes[a].col], [colorB, shapes[b].col]]) {
    attr.array.set(data);
    attr.needsUpdate = true;
  }
}

// ---------- Overlays: lines and bright markers that belong to one section ----------
function overlay(maxPoints, color, size, lines) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(maxPoints * 3), 3));
  g.setDrawRange(0, 0);
  const options = { color, transparent: true, opacity: 0, depthWrite: false };
  const object = lines
    ? new THREE.LineSegments(g, new THREE.LineBasicMaterial(options))
    : new THREE.Points(g, new THREE.PointsMaterial({ ...options, size, map: dot }));
  object.frustumCulled = false;
  group.add(object);
  return {
    object,
    set(list) {
      list.forEach((p, i) => g.attributes.position.array.set(p, i * 3));
      g.attributes.position.needsUpdate = true;
      g.setDrawRange(0, list.length);
    },
  };
}
const dot = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.arc(32, 32, 28, 0, 7);
  x.fill();
  return new THREE.CanvasTexture(c);
})();

const queryLines = overlay(20, "#ffffff", 0, true), queryDots = overlay(11, "#ffffff", 0.24);
const pulses = overlay(80, "#ffffff", 0.24);
const bones = overlay(42, "#ffffff", 0, true), joints = overlay(21, "#ffffff", 0.3);
bones.set(hand.bones.flat().map((i) => hand.joints[i]));
joints.set(hand.joints);

// Retrieval: a query lands on a point and links to its nearest neighbours.
let hits = [], queryAt = -9;
function runQuery(now) {
  const p = shapes[0].pos, q = Math.floor(Math.random() * COUNT) * 3, near = [];
  for (let i = 0; i < p.length; i += 3) {
    const d = (p[i] - p[q]) ** 2 + (p[i + 1] - p[q + 1]) ** 2 + (p[i + 2] - p[q + 2]) ** 2;
    if (d > 0.02 && d < 0.6) near.push([d, i]);
  }
  near.sort((a, b) => a[0] - b[0]);
  const step = Math.max(1, Math.floor(Math.min(near.length, 150) / 10));
  const at = (i) => [p[i], p[i + 1], p[i + 2]];
  hits = [at(q), ...Array.from({ length: 10 }, (_, k) => near[k * step]).filter(Boolean).map(([, i]) => at(i))];
  queryAt = now;
}

// DevAssist: the route a question takes through the workflow.
const routes = {
  docs: [["ask", "docs"], ["docs", "llm"], ["llm", "answer"]],
  both: [["ask", "docs"], ["ask", "web"], ["docs", "llm"], ["web", "llm"], ["llm", "answer"]],
  none: [["ask", "llm"], ["llm", "answer"]],
};
let route = "docs";
export function setRoute(name) {
  route = name;
  const used = new Set(routes[name].flat());
  for (const l of labels) if (l.k) l.el.classList.toggle("off", !used.has(l.k));
}

// ---------- Labels ----------
const layer = document.querySelector("#labels");
const labels = shapes.flatMap((s, index) => (s.labels ?? []).map((l) => {
  const el = document.createElement("span");
  el.textContent = l.t;
  layer.append(el);
  return { ...l, el, index, v: new THREE.Vector3() };
}));
setRoute(route);

// ---------- Layout and input ----------
let W = 1, H = 1, tops = [], pointSize = 1;
function resize() {
  W = innerWidth;
  H = canvas.clientHeight;
  const wide = W >= 900, tan = Math.tan((camera.fov * Math.PI) / 360);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  // The shape gets the right side on wide screens and the top half on narrow ones
  const regionW = wide ? 0.54 * W : W * 0.94, regionH = wide ? H * 0.86 : H * 0.46;
  camera.position.z = Math.max((2.6 * H) / (tan * regionW), (2.4 * H) / (tan * regionH));
  camera.setViewOffset(W, H, wide ? -0.225 * W : 0, wide ? -0.02 * H : 0.21 * H, W, H);
  uniforms.uAspect.value = W / H;
  pointSize = renderer.getPixelRatio() * camera.position.z * Math.min(regionW, regionH) * 0.0074 * Math.sqrt(9000 / COUNT);
  tops = sections.map((s) => s.offsetTop);
}
new ResizeObserver(resize).observe(document.body);
resize();

const pointer = { x: 0, y: 0 };
addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  pointer.x = (e.clientX / W) * 2 - 1;
  pointer.y = 1 - (e.clientY / H) * 2;
  uniforms.uPointer.value.set(pointer.x, pointer.y);
}, { passive: true });
document.addEventListener("pointerleave", () => uniforms.uPointer.value.set(9, 9));

const grounds = shapes.map((s) => new THREE.Color().setStyle(s.ground, THREE.LinearSRGBColorSpace));
const ground = new THREE.Color();

// ---------- Frame ----------
const start = performance.now();
let last = start, time = 0, lookX = 0, lookY = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  // The morph runs while the next section rises through the middle of the screen
  let from = 0;
  while (from < tops.length - 1 && scrollY > tops[from + 1] - H * 0.12) from++;
  const to = Math.min(from + 1, shapes.length - 1);
  let mix = to === from ? 0 : clamp((scrollY - (tops[to] - H * 0.85)) / (H * 0.73));
  if (calm.matches) mix = Math.round(mix);
  load(from, to);
  uniforms.uMix.value = mix;
  uniforms.uTime.value = time;
  uniforms.uIntro.value = calm.matches ? 1 : ease(clamp((now - start) / 1600));

  const m = ease(mix), A = shapes[from], B = shapes[to];
  const blend = (key, fallback = 0) => (A[key] ?? fallback) * (1 - m) + (B[key] ?? fallback) * m;
  ground.copy(grounds[from]).lerp(grounds[to], m);
  root.style.setProperty("--ground", `rgb(${[ground.r, ground.g, ground.b].map((v) => Math.round(v * 255)).join(" ")})`);

  const angle = (s) => (calm.matches ? 0 : s.spin ? (time * s.spin) % (Math.PI * 2) : Math.sin(time * 0.45) * (s.sway ?? 0));
  let turn = angle(B) - angle(A);
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  if (!calm.matches) {
    lookX += (pointer.x * 0.22 - lookX) * 0.06;
    lookY += (-pointer.y * 0.12 - lookY) * 0.06;
  }
  group.rotation.set(blend("tilt") + lookY, angle(A) + turn * m + lookX, 0);
  uniforms.uSize.value = pointSize * blend("size", 1);

  const show = (index) => (index === from ? clamp(1 - mix * 3.5) : index === to ? clamp(mix * 3.5 - 2.5) : 0) * uniforms.uIntro.value;

  const q = show(0);
  if (q > 0) {
    if (calm.matches ? !hits.length : time - queryAt > 3.4) runQuery(time);
    const age = calm.matches ? 1.5 : time - queryAt, grow = ease(clamp(age / 0.7)), fade = clamp((3.3 - age) / 0.6);
    const [o, ...rest] = hits, tips = rest.map((p) => p.map((v, i) => o[i] + (v - o[i]) * grow));
    queryLines.set(tips.flatMap((p) => [o, p]));
    queryDots.set([o, ...tips]);
    queryLines.object.material.opacity = q * fade * 0.75;
    queryDots.object.material.opacity = q * fade;
  }
  const w = show(3);
  if (w > 0) {
    const path = routes[route];
    pulses.set(Array.from({ length: 70 }, (_, i) => edgePoint(path[i % path.length], (i / 70 + time * 0.35 + (i % path.length) * 0.21) % 1)));
  }
  pulses.object.material.opacity = w;
  bones.object.material.opacity = show(5) * 0.7;
  joints.object.material.opacity = show(5);
  for (const o of [queryLines, queryDots]) if (!q) o.object.material.opacity = 0;
  for (const o of [queryLines, queryDots, pulses, bones, joints]) o.object.visible = o.object.material.opacity > 0.01;

  group.updateMatrixWorld();
  camera.updateMatrixWorld();
  for (const l of labels) {
    const s = show(l.index);
    if (s <= 0.01) { l.el.style.opacity = 0; continue; }
    l.v.set(...l.p).applyMatrix4(group.matrixWorld);
    const depth = l.back ? clamp((l.v.z + 1.1) / 1.6) : 1;
    l.v.project(camera);
    l.el.style.opacity = s * depth;
    l.el.style.transform = `translate(${((l.v.x + 1) / 2) * W}px, ${((1 - l.v.y) / 2) * H}px) translate(-50%, -50%)`;
  }
  renderer.render(scene, camera);
}
root.classList.add("live");
// The layout just changed, so go back to the section in the address
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
requestAnimationFrame(frame);
