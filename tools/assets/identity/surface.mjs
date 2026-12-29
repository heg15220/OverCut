/** Authoring-only 3D decal support. Project across disconnected UV charts
 * without ever exporting the mesh. Coordinates (transverse, height, station)
 * in metres, origin at the rear axle, station positive toward the nose.
 * RF-3D-01/02/04/05/06. Only uncompressed Blender body meshes are sampled.
 */
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../../..');
const cache=path.resolve(root,'outputs/OverCut-Libreas-20261229/backup/tools/assets/.cache');
const ext=path.resolve(here,'../.cache/identity/external');
const digest=b=>createHash('sha256').update(b).digest('hex');
const dict=new Map([[5121,Uint8Array],[5123,Uint16Array],[5125,Uint32Array],[5126,Float32Array]]);
const dim={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};

function bodies(meta){
  const source=meta.sources[0];
  const file=path.resolve(cache,source.path);
  if(!file.startsWith(cache+path.sep))throw Error('Not a local body');
  const bytes=fs.readFileSync(file);
  const end=20+bytes.readUInt32LE(12);
  const g=JSON.parse(bytes.subarray(20,end).toString('utf8'));
  const read=i=>{
    const a=g.accessors[i],bv=g.bufferViews[a.bufferView],type=dict.get(a.componentType);
    if(!type||bv.buffer!==0||a.sparse||a.normalized||(bv.byteStride&&bv.byteStride!==dim[a.type]*type.BYTES_PER_ELEMENT))
      throw Error('Unsupported attribute in '+file);
    return new type(bytes.buffer,bytes.byteOffset+end+8+(bv.byteOffset||0)+(a.byteOffset||0),a.count*dim[a.type]);
  };
  if(digest(bytes.subarray(source.offset,source.offset+source.length))!==meta.sha256)throw Error('Mismatched surface '+file);
  const records=[];
  for(const node of g.nodes.filter(n=>n.mesh!==undefined)){
    const wheel=node.name!=='body';
    const parent=wheel&&g.nodes.find(n=>n.children?.includes(g.nodes.indexOf(node)));
    if(wheel&&(!parent||parent.matrix||parent.rotation||parent.scale))throw Error('Non-canonical wheel');
    if(node.matrix||node.rotation||node.translation||node.scale)throw Error('Non-canonical body in '+file);
    for(const p of g.meshes[node.mesh].primitives){
      const texture=g.materials[p.material].pbrMetallicRoughness?.baseColorTexture;
      if(!texture||g.textures[texture.index].source!==source.index)continue;
      if(p.mode!==undefined&&p.mode!==4)throw Error('Unsupported primitive');
      const sampler=g.samplers?.[g.textures[texture.index].sampler]||{};
      const transform=texture.extensions?.KHR_texture_transform||{};
      const uv=read(p.attributes['TEXCOORD_'+(transform.texCoord??texture.texCoord??0)]).slice();
      const theta=transform.rotation||0;
      const [x,y]=transform.offset||[0,0],[sx,sy]=transform.scale||[1,1];
      for(let i=0;i<uv.length;i+=2){
        const u=uv[i]*sx,t=uv[i+1]*sy;
        uv[i]=x+Math.cos(theta)*u-Math.sin(theta)*t;
        uv[i+1]=y+Math.sin(theta)*u+Math.cos(theta)*t;
      }
      const vertices=read(p.attributes.POSITION).slice();
      if(parent?.translation)for(let i=0;i<vertices.length;i++)vertices[i]+=parent.translation[i%3];
      records.push({vertices,uv,idx:read(p.indices),sampler,wheel});
    }
  }
  if(!records.length)throw Error('No matching body for '+meta.id);
  return records.some(r=>!r.wheel)?records.filter(r=>!r.wheel):records;
}

