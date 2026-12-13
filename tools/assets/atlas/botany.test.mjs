// RF-3D-02/04, RNF-02/03/05, SRS §7.2. Shared tree assets for Blender and glTF.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sprays, treeMap } from "./botany.mjs";
import { treePrototype } from "./sprayBake.mjs";

for (const kind of ["broad", "conifer", "palm"]) {
  test(kind + " has usable alpha coverage, finite normals and a stable silhouette", () => {
    const map = treeMap(kind);
    assert.equal(map, treeMap(kind));
    const { width, height, data } = map.image;
    assert.equal(width, 512);
    assert.equal(height, 512);
    let solid = 0;
    for (let i=3;i<data.length;i+=4) if (data[i]>127) solid++;
    assert.ok(solid > width*height*.05 && solid < width*height*.92, "verify cutout coverage");
    const geometry = sprays(kind);
    const { position, uv, normal, color } = geometry.attributes;
    for (const attr of [uv, normal, position, color]) {
      assert.equal(attr.count, position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    for (let i=0;i<normal.count;i++) {
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-6);
    }
    assert.ok(uv.array.every(v=>v>=0 && v<=1));
    assert.ok(geometry.index.array.every(v=>v<position.count));
    assert.ok(geometry.index.count/3<=350);
    const again = sprays(kind);
    assert.deepEqual(position.array, again.attributes.position.array);
    const { texture, geometry: near } = treePrototype(kind);
    assert.deepEqual(position.array, near.attributes.position.array);
    const { data: atlas, width: stride, height: rows } = texture.image;
    assert.equal(stride,1024);
    assert.equal(rows,512);
    assert.equal(map.image.width,512);
    assert.ok(near.attributes.uv.array.every((v,i)=>i%2 || (v>0 && v<.5)));
    for(let i=0;i<512;i++) assert.deepEqual(atlas.subarray(4096*i,4096*i+2048),data.subarray(2048*i,2048*(i+1)));
    assert.equal(texture.userData.canopyPlanes.length,4);
    for(const [index,plane] of texture.userData.canopyPlanes.entries()) {
      assert.equal(plane.length,12);
      assert.ok(plane.every(Number.isFinite));
      const x0=512+(index%2)*256, y0=(index>>1)*256;
      let occupied=0;
      for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
        const a=atlas[((y0+y)*stride+x0+x)*4+3];
        if(a>127) occupied++;
        if(x<4 || y<4 || x>251 || y>251) assert.equal(a,0);
      }
      assert.ok(occupied>2000 && occupied<60000,kind+" projection "+index+" coverage "+occupied);
    }
    near.dispose();
    again.dispose();
    geometry.dispose();
  });
}
