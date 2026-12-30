import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
} from 'three';

export type PlantType = 'lettuce' | 'kale' | 'cabbage' | 'pepper' | 'tomato';

type LeafShape = 'ovate' | 'ruffle' | 'curly' | 'compound';

const SIZE = 128;

/** A leaf painted on a transparent canvas, base at the bottom, tip at the top. */
function paintLeaf(shape: LeafShape): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const vein = 'rgba(235,245,200,0.55)';
  const shade = (a: number) => `rgba(20,50,20,${a})`;

  const blade = (cx: number, base: number, len: number, wid: number, wave: number) => {
    const grad = g.createLinearGradient(0, base, 0, base - len);
    grad.addColorStop(0, '#9fc766');
    grad.addColorStop(1, '#ffffff');
    g.beginPath();
    g.moveTo(cx, base);
    const steps = 28;
    for (let side = 1; side >= -1; side -= 2) {
      for (let i = 0; i <= steps; i++) {
        const t = side === 1 ? i / steps : 1 - i / steps;
        const w = Math.sin(Math.PI * Math.pow(t, 0.7)) * wid;
        const edge = wave ? Math.sin(t * Math.PI * wave) * wid * 0.12 : 0;
        g.lineTo(cx + side * (w + edge), base - t * len);
      }
    }
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = shade(0.35);
    g.lineWidth = 1.2;
    g.stroke();
    // midrib and side veins
    g.strokeStyle = vein;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(cx, base);
    g.lineTo(cx, base - len * 0.96);
    g.stroke();
    g.lineWidth = 0.8;
    for (let i = 1; i < 8; i++) {
      const y = base - (i / 8) * len * 0.9;
      const w = Math.sin(Math.PI * Math.pow(i / 8, 0.7)) * wid * 0.85;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx, y);
        g.lineTo(cx + s * w, y - len * 0.07);
        g.stroke();
      }
    }
    // soft shading toward the edges
    g.fillStyle = shade(0.12);
    g.globalCompositeOperation = 'source-atop';
    g.fillRect(cx - wid, base - len, wid * 0.35, len);
    g.globalCompositeOperation = 'source-over';
  };

  if (shape === 'ovate') blade(SIZE / 2, SIZE - 2, SIZE - 6, SIZE * 0.34, 0);
  else if (shape === 'ruffle') blade(SIZE / 2, SIZE - 2, SIZE - 6, SIZE * 0.46, 9);
  else if (shape === 'curly') blade(SIZE / 2, SIZE - 2, SIZE - 6, SIZE * 0.42, 11);
  else {
    // compound leaf: a rachis with paired, toothed leaflets
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(SIZE / 2, SIZE - 2);
    g.lineTo(SIZE / 2, 6);
    g.stroke();
    const leaflet = (x: number, y: number, ang: number, len: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      blade(0, 0, len, len * 0.34, 7);
      g.restore();
    };
    for (let i = 0; i < 4; i++) {
      const y = SIZE - 24 - i * 26;
      const len = 46 - i * 5;
      leaflet(SIZE / 2, y, -1.1, len);
      leaflet(SIZE / 2, y, 1.1, len);
    }
    leaflet(SIZE / 2, 22, 0, 30);
  }
  return c;
}

const textures = new Map<LeafShape, CanvasTexture>();
function leafTexture(shape: LeafShape): CanvasTexture {
  let t = textures.get(shape);
  if (!t) {
    t = new CanvasTexture(paintLeaf(shape));
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(shape, t);
  }
  return t;
}

const leafMat = (shape: LeafShape, color: string) =>
  new MeshStandardMaterial({ map: leafTexture(shape), color, alphaTest: 0.5, side: DoubleSide, roughness: 0.75, metalness: 0 });

/** A unit blade, base at the origin, arching toward +z like a real leaf. */
const bladeGeo = (() => {
  const geo = new PlaneGeometry(1, 1, 2, 5);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    pos.setZ(i, y * y * 0.35 + x * x * 0.6); // arch along the length, slight cup across the width
  }
  geo.computeVertexNormals();
  return geo;
})();

const stemGeo = new CylinderGeometry(1, 1, 1, 6);
stemGeo.translate(0, 0.5, 0);
const ball = new SphereGeometry(1, 16, 12);

export interface PlantKit {
  /** Builds one plant, standing on y = 0, about 0.2-1.1 m tall depending on the type. */
  make(type: PlantType, rnd: () => number): Group;
}

