import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Period } from "@/lib/ask";

/**
 * The welcome's perfume bottle: thick glass, coloured juice, a fluted metal cap, and a nozzle that really sprays.
 * Plain Three.js, no React, loaded only when the welcome is shown.
 */
export type Stage = { setStep: (n: number, instant?: boolean) => void; setPeriod: (p: Period, instant?: boolean) => void; setFloor: (px: number) => void; spray: () => Promise<void>; dispose: () => void };

const LOOK: Record<Period, { juice: string; key: string; glow: string; from: [number, number, number]; power: number }> = {
  morning: { juice: "#8fcfc4", key: "#ffe2b0", glow: "#725a46", from: [-5, 2, 5], power: 3.2 },
  afternoon: { juice: "#f0b496", key: "#fff6e6", glow: "#5f7a70", from: [1, 6, 5], power: 3.4 },
  evening: { juice: "#f2a73b", key: "#ff9d6b", glow: "#7a4231", from: [5, 1.5, 4], power: 3.6 },
  night: { juice: "#a6481a", key: "#a9bcf5", glow: "#26304f", from: [4, 4, -1], power: 4.2 },
};
const FOV = 30, DIST = 9, VIEW_H = 2 * DIST * Math.tan((FOV * Math.PI) / 360);
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A small photo studio, seen only in reflections: tall softboxes are what make glass look like glass. */
function studio(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color("#0a1413");
  const made: THREE.Mesh[] = [];
  const box = (w: number, h: number, x: number, y: number, z: number, c: string, power: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); made.push(m);
  };
  box(2.2, 9, -6, 1, 3, "#fff4e2", 9); box(1.2, 9, 6, 1, 2, "#ffd9c2", 8); box(0.7, 8, 2.6, 0, 6.5, "#ffffff", 5);
  box(8, 2.4, 0, 7, 1, "#ffffff", 6); box(3, 8, 5, 0, -5, "#dfe9ff", 3); box(3, 8, -5, 0, -5, "#ffe9d6", 3); box(9, 5, 0, -7, 0, "#22302d", 1);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03);
  p.dispose();
  for (const m of made) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  return t;
}

/* studio() baked to a picture: its brightness divided by LIGHT, stored as ordinary colour. */
const LIGHT = 12;
const light = new THREE.TextureLoader().loadAsync("/welcome/studio.webp").then((t) => {
  t.mapping = THREE.CubeUVReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
});
light.catch(() => {});

/** The name, set in the site's own display face and laid on the glass. */
function label() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 640;
  const g = c.getContext("2d")!;
  const face = getComputedStyle(document.documentElement).getPropertyValue("--font-bodoni").trim() || "Didot, serif";
  const draw = () => {
    g.clearRect(0, 0, 1024, 640);
    g.fillStyle = g.strokeStyle = "#fff3e6";
    g.textAlign = "center";
    g.font = `italic 500 210px ${face}`; g.fillText("Flacon", 512, 330);
    g.font = `400 44px ${face}`; g.fillText("eau de parfum", 512, 432);
    g.lineWidth = 4; g.beginPath(); g.moveTo(412, 494); g.lineTo(612, 494); g.stroke();
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  draw();
  document.fonts?.load(`italic 500 40px ${face}`).then(draw, () => {});
  return t;
}

const NOISE = `vec3 swirl(vec3 p, float t){ return vec3(sin(p.y*2.1+t*1.3)+cos(p.z*1.7-t), sin(p.z*1.9-t*1.1)+cos(p.x*2.3+t*.7), sin(p.x*1.6+t)+cos(p.y*2.2-t*.9)); }`;

