// RF-3D-03 SRS §7.2. Query the public Environment Agency Survey service
// with each English footprint, in WGS84 GeoJSON longitude/latitude order.
import {mkdirSync,existsSync,readFileSync,writeFileSync,renameSync,createWriteStream} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {pipeline} from "node:stream/promises";
import {setTimeout as wait} from "node:timers/promises";
const root=fileURLToPath(new URL("../../.cache/",import.meta.url));
const dir=join(root,"atlas-ortho-surveys");
mkdirSync(dir,{recursive:true});
const url="https://environment.data.gov.uk/tiles/collections/survey/search";
const read=p=>JSON.parse(readFileSync(p));
const args=process.argv.slice(2), ids=args.map(Number).filter(Number.isInteger);
const product=args.find(x=>x.startsWith("--product="))?.slice(10);
const tile=args.find(x=>x.startsWith("--tile="))?.slice(7);
const headers={"User-Agent":"OverCut-geographic-catalogue/2.0"};
for(const id of [16,17,66,78,99,100,118,122]){
  if(ids.length&&!ids.includes(id))continue;
  const {bbox}=read(join(root,"atlas-ortho",id+".json"));
  const [w,s,e,n]=bbox.map((x,i)=>i%2 ? Math.atan(Math.sinh(x/6378137))*180/Math.PI : x*180/(Math.PI*6378137));
  const body=JSON.stringify({type:"Polygon",coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]});
  const file=join(dir,id+".json");
  if(!existsSync(file)||args.includes("--refresh")){
    const result=await fetch(url,{headers:{...headers,"Content-Type":"application/geo+json"},body,method:"POST",signal:AbortSignal.timeout(60000)});
    if(!result.ok)throw Error(id+" HTTP "+result.status);
    const data=await result.json();
    if(!Array.isArray(data.results))throw Error("unexpected survey response");
    writeFileSync(file,JSON.stringify({body,...data}));
    await wait(400);
  }
  const {results}=read(file);
  const items=results.filter(item=>(!product||product===item.product.id)&&(!tile||tile===item.tile.id));
  console.log(id,items.length,Array.from(new Set(items.map(item=>item.product.id))).join(" "));
  if(!product)continue;
  for(const item of items){
    const src=new URL(item.uri);
    const name=item.label+".zip";
    if(src.origin!=="https://environment.data.gov.uk"||!/^[-a-zA-Z0-9._]+\.zip$/i.test(name))throw Error("unexpected tile URL "+src);
    const target=join(dir,name);
    if(existsSync(target))continue;
    const resp=await fetch(src,{headers,signal:AbortSignal.timeout(180000)});
    if(resp.status===404&&items.some(row=>row.tile.id===item.tile.id&&row.year.id>item.year.id)){
      console.warn("Unavailable historical tile, checking later coverage",name);
      continue;
    }
    if(!resp.ok)throw Error(id+" "+name+" "+resp.status);
    await pipeline(resp.body,createWriteStream(target+".part"));
    renameSync(target+".part",target);
    console.log("downloaded",name);
    await wait(500);
  }
}
