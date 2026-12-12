import * as THREE from 'three';

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6BCB5B';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic lawn blades and patches
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(85, 175, 72, 0.45)' : 'rgba(134, 224, 114, 0.35)';
    ctx.fillRect(x, y, 4 + (i % 5), 4 + (i % 4));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPlazaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F3EAD8';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#DFD0B4';
  ctx.lineWidth = 3;
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const offset = (y / step) % 2 === 0 ? 0 : step / 2;
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#EFE3CC' : '#F6EFE0';
      ctx.fillRect((x + offset) % 256, y, step - 2, step - 2);
      ctx.strokeRect((x + offset) % 256, y, step, step);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);

  // Side curbs
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);

  // Center dashed lane markings
  ctx.fillStyle = '#FDE047';
  for (let y = 12; y < 256; y += 48) {
    ctx.fillRect(124, y, 8, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; redraw: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const redraw = () => {
    ctx.clearRect(0, 0, 512, 192);

    // Background panel
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 192);

    // Inner border frame
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 172);

    // Title text (Arabic RTL)
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.font = 'bold 44px Cairo, Tajawal, sans-serif';
    ctx.fillText(title, 256, 72, 460);

    ctx.fillStyle = accentColor;
    ctx.font = '600 26px Tajawal, Cairo, sans-serif';
    ctx.fillText(subtitle, 256, 132, 460);

    tex.needsUpdate = true;
  };

  redraw();

  return { texture: tex, redraw };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
