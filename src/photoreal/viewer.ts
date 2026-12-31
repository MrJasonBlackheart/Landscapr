import { Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer } from 'three';
import type { Store } from '../store/store';
import { Button, toast } from '../ui/components';
import { bearing } from './equirect';
import { previewPano } from './panos';
import { loadRender } from './renders';

const FOV_MIN = 30;
const FOV_MAX = 100;

/** Full-screen 360° viewer: drag to look, scroll or pinch to zoom, click another viewpoint's marker to jump there. */
export function openViewer(store: Store, startId: string): void {
  const root = document.createElement('div');
  root.className = 'ui-pano';
  const canvas = document.createElement('canvas');
  const spinner = document.createElement('div');
  spinner.className = 'ui-spinner';
  const close = Button('Close', () => dispose());
  close.classList.add('ui-pano__close');
  const marks = document.createElement('div');
  root.append(canvas, marks, close, spinner);
  document.body.append(root);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(75, 1, 0.1, 1100);
  const mat = new MeshBasicMaterial();
  const geo = new SphereGeometry(500, 64, 40);
  geo.scale(-1, 1, 1);
  const sphere = new Mesh(geo, mat);
  // The image center faces plan north (-z).
  sphere.rotation.y = -Math.PI / 2;
  scene.add(sphere);

  let yaw = 0;
  let pitch = 0;
  let current = startId;
  let token = 0;
  let dead = false;
  const loader = new TextureLoader();

  const resize = () => {
    const w = root.clientWidth;
    const h = root.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  async function go(id: string) {
    const vp = store.plan.viewpoints?.find((v) => v.id === id);
    if (!vp) return;
    const mine = ++token;
    current = id;
    spinner.hidden = false;
    renderMarks();
    try {
      const made = await loadRender(vp.id);
      const url = made ? URL.createObjectURL(made) : await previewPano(store.plan, vp);
      if (mine !== token || dead) return;
      const tex = await loader.loadAsync(url);
      if (mine !== token || dead) return tex.dispose();
      if (made) URL.revokeObjectURL(url);
      tex.colorSpace = SRGBColorSpace;
      mat.map?.dispose();
      mat.map = tex;
      mat.needsUpdate = true;
    } catch {
      toast('Could not render this viewpoint');
    }
    if (mine === token) spinner.hidden = true;
  }

  function renderMarks() {
    const here = store.plan.viewpoints?.find((v) => v.id === current);
    marks.replaceChildren();
    for (const v of store.plan.viewpoints ?? []) {
      if (v.id === current || !here) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ui-pano__mark';
      b.textContent = v.name;
      b.dataset.bearing = String(bearing(here, v));
      b.addEventListener('click', () => go(v.id));
      marks.append(b);
    }
  }

  const v3 = new Vector3();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    for (const b of Array.from(marks.children) as HTMLElement[]) {
      const br = Number(b.dataset.bearing);
      v3.set(Math.sin(br), -0.12, -Math.cos(br)).multiplyScalar(100).project(camera);
      const ok = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
      b.hidden = !ok;
      if (ok) b.style.transform = `translate(${((v3.x + 1) / 2) * root.clientWidth}px, ${((1 - v3.y) / 2) * root.clientHeight}px) translate(-50%, -50%)`;
    }
    renderer.render(scene, camera);
  };

  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = (camera.fov * Math.PI) / 180 / root.clientHeight;
    yaw += (e.clientX - drag.x) * k;
    pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - drag.y) * k));
    drag = { x: e.clientX, y: e.clientY };
  });
  const up = () => (drag = null);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const zoom = (f: number) => {
    camera.fov = Math.min(FOV_MAX, Math.max(FOV_MIN, camera.fov * f));
    camera.updateProjectionMatrix();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    },
    { passive: false },
  );
  const key = (e: KeyboardEvent) => e.key === 'Escape' && dispose();
  addEventListener('keydown', key);

  function dispose() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    removeEventListener('keydown', key);
    mat.map?.dispose();
    mat.dispose();
    geo.dispose();
    renderer.dispose();
    root.remove();
  }

  resize();
  raf = requestAnimationFrame(frame);
  void go(startId);
}