/** Droplets and fog share one shader: thrown hard, stopped by the air, then left to drift. */
function cloud(n: number, fog: boolean) {
  const g = new THREE.BufferGeometry(), dir = new Float32Array(n * 3), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const spread = (fog ? 0.3 : 0.36) * Math.sqrt(Math.random()), turn = Math.random() * Math.PI * 2;
    dir.set([Math.cos(turn) * spread, Math.sin(turn) * spread, 1], i * 3);
    a.set([fog ? 1.2 + Math.random() * 4.2 : 1.4 + Math.pow(Math.random(), 0.7) * 6.2, fog ? 0.9 + Math.random() * 1.6 : 0.006 + Math.pow(Math.random(), 3) * 0.034, Math.random() * (fog ? 0.45 : 0.38), Math.random()], i * 4);
  }
  g.setAttribute("position", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("a", new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: !fog, blending: fog ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false,
    uniforms: { t: { value: -1 }, px: { value: 1 }, o: { value: new THREE.Vector3() }, right: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) }, fwd: { value: new THREE.Vector3() }, tint: { value: new THREE.Color("#fff1e4") } },
    vertexShader: `attribute vec4 a; uniform float t, px; uniform vec3 o, right, up, fwd; varying float v; varying float seed; ${NOISE}
      void main(){ float age = t - a.z, life = ${fog ? "2.6 + a.w" : "1.1 + a.w*1.5"}; float k = age / life;
        vec3 d = normalize(right*position.x + up*position.y + fwd);
        vec3 p = o + d * a.x * (1. - exp(-${fog ? "2.2" : "3.4"}*max(age,0.)));
        p += swirl(p*.8 + a.w*6., age*.8) * ${fog ? ".16" : ".09"} * smoothstep(0., 1.2, age); p.y -= ${fog ? "-.03" : ".16"} * age * age * (.4 + a.w);
        v = (age <= 0. || k >= 1.) ? 0. : smoothstep(0., ${fog ? ".16" : ".04"}, k) * pow(1. - k, ${fog ? "1.4" : "1.1"}); seed = a.w;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = v <= 0. ? 0. : min(px * a.y * (1. + ${fog ? "1.6*k" : "0."}) / max(.6, -mv.z), ${fog ? "900." : "40."}); }`,
    fragmentShader: `uniform vec3 tint; varying float v; varying float seed;
      void main(){ float r = length(gl_PointCoord - .5) * 2.; float s = ${fog ? "pow(max(0., 1. - r), 2.2) * .15" : "smoothstep(1., .1, r) * (.35 + .65*seed)"};
        gl_FragColor = vec4(tint, s * v); if (gl_FragColor.a < .002) discard;
#include <colorspace_fragment>
}`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false; p.visible = false;
  return p as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
}

export async function createStage(canvas: HTMLCanvasElement, o: { reduced: boolean; onLost: (why: string) => void; gone: () => boolean }): Promise<Stage> {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  // A shader a phone's driver rejects does not throw: it just draws nothing. Treat it as the failure it is.
  let broken = "";
  renderer.debug.onShaderError = (gl, program, v, f) => { broken = `shader: ${(gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || gl.getProgramInfoLog(program) || "link failed").slice(0, 200)}`; };
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.transmissionResolutionScale = small ? 0.55 : 0.75;
  let ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.75);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
  camera.position.z = DIST;
  // The studio's light comes ready-made as a small picture; drawing it here costs more than everything else together.
  const baked = await light.catch(() => null), env = baked ? null : studio(renderer);
  if (o.gone()) { renderer.dispose(); renderer.forceContextLoss(); throw new Error("left before it was ready"); }
  scene.environment = baked ?? env!.texture;
  scene.environmentIntensity = baked ? LIGHT : 1;
  const key = new THREE.DirectionalLight("#fff", 3), rim = new THREE.DirectionalLight("#ffd9c2", 1.6);
  rim.position.set(-3, 3, -4);
  scene.add(key, key.target, rim);

  /* A dark wall with one pool of light that follows the bottle. It is part of the scene, so the glass can bend it. */
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    depthWrite: false, toneMapped: false,
    uniforms: { c: { value: new THREE.Color(LOOK.morning.glow) }, at: { value: new THREE.Vector2(0.3, 0.5) }, aspect: { value: 1 }, dark: { value: new THREE.Color("#0b1817") }, wide: { value: 1 } },
    vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform vec3 c, dark; uniform vec2 at; uniform float aspect, wide; varying vec2 u;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 d = (u - at) * vec2(aspect, 1.); float g = exp(-dot(d, d) * 7.5 * wide); gl_FragColor = vec4(mix(dark, c, g * .95) + (h(gl_FragCoord.xy) - .5) * .005, 1.);