export function plantKit(): PlantKit {
  const mats = {
    lettuce: [leafMat('ruffle', '#8fd14f'), leafMat('ruffle', '#b5d96a'), leafMat('ruffle', '#b8546a')],
    kale: [leafMat('curly', '#3f8a5c'), leafMat('curly', '#4f9e6e')],
    cabbage: [leafMat('ruffle', '#8fc29a'), leafMat('ruffle', '#a6d3a0')],
    pepper: [leafMat('ovate', '#4f9e3c'), leafMat('ovate', '#62b04a')],
    tomato: [leafMat('compound', '#4a8f3a'), leafMat('compound', '#5aa648')],
  };
  const stemMat = new MeshStandardMaterial({ color: '#6c9a4a', roughness: 0.8 });
  const stakeMat = new MeshStandardMaterial({ color: '#8a6d4d', roughness: 1 });
  const fruitMat = (c: string) => new MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0 });
  const fruits = { red: fruitMat('#d6382b'), orange: fruitMat('#f08a24'), green: fruitMat('#5fa03a') };
  const core = new MeshStandardMaterial({ color: '#b9dba0', roughness: 0.8 });

  return {
    make(type, rnd) {
      const g = new Group();
      const leaf = (m: MeshStandardMaterial, x: number, y: number, z: number, len: number, wid: number, yaw: number, tilt: number) => {
        const pivot = new Group();
        pivot.position.set(x, y, z);
        pivot.rotation.y = yaw;
        const mesh = new Mesh(bladeGeo, m);
        mesh.scale.set(wid, len, 1);
        mesh.rotation.x = tilt;
        mesh.castShadow = true;
        pivot.add(mesh);
        g.add(pivot);
      };
      const stem = (x: number, z: number, h: number, r: number) => {
        const s = new Mesh(stemGeo, stemMat);
        s.position.set(x, 0, z);
        s.scale.set(r, h, r);
        g.add(s);
      };
      const fruit = (m: MeshStandardMaterial, x: number, y: number, z: number, r: number) => {
        const f = new Mesh(ball, m);
        f.position.set(x, y, z);
        f.scale.setScalar(r);
        f.castShadow = true;
        g.add(f);
      };
      const ring = (m: MeshStandardMaterial[], n: number, y: number, len: number, wid: number, tilt: number, jitter = 0.2) => {
        const off = rnd() * 6;
        for (let i = 0; i < n; i++)
          leaf(m[Math.floor(rnd() * m.length)], 0, y, 0, len * (0.85 + rnd() * 0.3), wid, off + (i / n) * Math.PI * 2 + (rnd() - 0.5) * jitter, tilt + (rnd() - 0.5) * 0.3);
      };

      if (type === 'lettuce') {
        ring(mats.lettuce.slice(0, 1 + Math.floor(rnd() * 3)), 7, 0.02, 0.2, 0.24, 1.25);
        ring(mats.lettuce, 7, 0.04, 0.17, 0.2, 0.8);
        ring(mats.lettuce, 5, 0.06, 0.13, 0.16, 0.35);
      } else if (type === 'kale') {
        stem(0, 0, 0.12, 0.012);
        ring(mats.kale, 8, 0.1, 0.3, 0.26, 1.05);
        ring(mats.kale, 6, 0.12, 0.24, 0.22, 0.6);
        ring(mats.kale, 4, 0.14, 0.17, 0.17, 0.25);
      } else if (type === 'cabbage') {
        fruit(core, 0, 0.13, 0, 0.11);
        ring(mats.cabbage, 5, 0.05, 0.22, 0.3, 1.3);
        ring(mats.cabbage, 6, 0.1, 0.2, 0.26, 0.55);
        ring(mats.cabbage, 5, 0.17, 0.14, 0.2, 0.2);
      } else if (type === 'pepper') {
        stem(0, 0, 0.5, 0.01);
        for (let tier = 0; tier < 3; tier++) ring(mats.pepper, 5, 0.12 + tier * 0.13, 0.2 - tier * 0.02, 0.2, 0.9 - tier * 0.15);
        for (let i = 0; i < 3; i++) {
          const a = rnd() * 6.28;
          const m = [fruits.red, fruits.orange, fruits.green][i % 3];
          fruit(m, Math.cos(a) * 0.1, 0.18 + rnd() * 0.22, Math.sin(a) * 0.1, 0.03);
        }
      } else {
        const st = new Mesh(stemGeo, stakeMat);
        st.position.set(0.06, 0, 0);
        st.scale.set(0.012, 1.1, 0.012);
        g.add(st);
        stem(0, 0, 0.85, 0.013);
        for (let i = 0; i < 6; i++) {
          const y = 0.12 + i * 0.13;
          const m = mats.tomato[i % 2];
          const yaw = i * 2.4 + rnd();
          leaf(m, 0, y, 0, 0.3 - i * 0.012, 0.3, yaw, 1.0);
          leaf(m, 0, y + 0.03, 0, 0.26 - i * 0.012, 0.26, yaw + 3.1, 1.1);
        }
        for (let i = 0; i < 5; i++) {
          const a = rnd() * 6.28;
          fruit(fruits.red, Math.cos(a) * 0.1, 0.25 + rnd() * 0.5, Math.sin(a) * 0.1, 0.035);
        }
      }
      return g;
    },
  };
}
