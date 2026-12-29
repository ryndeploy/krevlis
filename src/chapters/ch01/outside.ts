import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';

/**
 * What the bedroom window looks out on (2026-12-14): the sky, a far skyline, the tenement across the street with a
 * few lit windows, a street lamp's glow and falling snow. It follows the game clock (from 04:38 on 14 February):
 * night until 05:40, dawn until 06:50, then a grey winter morning; windows across the street and the street lamp go
 * out as it gets light.
 *
 * Everything here is in final world coordinates (after the 2 m widening: the window opening is x -8.6 .. -7.2,
 * y 0.9 .. 2.1 in the north wall at z -3), marked `placed` so the widening leaves it alone. Unlit materials, out of
 * the fog: it is seen only through the glass.
 */
export interface Outside {
  /** Game clock in minutes since midnight (fractions welcome). */
  setMinutes(m: number): void;
  update(dt: number): void;
}

const WX = -7.9; // window centre, x

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Seeded random, so the skyline and the lit windows are the same every time. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(L: LevelBuilder, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return L.track(tex);
}

export function buildOutside(scene: THREE.Object3D, L: LevelBuilder): Outside {
  const root = new THREE.Group();
  root.name = 'outside';
  root.userData.placed = true;
  scene.add(root);
  let farBase!: THREE.Mesh;
  let farLit!: THREE.Mesh;
  let facade!: THREE.Mesh;
  let facadeLit!: THREE.Mesh;
  let lampGlow!: THREE.Mesh;
  const textures = { push: (_t: THREE.Texture) => {} }; // canvasTexture() and L.track() already dispose them
  const unlit = (o: THREE.MeshBasicMaterialParameters) => L.track(new THREE.MeshBasicMaterial({ fog: false, depthWrite: true, ...o }));
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, h)), mat);
    m.position.set(x, y, z);
    m.userData.placed = true;
    root.add(m);
    return m;
  };

  // ---------------------------------------------------------------- sky (repainted as the clock moves)
  const skyCv = document.createElement('canvas');
  skyCv.width = 4;
  skyCv.height = 256;
  const skyTex = L.track(new THREE.CanvasTexture(skyCv));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  textures.push(skyTex);
  const sky = plane(160, 70, unlit({ map: skyTex }), WX, 8, -60);
  /** Snow in the air between, once it is broad day (CHAPTER 02's noon): not there before. */
  let haze: THREE.Mesh | null = null;
  const paintSky = (dawn: number, day: number) => {
    const c = skyCv.getContext('2d')!;
    // top / middle / horizon: night (city glow low down), dawn (deep blue over a dusky rose), overcast morning
    const top = mix(mix([4, 6, 11], [22, 34, 58], dawn), [96, 104, 112], day);
    const mid = mix(mix([8, 11, 18], [44, 54, 80], dawn), [120, 126, 132], day);
    const low = mix(mix([26, 20, 18], [104, 82, 84], dawn), [150, 150, 150], day);
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, css(top));
    g.addColorStop(0.55, css(mid));
    g.addColorStop(1, css(low));
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
    skyTex.needsUpdate = true;
  };

  // ---------------------------------------------------------------- far skyline (silhouettes, a few lit windows)
  {
    const r = rng(7);
    const W = 1024;
    const H = 256;
    const base = canvasTexture(L, W, H, (c) => {
      c.clearRect(0, 0, W, H);
      let x = 0;
      while (x < W) {
        const bw = 30 + r() * 70;
        const bh = 50 + r() * 150 + (r() < 0.08 ? 50 : 0);
        c.fillStyle = `rgb(${10 + r() * 6},${11 + r() * 6},${14 + r() * 6})`;
        c.fillRect(x, H - bh, bw, bh);
        // water tank or a chimney on some roofs
        if (r() < 0.25) c.fillRect(x + bw * 0.3, H - bh - 10, 8, 10);
        x += bw - 2;
      }
    });
    textures.push(base);
    const lit = canvasTexture(L, W, H, (c) => {
      c.clearRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) {
        c.fillStyle = r() < 0.8 ? 'rgba(255,196,120,0.9)' : 'rgba(170,200,255,0.8)';
        c.fillRect(r() * W, H - 10 - r() * 160, 2, 3);
      }
    });
    textures.push(lit);
    farBase = plane(110, 27.5, unlit({ map: base, transparent: true, alphaTest: 0.02 }), WX, -2, -45);
    farLit = plane(110, 27.5, unlit({ map: lit, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), WX, -2, -44.9);
  }

  // ---------------------------------------------------------------- the tenement across the street
  // brick front, five floors of windows from the street (y -6.6) up, a fire escape, the roof line at y 9
  const FW = 36;
  const FH = 18;
  const FY0 = -7; // facade bottom
  const fr = rng(31);
  const COLS = 14;
  const ROWS = 6;
  // lit windows: five inside what the bedroom window frames (columns 4-8, rows 1-4 from the top), a few beyond it
  const litCells: { col: number; row: number; warm: boolean }[] = [
    { col: 5, row: 2, warm: true },
    { col: 7, row: 3, warm: true },
    { col: 4, row: 4, warm: false }, // a television left on
    { col: 8, row: 1, warm: true },
    { col: 6, row: 4, warm: true },
  ];
  for (let i = 0; i < 4; i++) litCells.push({ col: Math.floor(fr() * COLS), row: 1 + Math.floor(fr() * (ROWS - 1)), warm: fr() < 0.75 });
  const cellRect = (col: number, row: number, W: number, H: number) => {
    const cw = W / COLS;
    const rh = (H * 0.88) / ROWS;
    return { x: col * cw + cw * 0.28, y: H - (row + 1) * rh + rh * 0.22, w: cw * 0.44, h: rh * 0.52 };
  };
  {
    const W = 1024;
    const H = 512;
    const brick = canvasTexture(L, W, H, (c) => {
      c.fillStyle = '#2a1d18';
      c.fillRect(0, H * 0.12, W, H);
      // brick courses
      for (let y = H * 0.12; y < H; y += 6) {
        c.fillStyle = `rgba(0,0,0,${0.18 + fr() * 0.12})`;
        c.fillRect(0, y, W, 1);
      }
      for (let i = 0; i < 2500; i++) {
        c.fillStyle = `rgba(${90 + fr() * 50},${50 + fr() * 30},${40 + fr() * 20},0.12)`;
        c.fillRect(fr() * W, H * 0.12 + fr() * H, 10, 4);
      }
      // cornice and the roof line
      c.fillStyle = '#18110e';
      c.fillRect(0, H * 0.115, W, 10);
      c.clearRect(0, 0, W, H * 0.115);
      // windows: dark glass, pale stone sills and lintels
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const k = cellRect(col, row, W, H);
          c.fillStyle = '#5d5550';
          c.fillRect(k.x - 3, k.y - 5, k.w + 6, 4);
          c.fillRect(k.x - 4, k.y + k.h, k.w + 8, 4);
          c.fillStyle = '#07090b';
          c.fillRect(k.x, k.y, k.w, k.h);
          c.fillStyle = 'rgba(120,130,140,0.12)'; // a glint of the sky on the glass
          c.fillRect(k.x, k.y, k.w, 3);
          c.fillStyle = '#1b1411'; // sash bar
          c.fillRect(k.x, k.y + k.h / 2 - 1, k.w, 2);
        }
      // fire escape: landings and ladders across three bays
      c.strokeStyle = 'rgba(8,8,8,0.95)';
      c.lineWidth = 2;
      for (let row = 1; row < ROWS; row++) {
        const k = cellRect(5, row, W, H);
        const y = k.y + k.h + 8;
        c.strokeRect(k.x - 40, y - 14, 150, 14);
        for (let x = k.x - 40; x < k.x + 110; x += 8) {
          c.beginPath();
          c.moveTo(x, y - 14);
          c.lineTo(x, y);
          c.stroke();
        }
        c.beginPath();
        c.moveTo(k.x + 95, y);
        c.lineTo(k.x + 70, y + (H * 0.88) / ROWS - 14);
        c.stroke();
      }
    });
    textures.push(brick);
    facade = plane(FW, FH, unlit({ map: brick, transparent: true, alphaTest: 0.02, color: 0x555555 }), WX + 2, FY0 + FH / 2, -14);
    const lit = canvasTexture(L, W, H, (c) => {
      c.clearRect(0, 0, W, H);
      for (const l of litCells) {
        const k = cellRect(l.col, l.row, W, H);
        const g = c.createLinearGradient(0, k.y, 0, k.y + k.h);
        g.addColorStop(0, l.warm ? 'rgba(255,190,110,0.95)' : 'rgba(150,180,255,0.85)');
        g.addColorStop(1, l.warm ? 'rgba(200,120,60,0.9)' : 'rgba(80,110,200,0.8)');
        c.fillStyle = g;
        c.fillRect(k.x, k.y, k.w, k.h);
        // a blind half down in some
        if (l.col % 2 === 0) {
          c.fillStyle = 'rgba(40,24,14,0.85)';
          c.fillRect(k.x, k.y, k.w, k.h * 0.4);
        }
      }
    });
    textures.push(lit);
    facadeLit = plane(FW, FH, unlit({ map: lit, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), WX + 2, FY0 + FH / 2, -13.95);
  }

  // ---------------------------------------------------------------- street lamp glow (sodium), low on the facade
  {
    const glow = canvasTexture(L, 256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 4, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,170,80,0.9)');
      g.addColorStop(0.25, 'rgba(230,130,50,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    });
    textures.push(glow);
    lampGlow = plane(12, 12, unlit({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), WX - 3, -4, -13.9);
  }

  // ---------------------------------------------------------------- snow between the window and the street
  const N = 700;
  const BOX = { x0: WX - 7, x1: WX + 7, y0: -6, y1: 7, z0: -13, z1: -3.4 };
  const pos = new Float32Array(N * 3);
  const sway = new Float32Array(N);
  const sr = rng(99);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = BOX.x0 + sr() * (BOX.x1 - BOX.x0);
    pos[i * 3 + 1] = BOX.y0 + sr() * (BOX.y1 - BOX.y0);
    pos[i * 3 + 2] = BOX.z0 + sr() * (BOX.z1 - BOX.z0);
    sway[i] = sr() * Math.PI * 2;
  }
  const snowGeo = L.track(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flake = canvasTexture(L, 32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });
  textures.push(flake);
  const snowMat = L.track(new THREE.PointsMaterial({ size: 0.05, map: flake, transparent: true, opacity: 0.55, depthWrite: false, fog: false, color: 0xc8d0d4 }));
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  snow.userData.placed = true;
  root.add(snow);
  let time = 0;

  // ---------------------------------------------------------------- the clock
  let shown = -1;
  const setMinutes = (m: number) => {
    const key = Math.floor(m);
    if (key === shown) return;
    shown = key;
    const dawn = smooth(5 * 60 + 40, 6 * 60 + 50, m);
    const day = smooth(6 * 60 + 50, 7 * 60 + 40, m);
    paintSky(dawn, day);
    const light = 0.55 + 0.3 * dawn + 0.15 * day; // the brick: street light and city glow at night, then daylight
    (facade.material as THREE.MeshBasicMaterial).color.setScalar(light);
    (farBase.material as THREE.MeshBasicMaterial).color.setScalar(1 + 3 * dawn + 4 * day);
    // windows go out one by one as it gets light; the street lamp at about 06:55
    (facadeLit.material as THREE.MeshBasicMaterial).opacity = 1 - 0.75 * smooth(6 * 60 + 10, 7 * 60 + 20, m);
    (farLit.material as THREE.MeshBasicMaterial).opacity = 1 - smooth(6 * 60, 7 * 60, m);
    // CHAPTER 02 is here at noon: overcast, far brighter than the room (CHAPTER 01 ends before eight)
    const noon = smooth(9 * 60, 12 * 60, m);
    if (noon > 0) {
      (sky.material as THREE.MeshBasicMaterial).color.setScalar(1 + 2.4 * noon);
      (facade.material as THREE.MeshBasicMaterial).color.setRGB(1 + 6 * noon, 1 + 7.5 * noon, 1 + 8.5 * noon);
      (farBase.material as THREE.MeshBasicMaterial).color.setScalar(5 + 45 * noon);
      facadeLit.visible = farLit.visible = lampGlow.visible = noon < 1;
      haze ??= plane(60, 40, unlit({ color: 0xaeb6bb, transparent: true, opacity: 0, depthWrite: false }), WX, 2, -12);
      (haze.material as THREE.MeshBasicMaterial).opacity = 0.3 * noon;
    }
    (lampGlow.material as THREE.MeshBasicMaterial).opacity = m < 6 * 60 + 55 ? 1 - 0.5 * dawn : 0;
    snowMat.color.setScalar(0.62 + 0.38 * (0.5 * dawn + 0.5 * day));
  };

  const update = (dt: number) => {
    time += dt;
    const p = snowGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      let y = p.getY(i) - dt * (0.35 + (i % 5) * 0.06);
      let x = p.getX(i) + Math.sin(time * 0.7 + sway[i]) * dt * 0.12;
      if (y < BOX.y0) {
        y = BOX.y1;
        x = BOX.x0 + ((i * 7919) % 1000) / 1000 * (BOX.x1 - BOX.x0);
      }
      p.setXY(i, x, y);
    }
    p.needsUpdate = true;
  };

  setMinutes(4 * 60 + 38);
  return { setMinutes, update };
}
