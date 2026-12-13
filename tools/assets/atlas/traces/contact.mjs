/** RF-3D-03 §7.2. Orthophoto QA only. */
import fs from 'node:fs/promises';
import sharp from 'sharp';
const root=new URL('../../.cache/atlas-traces/',import.meta.url);
const read=async s=>JSON.parse(await fs.readFile(new URL(s,root)));
const paths=(await fs.readFile(new URL('reviewed.json',import.meta.url)).then(JSON.parse).catch(()=>[]));
const baselines=['ovals','special'].map(async s=>JSON.parse(await fs.readFile(new URL('../'+s+'.json',import.meta.url))));
const old=(await Promise.all(baselines)).flat();
for(const name of process.argv.slice(2)){
  const [id,res='640',source='old']=name.split(':');
  const board=Number(res);
  let [X,Y,U,V]=(await read(id+'.jpg.meta')).box;
  function px([lon,lat]){
    const x=6378137*lon*Math.PI/180,y=6378137*Math.asinh(Math.tan(lat*Math.PI/180));
    return [(x-X)/(U-X)*board,(V-y)/(V-Y)*board];
  }
  let overlay = '<svg width="'+board+'" height="'+board+'">';
  for (let i=0;i<board;i+=50){
    overlay+='<path stroke="white" opacity="0.35" d="M'+i+' 0V'+board+'M0 '+i+'H'+board+'"/>';
    for(let j=0;j<board;j+=400)overlay+='<text x="'+i+'" y="'+(j+12)+'" fill="yellow" font-size="12">'+i+'</text><text x="'+j+'" y="'+i+'" fill="yellow" font-size="12">'+i+'</text>';
  }
  for(const [p,c] of [[old,'red'],[paths,'cyan']]){
    if(c==='red'&&source!=='old')continue;
    const points=p.find(x=>x.id===Number(id))?.points;
    if(points)overlay+='<polyline stroke="'+c+'" stroke-width="1.5" points="'+points.map(px).join(' ')+'" fill="none"/>';
  }
  overlay+='</svg>';
  const bytes=await sharp(await fs.readFile(new URL(id+'.jpg',root))).resize(board,board).composite([{input:Buffer.from(overlay)}]).jpeg({quality:90}).toBuffer();
  await fs.writeFile(new URL(id+'-qa.jpg',root),bytes);
}