#include <colorspace_fragment>
}`,
  }));
  wall.position.z = -3; wall.renderOrder = -1;
  scene.add(wall);

  /* ---------- the bottle ---------- */
  const bottle = new THREE.Group(), capGroup = new THREE.Group(), nozzle = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.015, metalness: 0, transmission: 1, thickness: 0.55, ior: 1.48, attenuationColor: new THREE.Color("#fff0e2"), attenuationDistance: 6, specularIntensity: 1, envMapIntensity: 1.25 });
  const juice = new THREE.MeshStandardMaterial({ color: LOOK.morning.juice, roughness: 0.1, envMapIntensity: 0.9, emissive: LOOK.morning.juice, emissiveIntensity: 0.24 });
  // Deeper at the foot, brighter where light enters, as a real bottle of scent is.
  juice.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vY;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvY = position.y;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vY;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat up = smoothstep(-.7, .75, vY); diffuseColor.rgb *= mix(.5, 1.05, up); totalEmissiveRadiance *= mix(.55, 1.7, up*up);");
  };
  const metal = new THREE.MeshStandardMaterial({ color: "#e3b48f", metalness: 1, roughness: 0.2, envMapIntensity: 1.3 });
  const dark = new THREE.MeshStandardMaterial({ color: "#16211f", metalness: 0.4, roughness: 0.35 });
  const ink = new THREE.MeshBasicMaterial({ map: label(), transparent: true, depthWrite: false, toneMapped: false });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, y = 0, x = 0, z = 0) => { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); to.add(k); return k; };

  add(new RoundedBoxGeometry(1.56, 1.96, 0.74, 8, 0.15), glass, bottle, -0.3);
  const liquid = add(new RoundedBoxGeometry(1.26, 1.4, 0.46, 6, 0.1), juice, bottle, -0.36);
  add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 12), new THREE.MeshStandardMaterial({ color: "#fff6ea", roughness: 0.3, transparent: true, opacity: 0.5 }), bottle, -0.2, 0, 0.0);
  const front = add(new THREE.PlaneGeometry(1.12, 0.7), ink, bottle, -0.34, 0, 0.381);
  const back = add(new THREE.PlaneGeometry(1.12, 0.7), ink, bottle, -0.34, 0, -0.381);
  back.rotation.y = Math.PI;
  front.renderOrder = back.renderOrder = 3;
  add(new THREE.CylinderGeometry(0.27, 0.31, 0.1, 48), metal, bottle, 0.72);
  add(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 48), metal, bottle, 0.83);
  add(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 24), metal, nozzle, 0.02);
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 48), metal, nozzle, 0.17);
  const hole = add(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20), dark, nozzle, 0.18, 0, 0.16);
  hole.rotation.x = Math.PI / 2;
  nozzle.position.y = 0.93;
  bottle.add(nozzle);
  // Fluted like a column: forty shallow grooves turned into the cap's side.
  const profile = new THREE.Shape();
  for (let i = 0; i <= 320; i++) { const t = (i / 320) * Math.PI * 2, r = 0.335 + 0.012 * Math.cos(t * 40); if (i) profile.lineTo(Math.cos(t) * r, Math.sin(t) * r); else profile.moveTo(Math.cos(t) * r, Math.sin(t) * r); }
  const flutes = new THREE.ExtrudeGeometry(profile, { depth: 0.6, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 1 });
  flutes.rotateX(-Math.PI / 2);
  add(flutes, metal, capGroup, 0);
  add(new THREE.CylinderGeometry(0.29, 0.3, 0.03, 64), new THREE.MeshStandardMaterial({ color: "#f3d3b8", metalness: 1, roughness: 0.12 }), capGroup, 0.64);
  bottle.add(capGroup);
  const CAP_Y = 0.8;
  capGroup.position.y = CAP_Y;
  scene.add(bottle);

  const drops = cloud(small ? 1100 : 2600, false), fog = cloud(small ? 80 : 150, true);
  fog.renderOrder = 8; drops.renderOrder = 9;
  scene.add(fog, drops);

  /* ---------- where things are, and where they are going ---------- */
  let w = 1, h = 1, wide = true, step = 0, period: Period = "morning", yaw = -0.35, boost = 0, vx = 0, level = 0.8, floor = 0;
  const want = { x: 0, y: 0, s: 1 };
  const col = { juice: new THREE.Color(LOOK.morning.juice), key: new THREE.Color(LOOK.morning.key), glow: new THREE.Color(LOOK.morning.glow) };
  function place() {
    const viewW = VIEW_H * (w / h), side = step % 2 ? 1 : -1;
    want.x = side * viewW * (wide ? 0.245 : 0.07);
    if (wide) { want.y = -0.12; want.s = Math.min(1.12, (viewW * 0.4) / 1.9); return; }
    // Stacked: stand in whatever height the words leave free, below the logo.
    const top = 66, room = Math.max(120, (floor || h * 0.55) - top - 22), unit = VIEW_H / h;
    want.s = Math.min((room * unit) / 2.95, (viewW * 0.66) / 1.7);
    want.y = VIEW_H / 2 - (top + room / 2) * unit - 0.03 * want.s;
  }
  function snap() { bottle.position.set(want.x, want.y, 0); bottle.scale.setScalar(want.s); vx = 0; }
  function resize() {
    w = Math.max(1, canvas.clientWidth); h = Math.max(1, canvas.clientHeight);
    wide = w > 860 || w > h * 1.25;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const back = (DIST + 3) / DIST;
    wall.scale.set(VIEW_H * camera.aspect * back, VIEW_H * back, 1);
    wall.material.uniforms.aspect.value = camera.aspect; wall.material.uniforms.wide.value = wide ? 1 : 1.7;
    const px = (h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    drops.material.uniforms.px.value = fog.material.uniforms.px.value = px;
    place();
    if (o.reduced) { snap(); paint(); }
  }
  function tint(dt: number) {
    const L = LOOK[period], k = o.reduced ? 1 : 1 - Math.exp(-3.2 * dt);
    col.juice.lerp(new THREE.Color(L.juice), k); col.key.lerp(new THREE.Color(L.key), k); col.glow.lerp(new THREE.Color(L.glow), k);
    juice.color.copy(col.juice); juice.emissive.copy(col.juice); key.color.copy(col.key); wall.material.uniforms.c.value.copy(col.glow);
    key.position.lerp(new THREE.Vector3(...L.from).add(new THREE.Vector3(bottle.position.x, 0, 0)), k);
    key.target.position.copy(bottle.position);
    key.intensity += (L.power - key.intensity) * k;
  }
  function pool() {
    const viewW = VIEW_H * camera.aspect;
    wall.material.uniforms.at.value.set(0.5 + bottle.position.x / viewW, 0.5 + (bottle.position.y + 0.1) / VIEW_H);
  }

  /* ---------- the spray: lift, turn, press, release, return ---------- */
  let shot: { t: number; from: number; to: number; fired: boolean; done: (() => void) | null } | null = null;
  function act(dt: number) {
    if (!shot) return;
    const s = shot;
    s.t += dt;
    const open = ease(s.t / 0.55), shut = ease((s.t - 2.1) / 0.9), up = open * (1 - shut);
    capGroup.position.set(up * (wide ? 0.62 : 0.8), CAP_Y + up * (wide ? 0.95 : 0.5) + Math.sin(up * Math.PI) * 0.12, up * -0.12);
    capGroup.rotation.set(0, up * 2.4, up * -0.55);
    if (s.t < 1.2) yaw = s.from + (s.to - s.from) * ease(s.t / 0.75);
    const press = ease((s.t - 0.78) / 0.12) * (1 - ease((s.t - 1.18) / 0.25));
    nozzle.position.y = 0.93 - press * 0.07;
    bottle.position.y += -press * 0.012;
    if (!s.fired && s.t > 0.84) {
      s.fired = true;
      bottle.updateMatrixWorld(true);
      const at = hole.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0.06, 1).applyQuaternion(bottle.getWorldQuaternion(new THREE.Quaternion())).normalize();
      for (const c of [drops, fog]) {
        const u = c.material.uniforms;
        u.o.value.copy(at); u.fwd.value.copy(dir); u.right.value.crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(); u.up.value.crossVectors(u.right.value, dir).normalize();
        u.t.value = 0; c.visible = true;
      }
    }
    if (s.done && s.t > 1.55) { s.done(); s.done = null; }
    if (s.t > 3.05) { shot = null; capGroup.position.set(0, CAP_Y, 0); capGroup.rotation.set(0, 0, 0); nozzle.position.y = 0.93; }
  }

  /* Glass for devices that cannot refract: clear in the middle, bright at the edges, with the juice filling it as refraction would make it seem to. */
  function simple() {
    glass.transmission = 0; glass.transparent = true; glass.opacity = 1; glass.depthWrite = false; glass.color.set("#0b0f0e");
    glass.onBeforeCompile = (x) => { x.fragmentShader = x.fragmentShader.replace("#include <opaque_fragment>", "float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);\noutgoingLight += vec3(1., .93, .86) * edge * .35;\ndiffuseColor.a = clamp(.04 + edge * .6 + dot(outgoingLight, vec3(.22)), 0., .85);\n#include <opaque_fragment>"); };
    glass.customProgramCacheKey = () => "simple";
    glass.needsUpdate = true;
    liquid.scale.x = liquid.scale.z = 1.17;
  }

  let last = performance.now(), raf = 0, frames = 0, spent = 0, worse = 0, slow = 0, lost = false, built = false;
  function paint() {
    if (!built) return;
    liquid.scale.y = level; liquid.position.y = -0.36 - 0.7 * (1 - level);
    pool(); tint(0); renderer.render(scene, camera);
  }
  const fail = (why: string) => { if (lost) return; lost = true; stop(); o.onLost(why); };
  /** Did the bottle really reach the screen? Its middle must differ from the bare wall beside it. */
  function drew(): string {
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4);
    if (!W || !H) return "no drawing buffer";
    const at = (x: number, y: number) => { const v = new THREE.Vector3(x, y, 0.3).applyMatrix4(bottle.matrixWorld).project(camera); gl.readPixels(Math.round((v.x * 0.5 + 0.5) * W), Math.round((v.y * 0.5 + 0.5) * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px[0], px[1], px[2]]; };
    bottle.updateMatrixWorld(true);
    const inside = [at(0, -0.4), at(0.3, -0.6), at(-0.3, -0.2), at(0, 1.1)], outside = at(0, -1.75);
    if (gl.getError() === gl.OUT_OF_MEMORY) return "out of graphics memory";
    return inside.filter((c) => c.reduce((n, v, i) => n + Math.abs(v - outside[i]), 0) > 24).length >= 2 ? "" : "nothing visible was drawn";
  }
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (broken) return fail(broken);
    try { draw(now); } catch (e) { fail(e instanceof Error ? e.message : "draw failed"); }
  }
  function draw(now: number) {
    const real = (now - last) / 1000, dt = Math.min(0.12, real);
    last = now;
    const t = now / 1000, x0 = bottle.position.x;
    bottle.position.x = damp(bottle.position.x, want.x, 3.2, dt);
    const far = Math.min(1, Math.abs(want.x - bottle.position.x) / Math.max(0.5, Math.abs(want.x) * 2));
    bottle.position.y = damp(bottle.position.y, want.y + Math.sin(t * 0.9) * 0.05 * want.s + Math.sin(far * Math.PI) * 0.22 * want.s, 4, dt);
    bottle.position.z = damp(bottle.position.z, Math.sin(far * Math.PI) * 0.5, 4, dt);
    bottle.scale.setScalar(damp(bottle.scale.x, want.s, 4, dt));
    vx = damp(vx, (bottle.position.x - x0) / Math.max(dt, 0.001), 6, dt);
    boost = damp(boost, 0, 1.5, dt);
    yaw += dt * (0.42 + boost);
    act(dt);
    bottle.rotation.set(0.07 + Math.sin(t * 0.7) * 0.015, yaw, Math.max(-0.28, Math.min(0.28, -vx * 0.055)));
    level = damp(level, 0.8 + step * 0.045, 1.5, dt);
    liquid.scale.y = level; liquid.position.y = -0.36 - 0.7 * (1 - level);
    liquid.rotation.z = Math.max(-0.03, Math.min(0.03, vx * 0.012)); // the juice leans as the bottle moves
    for (const c of [drops, fog]) if (c.visible) { c.material.uniforms.t.value += dt; if (c.material.uniforms.t.value > 4.4) c.visible = false; }
    pool(); tint(dt);
    renderer.render(scene, camera);
    // Slow devices get a lighter picture rather than a stutter: fewer pixels first, then simpler glass.
    if (real < 0.25) { spent += real; frames++; }
    if (frames >= 45) {
      const avg = spent / frames;
      frames = spent = 0;
      slow = avg > 0.03 ? slow + 1 : 0;
      if (slow > 1 && worse < 3) {
        slow = 0;
        worse++;
        if (worse < 3) { ratio = Math.max(0.8, ratio * 0.72); renderer.transmissionResolutionScale = 0.4; resize(); }
        else simple();
      }
    }
  }
  const start = () => { if (!raf && !o.reduced && !lost && built) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onSee = () => { if (lost) return; if (document.visibilityState !== "visible") stop(); else if (o.reduced) paint(); else start(); };
  const onLost = (e: Event) => { e.preventDefault(); fail("graphics were lost"); };
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  document.addEventListener("visibilitychange", onSee);
  canvas.addEventListener("webglcontextlost", onLost);
  key.position.set(...LOOK[period].from);
  bottle.rotation.set(0.07, yaw, 0);
  scene.updateMatrixWorld(true);
  /* Building the glass is heavy. Let the driver do it in the background, for both ways it will be drawn: into the
     picture the glass refracts, and onto the screen. Otherwise the page would freeze on the first frame. */
  const rest = async (f: () => Promise<unknown>) => { await new Promise((r) => setTimeout(r, 0)); if (!o.gone()) await f(); };
  const target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
  await rest(() => { const t = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(target); const job = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); renderer.toneMapping = t; return job; });
  await rest(() => renderer.compileAsync(scene, camera));
  target.dispose();
  const quit = () => { watch.disconnect(); document.removeEventListener("visibilitychange", onSee); canvas.removeEventListener("webglcontextlost", onLost); renderer.dispose(); };
  if (o.gone()) { quit(); renderer.forceContextLoss(); throw new Error("left before it was ready"); }
  built = true;
  resize(); snap(); tint(1);
  paint();
  const why = broken || drew();
  if (why) {
    quit();
    throw new Error(why);
  }
  start();

  if (new URLSearchParams(location.hash.slice(1)).has("simpleglass")) { simple(); worse = 3; } // lets anyone see what slow devices get

  return {
    setStep(n, instant) { if (n !== step) boost = n > step ? 5.2 : -5.2; step = n; place(); if (instant || o.reduced) { snap(); boost = 0; level = 0.8 + n * 0.045; paint(); } },
    setPeriod(p, instant) { period = p; if (instant) tint(50); if (o.reduced) { tint(1); paint(); } },
    setFloor(px) { if (Math.abs(px - floor) < 2) return; floor = px; place(); if (o.reduced) { snap(); paint(); } },
    spray() {
      if (o.reduced || shot) return Promise.resolve();
      // Turn the nozzle toward the reader's side by the short way round.
      const aim = Math.PI * 0.36, turn = Math.PI * 2, to = aim + Math.ceil((yaw - aim) / turn - 0.15) * turn;
      return new Promise((done) => { shot = { t: 0, from: yaw, to, fired: false, done }; boost = 0; start(); setTimeout(() => { if (shot?.done) { shot.done(); shot.done = null; } }, 3500); });
    },
    dispose() {
      stop(); watch.disconnect();
      document.removeEventListener("visibilitychange", onSee); canvas.removeEventListener("webglcontextlost", onLost);
      if (shot?.done) shot.done();
      scene.traverse((m) => { if (m instanceof THREE.Mesh || m instanceof THREE.Points) { m.geometry.dispose(); for (const x of [m.material].flat() as THREE.Material[]) x.dispose(); } });
      ink.map?.dispose(); env?.dispose(); scene.environment?.dispose(); renderer.dispose(); if (!lost) renderer.forceContextLoss();
    },
  };
}
