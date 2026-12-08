// Turnable 3D view of the real print files, in matte black with light flecks like the galaxy filament.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// Cups are printed at 117 mm: the sphere is 58.65 mm in radius, its center 9.77 mm below the middle of the part
// (102.35 mm tall), and the axis 60.03 mm in from the part's corner. Faces more than 0.35 mm off that sphere and
// below the rim are the letters.
const AXIS = [60.03, 60.03, 51.17];
const MODELS = { galaxy: { ink: null }, white: { ink: [0.93, 0.92, 0.89] } };

for (const fig of document.querySelectorAll("[data-viewer]")) {
  start(fig).catch(() => { fig.querySelector("canvas").hidden = true; });
}

async function start(fig) {
  const canvas = fig.querySelector("canvas");
  const picker = fig.querySelector(".cup-picker");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.enableZoom = false;
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);
  scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x34394a, 0.95));
  for (const [x, y, z, k] of [[-240, -160, 70, 3.2], [240, 150, 70, 2.2], [0, -70, 280, 1.2], [0, 240, 40, 1.0]]) {
    const l = new THREE.DirectionalLight(0xffffff, k); l.position.set(x, y, z); scene.add(l);
  }
  const ink = { value: new THREE.Vector3(1, 1, 1) }, inkOn = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0x222224, roughness: 0.78 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.ink = ink; s.uniforms.inkOn = inkOn;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;\nuniform vec3 ink;\nuniform float inkOn;\nfloat h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}")
      .replace("#include <color_fragment>", `#include <color_fragment>
float fl = h3(floor(vP*2.5));
if (fl > 0.996) diffuseColor.rgb = vec3(0.72,0.72,0.74); else if (fl > 0.99) diffuseColor.rgb = vec3(0.32);
if (inkOn > 0.5 && vP.z < 21.5 && length(vP - vec3(0.0,0.0,-9.77)) > 59.0) diffuseColor.rgb = ink;`);
  };
  const cache = {};
  let mesh = null, want;

  async function show(name) {
    want = name;
    if (!cache[name]) {
      const m = await (await fetch(fig.dataset[name] || `/cups/models/${name}.json`)).json();
      const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
      const q = new Uint16Array(bytes(m.pos)), pos = new Float32Array(q.length);
      for (let k = 0; k < q.length; k++) { const a = k % 3; pos[k] = m.min[a] + (q[k] / 65535) * m.size[a] - AXIS[a]; }
      let g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes(m.idx)), 1));
      g = g.toNonIndexed(); g.computeVertexNormals();
      cache[name] = g;
    }
    if (want !== name) return;
    if (mesh) scene.remove(mesh);
    mesh = new THREE.Mesh(cache[name], mat);
    mesh.rotation.z = -Math.PI / 2;      // printed with the front facing +x; turn it to face the camera
    scene.add(mesh);
    const c = MODELS[name].ink;
    inkOn.value = c ? 1 : 0; if (c) ink.value.set(...c);
    if (!canvas.hidden) render();
    picker.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.model === name)));
  }
  camera.up.set(0, 0, 1);
  controls.target.set(0, 0, -7);
  camera.position.set(22, -270, 79);
  controls.update();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.sub(controls.target).setLength(277 / Math.min(1, camera.aspect)).add(controls.target);
    camera.updateProjectionMatrix();
    render();
  }
  await show("white");
  canvas.hidden = false;
  resize();
  fig.querySelector(".cup-still").hidden = true;
  picker.hidden = false;
  picker.addEventListener("click", (e) => {
    const button = e.target.closest("[data-model]");
    if (button) show(button.dataset.model).catch(() => { button.disabled = true; });
  });
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    camera.position.sub(controls.target)
      .applyAxisAngle(camera.up, (e.key === "ArrowLeft" ? -1 : 1) * Math.PI / 12)
      .add(controls.target);
    controls.update();
  });
}
