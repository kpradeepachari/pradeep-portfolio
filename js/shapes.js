// Every shape fills the same number of points, so the cloud can morph between them.
// Shapes sit inside a radius of about 2.3 units around the origin, with y up.
import { data as portraitData, aspect } from "./portrait.js";

// Seeded random numbers keep the scene identical on every visit.
let seed = 7;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const range = (a, b) => a + (b - a) * rand();
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(6.2832 * rand());
const pick = (list) => list[Math.floor(rand() * list.length)];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const onSphere = (r = 1) => {
  const y = range(-1, 1), a = range(0, 6.2832), s = Math.sqrt(1 - y * y);
  return [r * s * Math.cos(a), r * y, r * s * Math.sin(a)];
};

function build(n, sample) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const { p, c } = sample(i);
    pos.set(p, i * 3);
    col.set(c, i * 3);
  }
  return { pos, col };
}

// 1. Embedding space: clusters of related text.
function space(n) {
  const colors = ["#ff7a59", "#ffd9a8", "#8fb8ff", "#f4efe6", "#ff9fb0"].map(rgb);
  const clusters = Array.from({ length: 13 }, (_, i) => {
    const d = onSphere(range(0.9, 1.9));
    return { at: [d[0] * 1.1, d[1] * 0.95, d[2]], size: range(0.13, 0.34), c: colors[i % 5] };
  });
  return build(n, () => {
    if (rand() < 0.24) return { p: onSphere(2.35 * Math.cbrt(rand())), c: [0.42, 0.46, 0.68] };
    const k = pick(clusters);
    return { p: k.at.map((v) => v + gauss() * k.size), c: k.c };
  });
}

// 2. Portrait, with a little depth taken from brightness.
function portrait(n) {
  const raw = Uint8Array.from(atob(portraitData), (ch) => ch.charCodeAt(0));
  const total = raw.length / 7;
  return build(n, (i) => {
    const o = (i % total) * 7;
    const u = (raw[o] + raw[o + 1] * 256) / 65535, v = (raw[o + 2] + raw[o + 3] * 256) / 65535;
    const c = [raw[o + 4] / 255, raw[o + 5] / 255, raw[o + 6] / 255];
    const light = (c[0] + c[1] + c[2]) / 3;
    const h = 4.5;
    return {
      p: [(u - 0.5) * h * aspect, (0.5 - v) * h, light * 0.45 - 0.2],
      // True colours, except that near-black hair and cloth are lifted off the dark ground
      c: c.map((q, k) => q + Math.max(0, 1 - light / 0.3) * [0.24, 0.2, 0.26][k]),
    };
  });
}

// 3. Dubai: Burj Khalifa, Burj Al Arab and a generated skyline by the water.
function skyline(n) {
  const base = -1.75;
  const sand = rgb("#ffd2a1"), lit = rgb("#fff3dc"), warm = rgb("#ff8a5c"), sea = rgb("#c4636a");
  const towers = Array.from({ length: 34 }, () => {
    let x = range(-2.4, 2.4);
    const z = range(-1.3, 0.7);
    if (Math.abs(x) < 0.42) x += x < 0 ? -0.45 : 0.45;
    return { x, z, w: range(0.1, 0.19), d: range(0.1, 0.19), h: range(0.35, 1.75) * (1 - Math.abs(x) * 0.16) };
  }).filter((t) => !(t.x < -1.2 && t.z > 0));
  return build(n, () => {
    const r = rand();
    if (r < 0.24) {
      // Burj Khalifa: three lobes that step inwards as they rise, then the spire
      const t = Math.pow(rand(), 1.15), y = t * 3.95;
      if (t > 0.86) return { p: [gauss() * 0.012, base + y, gauss() * 0.012], c: lit };
      const lobe = Math.floor(rand() * 3), step = Math.floor((t * 24 + lobe) / 3) / 8;
      const reach = 0.4 * Math.pow(1 - Math.min(step, 0.96), 0.85) + 0.03;
      const a = (lobe * 2 * Math.PI) / 3 + 0.5, along = rand() * reach;
      const side = (rand() < 0.5 ? -1 : 1) * 0.075 * (1 - t * 0.6);
      const floor = Math.round(y * 26) / 26;
      return {
        p: [Math.cos(a) * along - Math.sin(a) * side, base + floor, Math.sin(a) * along + Math.cos(a) * side],
        c: rand() < 0.3 ? lit : sand,
      };
    }
    if (r < 0.33) {
      // Burj Al Arab: a billowing sail against a straight mast
      const t = rand(), y = t * 1.55, belly = 0.62 * Math.pow(Math.sin(Math.PI * (0.5 + t * 0.5)), 0.7);
      const u = rand(), bow = Math.sin(Math.PI * u) * 0.16 * (1 - t);
      if (rand() < 0.12) return { p: [-1.95, base + rand() * 1.8, 0.75], c: lit };
      return { p: [-1.95 + u * belly, base + Math.round(y * 24) / 24, 0.75 + bow], c: rand() < 0.45 ? lit : warm };
    }
    if (r < 0.79) {
      const k = pick(towers), y = Math.round(rand() * k.h * 20) / 20;
      const cell = (size) => (Math.round(range(-3, 3)) / 6) * size;
      const s = rand() < 0.5 ? -0.5 : 0.5, front = rand() < 0.55;
      const p = front ? [k.x + cell(k.w), base + y, k.z + s * k.d] : [k.x + s * k.w, base + y, k.z + cell(k.d)];
      return { p, c: rand() < 0.2 ? lit : rand() < 0.4 ? warm : sand };
    }
    const x = range(-2.7, 2.7), z = range(-1.6, 1.9);
    return { p: [x, base - 0.03 + Math.sin(x * 5 + z * 8) * 0.018, z], c: z > 0.8 ? sea : [0.62, 0.35, 0.33] };
  });
}

