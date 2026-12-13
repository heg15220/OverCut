/** RF-3D-01/03, RNF-03/05, §7.2. Compare the same physical extent of
 * registered, historical or recent NAIP source chips before publication. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const cache = new URL('../../.cache/',import.meta.url);
const read = p=>JSON.parse(fs.readFileSync(new URL(p+'.json',cache)));
const ids=process.argv.slice(2).map(Number);
const output=new URL('atlas-context/measure/',cache);
fs.mkdirSync(output,{recursive:true});
const layers=[];
const columns=4, tile=320;
async function inspect(p) {
  const filename=fs.existsSync(new URL(p+'.jpg',cache)) ? p : p.replace('.modern','');
  const meta=read(filename);
  const bytes=fs.readFileSync(new URL(filename+'.jpg',cache));
  const {data:raw,info:{width,height}}=await sharp(bytes).resize(1750).greyscale().raw().toBuffer({resolveWithObject:true});
  let invalid=0,light=0,contrast=0,sharpness=0,count=0;
  for(let i=width;i<raw.length-width;i+=3) {
    if(i%width<1 || i%width===width-1)continue;
    const value=raw[i];
    if(value<3 || value>252)invalid++;
    light+=value;
    contrast+=Math.abs(raw[i-1]-raw[i+1])+Math.abs(raw[i-width]-raw[i+width]);
    sharpness+=Math.abs(4*value-raw[i-1]-raw[i+1]-raw[i-width]-raw[i+width]);
    count++;
  }
  return {meta,bytes,light:light/count,invalid:invalid/count,contrast:contrast/count,sharpness:sharpness/count,width,height};
}
let selected=0;
for(const id of ids) {
  if(!fs.existsSync(new URL('atlas-naip/'+id+'.json',cache)))continue;
  const old=await inspect(fs.existsSync(new URL('atlas-naip/'+id+'.modern.json',cache))?'atlas-naip/'+id+'.modern':'atlas-ortho/'+id);
  const flight=await inspect('atlas-naip/'+id);
  if(old.meta.bbox.some((x,i)=>Math.abs(x-flight.meta.bbox[i])>0.01))throw Error('Different geographic windows '+id);
  const ratio=flight.sharpness/old.sharpness;
  const flagged=flight.invalid>0.033 || flight.light<38 || flight.light>188 || ratio<1;
  console.log(id,flight.meta.source.slice(-4),flight.meta.flights[0].pixelSizeM.toFixed(2),ratio.toFixed(2),
    flight.light.toFixed(0),(flight.invalid*100).toFixed(2),flagged?'check':'');
  const left=(selected%columns)*tile,top=Math.floor(selected/columns)*tile;
  const img=await sharp(flight.bytes).resize(tile,tile,{fit:'fill'}).jpeg().toBuffer();
  const label=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="20"><rect width="100" height="20" fill="#121619" fill-opacity="0.8"/><text x="5" y="16" style="fill:white;font:bold 16px Arial;">'+id+' · '+ratio.toFixed(2)+'x</text></svg>');
  layers.push({input:img,left,top},{input:label,left,top});
  selected++;
}
if(selected)await sharp({create:{width:columns*tile,height:Math.ceil(selected/columns)*tile,channels:3,background:'#131415'}})
  .composite(layers).jpeg({quality:90}).toFile(fileURLToPath(new URL('flight-'+ids[0]+'.jpg',output)));