// Rasterise the UV triangles. A texture may be stored in a different tile
// for every piece. Include the border pixels across each repeat seam. Reject
// degenerate UVs (often deliberate stock flat colours) and pad by nearest
// chart, so texture filtering never bleeds letters from the previous livery.
export function surface(meta,w,h,pad=3,accept=null){
  const xyz=new Float32Array(w*h*3),mask=new Uint8Array(w*h);
  const n=w*h,winding=new Uint8Array(n),charts=bodies(meta);
  for(const {vertices:v,uv,idx,sampler} of charts){
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const ox=uv[2*a]*w-.5,oy=uv[2*a+1]*h-.5;
      const bx=uv[2*b]*w-.5-ox,by=uv[2*b+1]*h-.5-oy;
      const cx=uv[2*c]*w-.5-ox,cy=uv[2*c+1]*h-.5-oy;
      const det=bx*cy-cx*by;
      if(Math.abs(det)<.01||Math.abs(bx)>w||Math.abs(cx)>w||Math.abs(by)>h||Math.abs(cy)>h)continue;
      const minI=Math.ceil(ox+Math.min(0,bx,cx)),maxI=Math.floor(ox+Math.max(0,bx,cx));
      const minJ=Math.ceil(oy+Math.min(0,by,cy)),maxJ=Math.floor(oy+Math.max(0,by,cy));
      const den=1/det;
      for(let j=minJ;j<=maxJ;j++){
        if(sampler.wrapT===33071&&(j<0||j>=h))continue;
        const flipT=sampler.wrapT===33648&&!!(Math.floor(j/h)&1);
        const y=(j%h+h)%h,row=(flipT?h-1-y:y)*w;
        for(let l=minI;l<=maxI;l++){
          const u=((l-ox)*cy-(j-oy)*cx)*den;
          const t=((j-oy)*bx-(l-ox)*by)*den;
          if(u<-.00001||t<-.00001||u+t>1.00001)continue;
          if(sampler.wrapS===33071&&(l<0||l>=w))continue;
          const flipS=sampler.wrapS===33648&&!!(Math.floor(l/w)&1);
          const x=(l%w+w)%w,at=row+(flipS?w-1-x:x);
          const r=1-u-t;
          if(accept&&!accept(at, r*v[3*a]+u*v[3*b]+t*v[3*c],
             r*v[3*a+1]+u*v[3*b+1]+t*v[3*c+1],-(r*v[3*a+2]+u*v[3*b+2]+t*v[3*c+2])))continue;
          mask[at]=1;
          winding[at]|=(det>0)!==(flipS!==flipT)?1:2;
          for(let k=0;k<3;k++)xyz[at*3+k]=(k===2?-1:1)*(r*v[3*a+k]+u*v[3*b+k]+t*v[3*c+k]);
        }
      }
    }
  }
  for(let m=1;m<=pad;m++){
    for(let i=0;i<n;i++){
      if(mask[i])continue;
      const j=mask[i-w]===m?i-w:mask[i+w]===m?i+w:mask[i-1]===m&&i%w?i-1:mask[i+1]===m&&(i+1)%w?i+1:-1;
      if(j<0)continue;
      xyz[3*i]=xyz[3*j];xyz[3*i+1]=xyz[3*j+1];xyz[3*i+2]=xyz[3*j+2];mask[i]=m+1;
    }
  }
  return {xyz,mask,w,h,winding,wheel:charts[0].wheel};
}

// Map a list of selected UV rectangles back to physical dimensions. Used
// during authoring to line up ink on both sides of the real bodywork.
if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [id,...args]=process.argv.slice(2);
  const m=JSON.parse(fs.readFileSync(path.join(ext,'index.json'))).textures[id];
  const scale=Math.max(m.width,m.height)/1024;
  const {w,h,xyz:v,mask}=surface(m,m.width,m.height,1);
  const file=path.join(ext,args.includes('paint')?'paint':'work',id+'.png');
  const pixels=await sharp(file).ensureAlpha().raw().toBuffer();
  const out=path.join(ext,'guide');
  fs.mkdirSync(out,{recursive:true});
  for(const field of args){
    if(field==='paint')continue;
    if(['side','left','top','front'].includes(field)){
      const F=400,W=field==='front'?1000:2400,H=field==='top'?1000:600;
      const buf=Buffer.alloc(W*H*3,63),depth=new Float32Array(W*H).fill(-100);
      for(let i=0;i<w*h;i++){
        if(mask[i]!==1||!pixels[i*4+3])continue;
        const x=v[i*3],y=v[i*3+1],z=v[i*3+2];
        const a=field==='front'?1.25-x:field==='left'?5-z:1+z;
        const b=field==='top'?1.25+x:1.4-y;
        const d=field==='top'?y:field==='front'?z:field==='left'?-x:x;
        const u=Math.round(F*a),t=Math.round(F*b);
        if(u<=2||u>=W-3||t<=2||t>=H-3)continue;
        for(let l=t-1;l<=t+1;l++)for(let j=u-1;j<=u+1;j++){
          const p=l*W+j;
          if(depth[p]>d)continue;
          depth[p]=d;
          buf[3*p]=pixels[4*i];buf[3*p+1]=pixels[4*i+1];buf[3*p+2]=pixels[4*i+2];
        }
      }
      for(let i=0;i<W*H;i++){
        const u=i%W,t=Math.floor(i/W);
        if(!(u%40&&t%40))buf[i*3+1]=Math.min(255,buf[3*i+1]+(u%200&&t%200?21:63));
      }
      await sharp(buf,{raw:{width:W,height:H,channels:3}}).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(path.join(out,id+'.'+field+'.jpg'));
      continue;
    }
    const [bounds,colour='any']=field.split('/');
    const [x0,y0,x1=x0+2,y1=y0+2]=bounds.split(',').map(Number);
    const values=[[],[],[]];
    for(let j=Math.floor(y0*scale);j<Math.ceil(y1*scale);j++)for(let i=Math.floor(x0*scale);i<Math.ceil(x1*scale);i++){
      const n=j*w+i;
      if(mask[n]!==1)continue;
      const r=pixels[n*4],g=pixels[n*4+1],b=pixels[n*4+2];
      if(colour==='r'&&(r<90||r<g*1.65||r<b*1.65))continue;
      if(colour==='w'&&Math.min(r,g,b)<127)continue;
      if(colour==='y'&&(r<125||g<87||b>90))continue;
      if(colour==='a'&&pixels[n*4+3]<120)continue;
      for(let k=0;k<3;k++)values[k].push(v[n*3+k]);
    }
    console.log(field,values[0].length,values.map(v=>{
      if(!v.length)return 'none';
      v.sort((a,b)=>a-b);
      return [0,.02,.5,.98,1].map(f=>v[Math.floor(f*(v.length-1))].toFixed(3)).join(' ');
    }).join(' | '));
  }
}