// 4. DevAssist: the nodes and edges of its workflow.
export const flow = {
  nodes: {
    ask: [-2, 0, 0], docs: [-0.35, 1.05, 0.35], web: [-0.35, -1.05, -0.35], llm: [1, 0, 0], answer: [2.15, 0, 0],
  },
  edges: [["ask", "docs"], ["ask", "web"], ["ask", "llm"], ["docs", "llm"], ["web", "llm"], ["llm", "answer"]],
};
export function edgePoint([from, to], t) {
  const a = flow.nodes[from], b = flow.nodes[to], lift = Math.sin(Math.PI * t) * 0.16;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + (a[1] + b[1]) * lift, a[2] + (b[2] - a[2]) * t];
}
function graph(n) {
  const c = { ask: "#f4efe6", docs: "#7fe0c3", web: "#8fc7ff", llm: "#ffb35c", answer: "#f4efe6" };
  const size = { ask: 0.3, docs: 0.38, web: 0.38, llm: 0.52, answer: 0.3 };
  const names = ["ask", "docs", "docs", "web", "web", "llm", "llm", "llm", "answer"];
  return build(n, () => {
    if (rand() < 0.78) {
      const k = pick(names), shell = rand() < 0.7 ? 1 : Math.cbrt(rand()), d = onSphere(size[k] * shell);
      return { p: flow.nodes[k].map((v, i) => v + d[i]), c: rgb(c[k]) };
    }
    const p = edgePoint(pick(flow.edges), rand());
    return { p: p.map((v) => v + gauss() * 0.013), c: [0.45, 0.68, 0.7] };
  });
}

// 5. A bowl of food with steam.
function bowl(n) {
  const food = ["#f6c945", "#e8573f", "#8ec45a", "#fff1d0", "#f08a3c"].map(rgb);
  const items = Array.from({ length: 46 }, () => {
    const a = range(0, 6.2832), r = 1.45 * Math.sqrt(rand());
    return { at: [Math.cos(a) * r, 0.34 + (1 - (r / 1.5) ** 2) * 0.42, Math.sin(a) * r], s: range(0.13, 0.27), c: pick(food) };
  });
  return build(n, () => {
    const r = rand();
    if (r < 0.42) {
      const t = rand() < 0.16 ? 1 : Math.sqrt(rand()), a = range(0, 6.2832), rad = 0.5 + 1.35 * Math.sin((t * Math.PI) / 2);
      const ring = Math.round(t * 22) / 22;
      return { p: [Math.cos(a) * rad, -1.25 + 1.6 * ring * ring, Math.sin(a) * rad], c: ring > 0.94 ? [1, 0.95, 0.86] : [0.86, 0.55, 0.4] };
    }
    if (r < 0.93) {
      const k = pick(items), d = onSphere(k.s);
      return { p: [k.at[0] + d[0], k.at[1] + d[1] * 0.8, k.at[2] + d[2]], c: k.c };
    }
    const t = rand(), s = pick([-0.6, 0, 0.6]);
    return { p: [s + Math.sin(t * 7 + s * 4) * 0.13 + gauss() * 0.025, 1.05 + t * 1.1, gauss() * 0.05], c: [0.8, 0.72, 0.62] };
  });
}

