import * as THREE from "three";
import { TAU, clamp01, ease } from "./titleMotion";

// Local, seeded effects. Watching a celebration must not change the save RNG.
function noise(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function painted(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function plumeTexture(solid = false) {
  const sample = noise(431);
  return painted(128, 128, g => {
    for (let i = 0; i < (solid ? 1 : 52); i++) {
      const r = solid ? 63 : 15 + 18 * sample();
      const a = sample() * TAU, d = solid ? 0 : sample() * 32;
      const x = 64 + d * Math.cos(a), y = 64 + d * Math.sin(a);
      const gradient = g.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, solid ? "#fff" : "#ffffff42");
      gradient.addColorStop(.52, solid ? "#ffffff49" : "#ffffff1b");
      gradient.addColorStop(1, "#ffffff00");
      g.fillStyle = gradient;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

function trackTexture() {
  const random = noise(47);
  return painted(2048, 1024, (g, w, h) => {
    const asphalt = g.createImageData(w, h);
    for (let i = 0; i < asphalt.data.length; i += 4) {
      const v = 55 + random() * 17 + (random() - .5) * 11;
      asphalt.data[i] = v;
      asphalt.data[i + 1] = v + 3;
      asphalt.data[i + 2] = v + 9;
      asphalt.data[i + 3] = 255;
    }
    g.putImageData(asphalt, 0, 0);
    for (let i = 0; i < 1100; i++) {
      g.fillStyle = `rgba(5,12,22,${.038 * random()})`;
      g.fillRect(0, random() * h, w, 1 + random() * 6);
    }
    g.fillStyle = "#ecedf0";
    g.fillRect(0, 81, w, 8);
    g.fillRect(0, h - 89, w, 8);
    for (let k = -2; k <= 2; k++) for (const side of [-1, 1]) {
      const x = w / 2 + k * 410 + 169 * side, y = h / 2 + side * 177;
      g.fillStyle = "#c8cbce";
      g.fillRect(x, y - 79, 6, 158);
      g.fillRect(x - 86, y - 79, 88, 6);
      g.fillRect(x - 86, y + 73, 88, 6);
      g.fillStyle = "#e7b533";
      g.fillRect(x - 40, y - 46, 5, 92);
    }
    g.fillStyle = "#e8e7e2";
    g.fillRect(740, 84, 36, h - 168);
    g.fillStyle = "#1a1b22";
    for (let i = 0; i < 61; i++) g.fillRect(744 + (i % 2) * 14, 86 + i * 14, 14, 14);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = "rgba(10,12,18,.047)";
      g.fillRect(0, 297 + random() * 61, w, 3 + random() * 4);
    }
  });
}

// Pit board inspired by the black and gold boards held at the line.
// The lettering is rendered into the board to keep the optical perspective.
function championBoard(year, labels) {
  return painted(512, 896, (g, w, h) => {
    const ink = g.createLinearGradient(0, 0, w, h);
    ink.addColorStop(0, "#253148");
    ink.addColorStop(.45, "#070e19");
    ink.addColorStop(1, "#18233b");
    g.fillStyle = ink;
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.strokeStyle = "#dba947";
    g.lineWidth = 6;
    g.strokeRect(13, 13, w - 26, h - 26);
    const gold = g.createLinearGradient(0, 0, w, h);
    ["#efb539", "#fff4be", "#c49b4c", "#fff4cd", "#f7be37"].forEach((c, i) => gold.addColorStop(i / 4, c));
    g.fillStyle = gold;
    g.font = "900 italic 53px Archivo, sans-serif";
    g.fillText("OVERCUT", 256, 96);
    for (const sign of [-1, 1]) {
      g.save();
      g.translate(256, 410);
      g.scale(sign, 1);
      const leaf = (x, y, rotation, scale) => {
        g.save();
        g.translate(x, y);
        g.rotate(rotation);
        g.scale(scale, scale);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(-10, -48, 62, -72);
        g.quadraticCurveTo(53, -20, 0, 0);
        g.fill();
        g.restore();
      };
      for (let i = 0; i < 4; i++) {
        leaf(58 + i * 35, 285 - i * 37, .52 - i * .12, .85);
        leaf(147 - i * 30, -101 - i * 35, -1.05 - i * .25, .75);
      }
      g.restore();
    }
    g.font = "900 66px Arial,sans-serif";
    g.fillText(labels.stars, 256, 298, 190);
    g.font = "900 83px Archivo, sans-serif";
    g.fillStyle = "#fffdf3";
    g.fillText(labels.top, 256, 403, 450);
    g.fillStyle = gold;
    g.fillText(labels.bottom, 256, 487, 450);
    g.font = "900 107px Archivo, sans-serif";
    g.fillText(String(year), 256, 592, 360);
    g.fillRect(54, 735, 404, 4);
    g.fillStyle = "#fffdf9";
    g.font = "800 49px Archivo, sans-serif";
    g.fillText(labels.team.toUpperCase(), 256, 821, 432);
  });
}

function eventWall(team, year) {
  return painted(1024, 176, (g, w, h) => {
    g.fillStyle = "#091127";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffca22";
    g.fillRect(0, 0, w, 8);
    g.fillStyle = "#fbf6ea";
    g.font = "900 italic 79px Archivo,sans-serif";
    g.fillText("OVERCUT", 48, 115);
    g.fillStyle = team.color || "#ffca22";
    for (let i = 0; i < 3; i++) {
      const x = 494 + i * 29;
      g.beginPath(); g.moveTo(x, 130); g.lineTo(x + 33, 54); g.lineTo(x + 53, 54); g.lineTo(x + 20, 130); g.fill();
    }
    g.fillStyle = "#e8bd54";
    g.font = "850 65px Archivo,sans-serif";
    g.fillText("★  " + year, 674, 112);
  });
}

function bursts(scene, halo, team) {
  const random = noise(72);
  const palette = ["#ffb741", "#fff3c9", team.color, "#ffd279"];
  const objects = palette.map((color, i) => {
    const count = 57;
    const geometry = new THREE.BufferGeometry();
    const points = new Float32Array(count * 3);
    const positions = new THREE.BufferAttribute(points, 3);
    geometry.setAttribute("position", positions);
    const material = new THREE.PointsMaterial({ size: .38, map: halo, depthWrite: false, transparent: true,
      blending: THREE.AdditiveBlending, color, toneMapped: false });
    const stars = new THREE.Points(geometry, material);
    stars.frustumCulled = false;
    stars.position.set(-12.2 + i * 4.4, 4.71 + (i % 2) * .63, -13);
    scene.add(stars);
    const velocities = Array.from({ length: count }, () => {
      const a = random() * TAU, b = Math.acos(1 - 2 * random()), v = 3.4 + random() * 3.5;
      return [v * Math.sin(b) * Math.cos(a), v * Math.cos(b), v * Math.sin(b) * Math.sin(a)];
    });
    return time => {
      const age = (time + .49 + i * .74) % 2.98;
      stars.visible = age < 1.83;
      if (!stars.visible) return;
      const flight = (1 - Math.exp(-1.6 * age)) / 1.6;
      velocities.forEach(([x, y, z], n) => positions.setXYZ(n, x * flight, y * flight - 1.28 * age * age, z * flight));
      positions.needsUpdate = true;
      material.opacity = 1 - ease(age / 1.83);
      material.size = .25 + .4 * Math.exp(-3.2 * age);
    };
  });
  return time => objects.forEach(update => update(time));
}

// A handful of instanced draws for all the rows in the stands. A few
// cameras in the crowd flash out of phase with the fireworks.
function grandstand(stage, box, halo, team) {
  const rand = noise(79);
  const concrete = new THREE.MeshStandardMaterial({ color: "#162035", roughness: .9 });
  const trim = new THREE.MeshStandardMaterial({ color: "#283142", metalness: .45, roughness: .38 });
  const strip = new THREE.MeshBasicMaterial({ color: "#91a5ba" });
  const rows = 7, seats = 59, total = rows * seats;
  const shirts = [team.color, "#e5ba6b", "#dce4ef", "#4372a3", "#151d29", team.color, "#454e66"];
  const faces = ["#e6b084", "#ad785e", "#8d5b44", "#613d2a", "#e7b791"];
  const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(.186, .135, .45, 6), new THREE.MeshLambertMaterial(), total);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(.115, 7, 5), new THREE.MeshLambertMaterial(), total);
  const sleeves = new THREE.InstancedMesh(new THREE.CylinderGeometry(.053, .071, .47, 5), new THREE.MeshLambertMaterial(), total * 2);
  const hats = new THREE.InstancedMesh(new THREE.SphereGeometry(.123, 6, 4, 0, TAU, 0, 1.53), new THREE.MeshLambertMaterial(), total);
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.009, .009, .96, 4), trim, 28);
  const cloth = new THREE.PlaneGeometry(.64, .403, 8, 2);
  const vertices = cloth.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setZ(i, .059 * Math.sin(vertices.getX(i) * 16 + vertices.getY(i) * 3.8));
  }
  cloth.computeVertexNormals();
  const flags = new THREE.InstancedMesh(cloth, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 28);
  const flashes = [];
  let people = 0, fans = 0;
  const dummy = new THREE.Object3D();
  for (let r = 0; r < rows; r++) {
    const z = -8.84 - .78 * r, h = .46 + .435 * r;
    box(40, h, .78, 0, h / 2, z, concrete);
    box(40, .044, .07, 0, h, z + .37, trim);
    for (let j = 0; j < seats; j++) {
      if (j % 14 === 0 || rand() < .091) continue;
      const x = (j - 29) * .66 + (rand() - .5) * .15;
      const y = h + .82 + rand() * .24;
      const tone = .08 + rand() * .15;
      dummy.position.set(x, y - .3, z);
      dummy.rotation.set(0, -x * .027, (rand() - .5) * .15);
      dummy.scale.set(.95 + rand() * .26, 1, 1);
      dummy.updateMatrix();
      body.setMatrixAt(people, dummy.matrix);
      const shirt = new THREE.Color(shirts[Math.floor(rand() * shirts.length)]).multiplyScalar(tone);
      body.setColorAt(people, shirt);
      dummy.position.y = y;
      dummy.scale.set(1, 1.24, 1);
      dummy.updateMatrix();
      head.setMatrixAt(people, dummy.matrix);
      head.setColorAt(people, new THREE.Color(faces[j % faces.length]).multiplyScalar(tone));
      dummy.position.y += .027;
      hats.setMatrixAt(people, dummy.matrix);
      hats.setColorAt(people, j % 3 === 0 ? shirt : new THREE.Color("#201917"));
      const flag = rand() < .059 && fans < 28;
      for (let side = 0; side < 2; side++) {
        const raised = flag || (j * 33 + r * 17 + side * 4) % 13 < 5;
        const sign = side ? 1 : -1;
        dummy.rotation.set(raised ? .22 : -.3, 0, sign * (raised ? -.48 : .22));
        dummy.position.set(x + sign * (raised ? .26 : .19), y - (raised ? .02 : .39), z + .03);
        dummy.scale.set(1, raised ? 1.19 : .98, 1);
        dummy.updateMatrix();
        sleeves.setMatrixAt(2 * people + side, dummy.matrix);
        sleeves.setColorAt(2 * people + side, shirt);
      }
      people++;
      if (flag) {
        dummy.position.set(x - .24, y + .23, z + .06);
        dummy.rotation.set(0, 0, .09);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        poles.setMatrixAt(fans, dummy.matrix);
        dummy.position.set(x + .026, y + .47, z + .05);
        dummy.rotation.set(.16, -.25 + rand() * .44, rand() * .56 - .27);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flags.setMatrixAt(fans, dummy.matrix);
        flags.setColorAt(fans, new THREE.Color(fans % 5 ? team.color : "#ffcf31").multiplyScalar(.55));
        fans++;
      } else if (rand() < .07) flashes.push([x, y, z + .2]);
    }
  }
  body.count = head.count = hats.count = people;
  sleeves.count = 2 * people;
  flags.count = poles.count = fans;
  const crowd = [body, head, hats, sleeves, flags, poles];
  stage.add(...crowd);
  box(40, .24, .32, 0, 3.6, -14.1, concrete);
  box(40, .034, .04, 0, 3.62, -13.91, strip);
  for (let i = -3; i <= 3; i++) {
    box(.053, 1.1, .05, i * 6.55, 1.43, -8.01, trim);
  }
  box(40, .04, .045, 0, 1.98, -8.01, trim);
  const spark = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(flashes.flat(), 3);
  spark.setAttribute("position", positions);
  const camera = new THREE.Points(spark, new THREE.PointsMaterial({ size: .7, color: "#e5edff", map: halo,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  camera.frustumCulled = false;
  stage.add(camera);
  return {
    dispose: () => crowd.forEach(batch => batch.dispose()),
    update(t) {
      flashes.forEach(([x, y, z], i) => positions.setXYZ(i, x, (t * .38 + i * .618) % 1 < .049 ? y : -10, z));
      positions.needsUpdate = true;
    },
  };
}

export function finishStraight(scene, { year, team, labels, pair }) {
  // Stage is separate from cached cars and figures. Only the stage owns its
  // geometries and textures, so disposal never invalidates the race assets.
  const stage = new THREE.Group();
  scene.add(stage);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 16), new THREE.MeshStandardMaterial({
    map: trackTexture(), roughness: .8, metalness: .05,
  }));
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  stage.add(floor);
  const box = (w, h, d, x, y, z, material) => {
    const obj = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    obj.position.set(x, y, z);
    stage.add(obj);
    return obj;
  };
  const beam = new THREE.MeshStandardMaterial({ color: "#354251", metalness: .45, roughness: .46 });
  const lamp = new THREE.MeshBasicMaterial({ color: "#f4fbff", toneMapped: false });
  const wall = new THREE.MeshBasicMaterial({ map: eventWall(team, year) });
  const halo = plumeTexture(true);
  for (let i = -3; i < 3; i++) {
    const x = i * 7 + 3.5;
    box(6.99, 1.17, .35, x, .58, -7, wall);
    if (x > -7) box(6.99, 1.17, .32, -13.6, .58, x, wall).rotation.y = Math.PI / 2;
    box(.055, 4, .055, x, 2.25, -7, beam);
  }
  for (let i = 0; i < 4; i++) {
    const x = -12 + i * 7.6, z = -7.6;
    box(.12, 6.85, .12, x, 3.3, z, beam);
    for (let j = 0; j < 3; j++) box(1.95, .15, .16, x, 6.1 + j * .2, z, lamp);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false,
      color: "#d4eaff", opacity: .46, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.position.set(x, 6.3, z + .15);
    glow.scale.set(5.8, 3.2, 1);
    stage.add(glow);
  }
  const audience = grandstand(stage, box, halo, team);
  const board = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.82, .095), new THREE.MeshBasicMaterial({ map: championBoard(year, labels), toneMapped: false }));
  panel.position.y = .97;
  panel.castShadow = true;
  board.add(panel);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.14, .12, .55), beam);
  base.position.y = .06;
  board.add(base);
  board.position.set(pair ? 2.73 : 2.43, 0, pair ? -2.35 : -1.54);
  board.rotation.y = .31;
  stage.add(board);
  const fire = bursts(stage, halo, team);
  return { stage, dispose: audience.dispose, update(time, photo) {
    audience.update(time);
    board.visible = photo;
    fire(time);
  } };
}

export function flyingGold(stage, team) {
  const random = noise(31), count = 164;
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(.032, .077),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count);
  confetti.frustumCulled = false;
  const palette = ["#f5bb34", "#ffedac", team.color, "#ebeef0"].map(c => new THREE.Color(c));
  const bits = Array.from({ length: count }, (_, i) => {
    confetti.setColorAt(i, palette[i % palette.length]);
    return [random() * 12 - 6, random() * 5, random() * 6.5 - 4.8, 1 + random(), TAU * random()];
  });
  stage.add(confetti);
  const dummy = new THREE.Object3D();
  return { dispose: () => confetti.dispose(), update(t, photo) {
    confetti.visible = photo;
    if (!photo) return;
    bits.forEach(([x, y, z, speed, phase], i) => {
      const angle = speed * t;
      dummy.position.set(x + .24 * Math.sin(angle * 2 + phase), 5 - (y + angle * .9) % 5, z);
      dummy.rotation.set(phase + 2.2 * angle, angle, phase + 1.7 * angle);
      dummy.scale.setScalar(clamp01(dummy.position.y * 5));
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
  } };
}
