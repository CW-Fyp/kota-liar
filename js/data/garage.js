// Katalog garaj (paparan & prestasi). Harga sahih disemak di pelayan (api/catalog.php).
export const CARS = {
  asas:  { name: 'Liar S',        price: 0,     desc: 'Kereta asas. Seimbang.',                tune: { accel: 1.0,  top: 1.0,  grip: 1.0,  steer: 1.0 } },
  drift: { name: 'Liar X Drift',  price: 4000,  desc: 'Mudah gelincir, stereng tajam.',        tune: { accel: 1.1,  top: 1.02, grip: 0.8,  steer: 1.2 } },
  turbo: { name: 'Liar R Turbo',  price: 6500,  desc: 'Pecutan ganas.',                         tune: { accel: 1.35, top: 1.12, grip: 1.0,  steer: 1.0 } },
  gt:    { name: 'Liar GT',       price: 9000,  desc: 'Laju & cengkaman kuat.',                 tune: { accel: 1.25, top: 1.18, grip: 1.25, steer: 1.05 } },
  hyper: { name: 'Liar Hyper',    price: 20000, desc: 'Paling laju di Kota Liar.',              tune: { accel: 1.55, top: 1.32, grip: 1.2,  steer: 1.05 } },
};
export const FINISHES = {
  kilat:   { name: 'Kilat',    price: 0,    mat: { metalness: 0.6, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0 } },
  matte:   { name: 'Matte',    price: 1500, mat: { metalness: 0.2, roughness: 0.75, clearcoat: 0, clearcoatRoughness: 0.5, iridescence: 0 } },
  mutiara: { name: 'Mutiara',  price: 3000, mat: { metalness: 0.5, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.9 } },
  krom:    { name: 'Krom',     price: 7500, mat: { metalness: 1.0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.0, iridescence: 0 } },
};
export function applyFinish(paintMat, finishKey) {
  const f = FINISHES[finishKey] || FINISHES.kilat;
  Object.assign(paintMat, f.mat); paintMat.needsUpdate = true;
}
