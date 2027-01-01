import * as THREE from 'three';

export function glowTex(stops) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d'),
    gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(function (s) {
    gr.addColorStop(s[0], s[1]);
  });
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(cv);
}
export function glowSprite(size, tex) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  sp.scale.set(size, size, 1);
  return sp;
}