// 6. A hand signing "I love you", on the usual 21 hand-tracking landmarks.
export const hand = {
  joints: [
    [0, -1.75, 0], [-0.55, -1.35, 0.1], [-1.02, -0.85, 0.15], [-1.42, -0.45, 0.15], [-1.78, -0.1, 0.12],
    [-0.52, 0.12, 0], [-0.64, 0.85, 0], [-0.7, 1.4, 0], [-0.74, 1.88, 0],
    [-0.08, 0.2, 0], [-0.08, 0.62, 0.42], [-0.07, 0.2, 0.68], [-0.06, -0.2, 0.52],
    [0.34, 0.1, 0], [0.37, 0.5, 0.42], [0.34, 0.1, 0.68], [0.3, -0.26, 0.52],
    [0.74, -0.08, 0], [0.92, 0.48, 0], [1.02, 0.88, 0], [1.1, 1.26, 0],
  ].map(([x, y, z]) => [x * 1.08 + 0.25, y * 1.08, z * 1.08]),
  bones: [
    [0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12],
    [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20], [0, 5], [5, 9], [9, 13], [13, 17], [0, 17],
  ],
};
function signing(n) {
  // Two extra points give the wrist its width
  const J = [...hand.joints, [-0.2, -2.15, 0], [0.75, -2.15, 0]], fingers = hand.bones.slice(1, 16);
  const palm = [[21, 1, 5], [1, 2, 5], [21, 5, 9], [21, 22, 9], [22, 9, 13], [22, 13, 17]];
  return build(n, () => {
    if (rand() < 0.68) {
      const [a, b] = pick(fingers), t = rand(), d = onSphere(0.185 - (b % 4 === 0 ? 0.03 * t : 0));
      return { p: J[a].map((v, i) => v + (J[b][i] - v) * t + d[i]), c: rgb(rand() < 0.5 ? "#ffc9b0" : "#ff9d86") };
    }
    const [a, b, c] = pick(palm).map((i) => J[i]);
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const z = (rand() < 0.5 ? -1 : 1) * 0.19 + gauss() * 0.015;
    return { p: a.map((q, i) => q + (b[i] - q) * u + (c[i] - q) * v + (i === 2 ? z : gauss() * 0.02)), c: rgb("#e98a86") };
  });
}

// 7. A globe for the skill labels.
function globe(n) {
  return build(n, (i) => {
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y);
    const band = Math.sin(y * 9 + Math.sin(a) * 2) > 0.2, r = band ? 1.95 : 1.82;
    return { p: [Math.cos(a) * s * r, y * r, Math.sin(a) * s * r], c: band ? rgb("#ffd9a8") : [0.56, 0.43, 0.6] };
  });
}

// 8. A calm, open wave to finish on. It runs off to the right, clear of the contact details.
function wave(n) {
  const side = Math.ceil(Math.sqrt(n));
  return build(n, (i) => {
    const x = ((i % side) / side) * 6.4 - 1.8, z = (Math.floor(i / side) / side - 0.5) * 5;
    const y = Math.sin(x * 1.5) * 0.28 + Math.cos(z * 1.7 + x) * 0.3 - 0.4, t = (y + 1) / 1.2;
    return { p: [x, y, z], c: [1, 0.55 + t * 0.38, 0.42 + t * 0.45] };
  });
}

const skills = [
  "RAG", "LangGraph", "LangChain", "BERT", "TensorFlow", "PyTorch", "Scikit-learn", "Hugging Face", "FastAPI",
  "pgvector", "PostgreSQL", "React", "Python", "SQL", "JavaScript", "Pandas", "Gemini API", "ChromaDB",
];
const labelNode = (t, k, dy) => ({ t, k, p: [flow.nodes[k][0], flow.nodes[k][1] + dy, flow.nodes[k][2]] });

// Order matches the <section> elements in index.html.
export function makeShapes(n) {
  return [
    { ...space(n), ground: "#141a3a", spin: 0.07, tilt: 0.12 },
    { ...portrait(n), ground: "#2b1a2f", sway: 0.32, tilt: 0, size: 1.05 },
    { ...skyline(n), ground: "#451c26", sway: 0.55, tilt: 0.16, size: 0.8 },
    {
      ...graph(n), ground: "#0d3038", sway: 0.3, tilt: 0.05,
      labels: [labelNode("Question", "ask", 0.52), labelNode("Doc search", "docs", 0.6), labelNode("Web search", "web", -0.6),
        labelNode("Local LLM", "llm", 0.76), labelNode("Answer", "answer", 0.52)],
    },
    { ...bowl(n), ground: "#3a2416", spin: 0.16, tilt: 0.42 },
    { ...signing(n), ground: "#222152", sway: 0.6, tilt: 0 },
    {
      ...globe(n), ground: "#30193a", spin: 0.13, tilt: 0.2, size: 0.75,
      labels: skills.map((t, i) => {
        const y = 1 - (2 * (i + 0.5)) / skills.length, a = i * 2.39996, s = Math.sqrt(1 - y * y);
        return { t, p: [Math.cos(a) * s * 2.15, y * 2.05, Math.sin(a) * s * 2.15], back: true };
      }),
    },
    { ...wave(n), ground: "#5a1f2b", sway: 0.25, tilt: 0.35 },
  ];
}
