// RF-3D-02/04, RNF-02/03/05, SRS §7.2. Project each actual tree prototype
// offline. Reuse the same KTX2, instance transforms and albedo at both LODs.
import { sprays, treeMap } from "./botany.mjs";

const prototypes = new Map();
const side = 256;
const width = side * 4;
const height = side * 2;
const margin = 6;
const dot = (v, a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];

function project(geometry, image, pixels, view) {
  const { position, uv, color } = geometry.attributes;
  const { array: faces } = geometry.index;
  const xStart = 512 + (view % 2) * side;
  const yStart = (view >> 1) * side;
  const theta = view * Math.PI / 3;
  const top = view === 3;
  const horizontal = top ? [1, 0, 0] : [Math.cos(theta), 0, Math.sin(theta)];
  const vertical = top ? [0, 0, -1] : [0, 1, 0];
  const normal = top ? [0, 1, 0] : [-Math.sin(theta), 0, Math.cos(theta)];
  const plot = Array.from({length:position.count}, (_, i) => {
    const v = [position.getX(i), position.getY(i), position.getZ(i)];
    return [dot(v,horizontal), dot(v,vertical), dot(v,normal)];
  });
  const min = [0,1,2].map(j => Math.min(...plot.map(p => p[j])));
  const max = [0,1,2].map(j => Math.max(...plot.map(p => p[j])));
  const dx = (max[0] - min[0]) / (side - 2*margin);
  const dy = (max[1] - min[1]) / (side - 2*margin);
  const x0 = min[0] - dx*margin, y0 = min[1] - dy*margin;
  const z = top ? min[2]*.38 + max[2]*.62 : 0;
  const quad = [[0,0],[side,0],[side,side],[0,side]].flatMap(([x,y]) =>
    horizontal.map((v,k) => Number((v*(x0+x*dx)+vertical[k]*(y0+y*dy)+normal[k]*z).toFixed(6))));
  for (const p of plot) {
    p[0] = (p[0]-x0)/dx;
    p[1] = side - (p[1]-y0)/dy;
  }
  const depth = new Float32Array(side * side).fill(-Infinity);
  for (let k=0;k<faces.length;k+=3) {
    const i=faces[k], j=faces[k+1], l=faces[k+2];
    const a=plot[i], b=plot[j], c=plot[l];
    const du=b[0]-a[0], dv=b[1]-a[1], eu=c[0]-a[0], ev=c[1]-a[1];
    const det=du*ev-dv*eu;
    if (Math.abs(det)<.001) continue;
    const left=Math.floor(Math.min(a[0],b[0],c[0])), right=Math.ceil(Math.max(a[0],b[0],c[0]));
    const begin=Math.floor(Math.min(a[1],b[1],c[1])), end=Math.ceil(Math.max(a[1],b[1],c[1]));
    for (let y=begin;y<end;y++) for (let x=left;x<right;x++) {
      const px=x+.5-a[0], py=y+.5-a[1];
      const u=(px*ev-py*eu)/det, v=(py*du-px*dv)/det, w=1-u-v;
      if (u<0 || v<0 || w<0) continue;
      const d=a[2]*w+b[2]*u+c[2]*v;
      if (d<=depth[y*side+x]) continue;
      const s=Math.round((uv.getX(i)*w+uv.getX(j)*u+uv.getX(l)*v)*(image.width-1));
      const t=Math.round((uv.getY(i)*w+uv.getY(j)*u+uv.getY(l)*v)*(image.height-1));
      const sample=(t*image.width+s)*4;
      if (image.data[sample+3]<82) continue;
      depth[y*side+x]=d;
      const glow=Math.sqrt(color.getX(i)*w+color.getX(j)*u+color.getX(l)*v);
      // The overlapping sprays shade one another. Keep depth in the
      // projection so gaps look like gaps even when only eight faces remain.
      const light=glow*(.77+.27*(d-min[2])/(max[2]-min[2]));
      const ptr=((yStart+y)*width+xStart+x)*4;
      for(let q=0;q<3;q++) pixels[ptr+q]=Math.min(255,Math.round(image.data[sample+q]*light));
      pixels[ptr+3]=255;
    }
  }
  return quad;
}

export function treePrototype(kind) {
  if (!prototypes.has(kind)) {
    const geometry=sprays(kind);
    const original=treeMap(kind);
    const rgba=new Uint8Array(width*height*4);
    for(let i=0;i<height;i++) {
      const line=original.image.data.subarray(512*i*4,512*(i+1)*4);
      rgba.set(line,i*width*4);
      for(let x=512;x<width;x++) rgba.set([154,171,135,0],(i*width+x)*4);
    }
    const planes=[0,1,2,3].map(i=>project(geometry,original.image,rgba,i));
    const { uv }=geometry.attributes;
    for(let i=0;i<uv.count;i++) uv.setX(i,(uv.getX(i)*511+.5)/width);
    // DataTexture.clone() shares the source. Never replace the fine tile.
    const texture=new original.constructor(rgba,width,height);
    texture.colorSpace=original.colorSpace;
    texture.generateMipmaps=true;
    texture.minFilter=original.minFilter;
    texture.magFilter=original.magFilter;
    texture.needsUpdate=true;
    texture.userData.canopyPlanes=planes;
    prototypes.set(kind,{geometry,texture});
  }
  const { geometry, texture }=prototypes.get(kind);
  return { geometry:geometry.clone(), texture };
}
