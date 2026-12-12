/** RF-3D-03/04, RNF-02/07. Surveyed blank fascia on the Sepang pit straight. */
import * as THREE from "three";

// The advertising panels on either side have their own art. Only use the
// untextured, empty centre face. Validate both corners on a fresh export.
export function sepangFascia(scene, anisotropy) {
  if (typeof document === "undefined") return null;
  let board;
  scene.updateMatrixWorld(true);
  scene.traverse(node => {
    if (node.material?.name !== "Merged_materials" || node.material.map) return;
    const { index, attributes } = node.geometry;
    if (index?.count !== 460308 || attributes.position.count !== 241349) return;
    const face = triangle => [0, 1, 2].map(k => new THREE.Vector3()
      .fromBufferAttribute(attributes.position, index.getX(triangle * 3 + k)).applyMatrix4(node.matrixWorld));
    const [right, top, left] = face(93355);
    if (left.distanceTo(new THREE.Vector3(39.63, 8.475, 11.855)) > 0.02 ||
        right.distanceTo(new THREE.Vector3(41.011, 8.475, 28.429)) > 0.02) return;
    const [farRight, farLeft, farBottom] = face(60332);
    const far = farLeft.distanceTo(new THREE.Vector3(173.131, 11.613, -15.265)) < 0.02 &&
      farRight.distanceTo(new THREE.Vector3(175.391, 11.613, -4.844)) < 0.02;
    board = { left, right, top, far, farRight, farLeft, farBottom };
  });
  if (!board) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 208;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, "#203949");
  bg.addColorStop(1, "#0b1724");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#35decb";
  ctx.fillRect(0, 193, 1536, 8);
  ctx.save();
  ctx.transform(1, 0, -0.23, 1, 25, 0);
  for (const end of [0, 1326]) {
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        if ((x + y) % 2) continue;
        ctx.fillStyle = x % 2 ? "#89fff2" : "#31b4ab";
        ctx.fillRect(end + 42 * x, 42 * y - 10, 42, 42);
      }
    }
  }
  ctx.textAlign = "center";
  ctx.font = "900 125px Arial, sans-serif";
  ctx.fillStyle = "#f4fcff";
  ctx.fillText("SEPANG", 484, 143, 490);
  ctx.fillStyle = "#58e9d9";
  ctx.fillText("OVERCUT", 1056, 143, 540);
  ctx.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const { left, right, top } = board;
  const across = right.clone().sub(left);
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(across.length() + 2 * 4.66, top.distanceTo(left)),
    new THREE.MeshStandardMaterial({ map, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  );
  surface.name = "sepang-pit-fascia";
  surface.position.lerpVectors(right, top, 0.5);
  surface.rotation.y = -Math.atan2(across.z, across.x);
  surface.translateZ(0.085);
  surface.receiveShadow = true;
  scene.add(surface);
  // A second face sits 135 m farther back and is partly obscured by the
  // main board. Tile the flag from the atlas so no lettering is cut off.
  let rear;
  if (board.far) {
    const { farLeft, farRight, farBottom } = board;
    const edge = farRight.clone().sub(farLeft);
    const plane = new THREE.PlaneGeometry(edge.length(), farLeft.distanceTo(farBottom), 5, 1);
    const uv = plane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, i % 2 ? 0.12 : 0.012);
    rear = new THREE.Mesh(plane, surface.material);
    rear.name = "sepang-rear-fascia";
    rear.position.lerpVectors(farRight, farBottom, 0.5);
    rear.rotation.y = -Math.atan2(edge.z, edge.x);
    rear.translateZ(0.055);
    scene.add(rear);
  }
  return () => {
    if (rear) {
      scene.remove(rear);
      rear.geometry.dispose();
    }
    scene.remove(surface);
    surface.material.dispose();
    surface.geometry.dispose();
    map.dispose();
  };
}
