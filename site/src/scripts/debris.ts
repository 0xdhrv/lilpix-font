import * as THREE from 'three';

/** Sparks and smoke, in the same cubes the costumes are made of. */

interface Bit { at: THREE.Vector3; speed: THREE.Vector3; spin: number; size: number; age: number; life: number }
const MOST = 190;
const SPARKS = ['#fff3c4', '#ffd23f', '#ff8a1f', '#ff4d1a'];
const SMOKE = ['#3a3a3e', '#56565b', '#77777c', '#97979b'];

export function createDebris(scene: THREE.Scene) {
  const make = (material: THREE.Material, colors: string[]) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, MOST);
    mesh.frustumCulled = false;
    mesh.count = 0;
    for (let i = 0; i < MOST; i++) mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]!));
    scene.add(mesh);
    return { mesh, bits: [] as Bit[] };
  };
  const sparks = make(new THREE.MeshBasicMaterial({ toneMapped: false }), SPARKS);
  const smoke = make(new THREE.MeshStandardMaterial({ roughness: 1 }), SMOKE);

  const any = (from: number, to: number) => from + Math.random() * (to - from);
  const place = new THREE.Object3D();

  function step(kind: typeof sparks, dt: number, move: (b: Bit) => void, size: (b: Bit, t: number) => number) {
    for (const b of kind.bits) { b.age += dt; move(b); b.at.addScaledVector(b.speed, dt); }
    kind.bits = kind.bits.filter((b) => b.age < b.life);
    kind.bits.forEach((b, i) => {
      place.position.copy(b.at);
      place.rotation.set(b.spin * b.age, b.spin * b.age * 0.7, 0);
      place.scale.setScalar(size(b, b.age / b.life));
      place.updateMatrix();
      kind.mesh.setMatrixAt(i, place.matrix);
    });
    kind.mesh.count = kind.bits.length;
    kind.mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    spark(from: THREE.Vector3, count: number) {
      for (let i = 0; i < count && sparks.bits.length < MOST; i++) {
        sparks.bits.push({ at: from.clone(), speed: new THREE.Vector3(any(-9, 9), any(3, 16), any(0, 9)), spin: any(-14, 14), size: any(0.14, 0.34), age: 0, life: any(0.45, 1.1) });
      }
    },
    /** `spread` is how far around the point the puffs start. */
    puff(from: THREE.Vector3, count: number, spread = 0.6, size = 1) {
      for (let i = 0; i < count && smoke.bits.length < MOST; i++) {
        const off = new THREE.Vector3(any(-1, 1), any(-1, 1), any(-1, 1)).multiplyScalar(spread);
        smoke.bits.push({ at: from.clone().add(off), speed: new THREE.Vector3(off.x * 0.5 + any(-0.5, 0.5), any(1.6, 3.6), off.z * 0.5), spin: any(-1.4, 1.4), size: any(0.5, 1.2) * size, age: 0, life: any(0.8, 1.7) });
      }
    },
    /** Moves everything on. True while there is anything in the air. */
    step(dt: number) {
      if (!sparks.bits.length && !smoke.bits.length) return false;
      step(sparks, dt, (b) => {
        b.speed.y -= 34 * dt;
        if (b.at.y < 0.15 && b.speed.y < 0) { b.speed.y *= -0.4; b.speed.x *= 0.6; b.speed.z *= 0.6; }
      }, (b, t) => b.size * (1 - t));
      step(smoke, dt, (b) => { b.speed.multiplyScalar(1 - 0.7 * dt); }, (b, t) => b.size * Math.min(1, t * 5) * (t < 0.5 ? 1 : 2 * (1 - t)));
      return true;
    },
  };
}
