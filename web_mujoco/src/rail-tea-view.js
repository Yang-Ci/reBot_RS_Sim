import * as THREE from 'three';

// Visual liquid only: poses and the fill fraction come from the task controller.
export function createRailTeaVisuals(scene) {
  const ceramic = new THREE.MeshPhysicalMaterial({ color: 0xe1e9dd, roughness: .23, clearcoat: .8, side: THREE.DoubleSide });
  const water = new THREE.MeshPhysicalMaterial({ color: 0x9f681c, roughness: .18, transparent: true, opacity: .78, metalness: .05, side: THREE.DoubleSide });
  const profile = [[0,0],[.020,0],[.023,.004],[.025,.042],[.024,.046],[.0215,.044],[.0195,.006],[0,.006]].map(([r,z]) => new THREE.Vector2(r,z));
  const cupGeometry = new THREE.LatheGeometry(profile, 48); cupGeometry.rotateX(Math.PI / 2);
  const cup = new THREE.Mesh(cupGeometry, ceramic); cup.position.set(.05,-.33,-.0634); cup.castShadow = cup.receiveShadow = true;
  const surface = new THREE.Mesh(new THREE.CircleGeometry(.0205,48), water); surface.position.set(.05,-.33,-.057); surface.visible = false;
  const potSurface = new THREE.Mesh(new THREE.CircleGeometry(.040,48), water.clone());
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(.0017,.0022,1,12),water.clone()); stream.visible = false;
  scene.add(cup, surface, potSurface, stream);
  const pot = new THREE.Vector3(), q = new THREE.Quaternion(), top = new THREE.Vector3(), bottom = new THREE.Vector3(), direction = new THREE.Vector3();
  function update(state) {
    if (!state) return;
    const fill = Math.max(0, Math.min(1, state.cupFill));
    surface.visible = fill > .001; surface.position.z = -.057 + fill * .030;
    pot.fromArray(state.pot); q.fromArray(state.potQuaternion);
    potSurface.position.set(0,0,.048-fill*.012).applyQuaternion(q).add(pot); potSurface.quaternion.copy(q);
    stream.visible = state.flowing && !state.paused;
    if (stream.visible) {
      top.fromArray(state.spout); bottom.set(state.cupTarget[0], state.cupTarget[1], surface.position.z);
      direction.subVectors(bottom, top); stream.position.copy(top).addScaledVector(direction,.5);
      stream.scale.set(1,direction.length(),1); stream.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    }
  }
  return { update, dispose() { for (const mesh of [cup,surface,potSurface,stream]) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } } };
}
