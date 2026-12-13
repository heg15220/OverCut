/**
 * RF-3D-01/02/04/05/06. Visual proportions, never vehicle physics.
 * Manually located wheel centres on the near side and estimated mean tyre radius.
 * [source sha256 prefix in YYYY.json, x1, y1, x2, y2, radius] at width 800 px.
 * Origin at top left before cropping. Nominal diameters from sections.json,
 * averaged between axles and rounded to the nearest millimetre.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const read = file=>JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname,file),'utf8'));
const sections=read('../../sections.json');
const profiles={
  '2015-ferrari-sf15-t': [['f381c2c2cc5b0ecf',134,306,634,304,47]],
  '2015-force-india-vjm08': [['0192ecd600605adf',190,242,668,240,46]],
  '2015-force-india-vjm08b': [['bc16612d2f672707',133,273,589,272,44.5]],
  '2015-lotus-f1-e23': [['6ac5f992ca053c00',87,309,584,332,47]],
  '2015-marussia-mr03b': [['d5d45d1768031692',193,287,583,283,37]],
  '2015-mclaren-mp4-30': [['911b1208566c9fb8',121,329,622,331,47]],
  '2015-mercedes-f1-w06': [['cb93d9e9faee6e5f',174,320,716,327,51]],
  '2015-red-bull-rb11': [['48680ce562132e3d',209,221,677,214,44]],
  '2015-sauber-c34': [['4683e21175a40ff5',117,365,555,365,41]],
  '2015-toro-rosso-str10': [['fa23521874442df2',213,221,668,223,42]],
  '2015-williams-fw37': [['6bc3e497a748891b',198,304,682,304,45.5]],
  '2016-ferrari-sf16-h': [['a41fc5f12e5b80e7',217,253,664,260,41]],
  '2016-force-india-vjm09': [['8614e26fba3f8d0d',188,305,688,307,48]],
  '2016-haas-vf-16': [['25c317c23a291231',184,309,655,321,45]],
  '2016-manor-mrt05': [['41f31468557ce347',203,289,694,285,45]],
  '2016-mercedes-f1-w07': [['72703fb8b0defa6f',183,300,672,300,45]],
  '2016-renault-rs16': [['f8ec464d75bcea1d',220,314,706,295,46]],
  '2016-sauber-c35': [['86d89dd026207652',185,304,653,313,45]],
  '2016-toro-rosso-str11': [['1d8a84a510e2f0b9',184,316,694,317,46]],
  '2016-williams-fw38': [['2b74c73492fad19a',200,294,688,294,45]],
  '2017-ferrari-sf70h': [['3f9505cc179acf97',204,238,679,237,45]],
  '2017-force-india-vjm10': [['6bbcc48909ff0272',110,328,589,351,43]],
  '2017-haas-vf-17': [['f348736b3722d195',116,245,580,244,45]],
  '2017-mclaren-mcl32': [['d0ec3a2f0673237b',143,236,582,235,42]],
  '2017-mercedes-f1-w08': [['e86d0369316b3efc',131,219,600,219,42]],
  '2017-red-bull-rb13': [['d16555a5a9d09b2f',190,304,698,309,47]],
  '2017-renault-rs17': [['2aae402dc5457151',219,267,665,266,42]],
  '2017-sauber-c36': [['ef55ac462d2d9081',133,223,601,221,43]],
  '2017-toro-rosso-str12': [['4e67e6937d2dfe71',216,211,674,211,43]],
  '2017-williams-fw40': [['8f86d9f135be86d9',139,214,582,213,42]],
  '2018-force-india-vjm11': [['3d5f8175860cae85',198,231,675,232,44]],
  '2018-haas-vf-18': [['270695c8d3ed9628',205,235,689,235,44]],
  '2018-mclaren-mcl33': [['261236276bd66119',205,232,697,238,46]],
  '2018-mercedes-f1-w09': [['7b74932d244c4264',219,227,687,227,42]],
  '2018-sauber-c37': [['9fd16b834d425a8e',190,231,684,238,45]],
  '2018-toro-rosso-str13': [['7cf92027a7f774bc',197,235,684,238,44]],
  '2018-williams-fw41': [['e5b958278b2b69d3',190,250,659,255,42]],
  '2019-alfa-romeo-c38': [['3394bee5e78c0959',205,272,667,270,42]],
  '2019-haas-vf-19': [['e5db9f65cbd1de42',188,231,661,234,43]],
  '2019-mclaren-mcl34': [['adfbf8773003e6e2',199,289,658,295,43]],
  '2019-mercedes-f1-w10': [['aa197536ff1fb937',204,224,678,228,43]],
  '2019-racing-point-rp19': [['35701ac84766c6ad',195,235,669,236,43]],
  '2019-renault-rs19': [['e553178fe7c227e2',183,229,646,230,42]],
  '2019-toro-rosso-str14': [['4deeae93607624f3',185,240,672,243,44]],
  '2019-williams-fw42': [['09c44429b8e64307',174,230,658,229,44]],
  '2020-alfa-romeo-c39': [['de3d936a7b945e9e',217,227,680,227,43]],
  '2020-alphatauri-at01': [['981befee133503d9',205,232,685,232,44]],
  '2020-ferrari-sf1000': [['0686d82daf2587e4',201,228,658,228,42]],
  '2020-haas-vf-20': [['06b605792111339d',207,234,669,234,42]],
  '2020-mclaren-mcl35': [['ed654c378151b6c8',162,259,698,259,48],['6575b5beec48c31a',208,235,658,234,41.5]],
  '2020-racing-point-rp20': [['93483018053fb16b',211,236,658,236,41]],
  '2020-red-bull-rb16': [['18d111648a2cdad8',209,239,667,240,42]],
  '2020-renault-rs20': [['296d5e7fcc011ca4',133,248,606,248,42],['ae86808eb673f275',190,236,670,236,44]],
  '2020-williams-fw43': [['020513b0395bd497',216,239,650,240,39.5]],
  '2021-alfa-romeo-c41': [['4b4e61b099bd329f',142,238,604,245,43],['8f8dc9ca109e71e2',205,310,590,313,36]],
  '2021-alphatauri-at02': [['d4c1837b8f8a71ca',128,234,606,238,44]],
  '2021-aston-martin-amr21': [['7ff20f977cbd5230',132,244,584,254,42],['e30cb7229526abb4',180,317,665,319,44]],
  '2021-ferrari-sf21': [['d9815b73fb2e0400',106,237,639,237,48]],
  '2021-haas-vf-21': [['ee4f58aabf9dd215',171,241,625,243,42]],
  '2021-mercedes-f1-w12': [['3f78ed98555db84e',132,235,596,245,43],['52c8f11d6dbef90a',106,297,622,295,47]],
  '2021-williams-fw43b': [['ef8211bf7f605f75',197,247,635,247,41],['b6987384232b60d3',192,258,679,260,44]],
};

const mean = a=>a.reduce((x,y)=>x+y,0)/a.length;
const guides=new Map(), validation=[[],[]];
for(const [id,rows] of Object.entries(profiles)){
  const year=+id.slice(0,4), car=read(year+'.json')[id];
  const section=sections.rows.find(([from,to])=>year>=from&&year<=to);
  const diameters=['diamF','diamR'].map(k=>section[sections.columns.indexOf(k)]);
  const d=Math.round(mean(diameters)*1000)/1000;
  const estimate=mean(rows.map(([prefix,x,y,u,v,r])=>{
    const ref=car.sources.find(s=>s.sha256?.startsWith(prefix));
    assert.ok(ref?.views.includes('side'),id+' missing profile '+prefix);
    return Math.hypot(u-x,v-y)*d/(2*r);
  }));
  // Compare the same method to published wheelbases whenever one is available.
  if(car.shape.wheelbaseM) validation[year<2017?0:1].push(Math.abs(estimate-car.shape.wheelbaseM)*1000);
  else guides.set(id,{estimate,car});
}
// Same chassis with two nose/aero packages. Pool the two side views.
const vjm08=['2015-force-india-vjm08','2015-force-india-vjm08b'];
const pooled=mean(vjm08.map(id=>guides.get(id).estimate));
for (const [id,{estimate,car}] of guides){
  const m=Math.round(20*(vjm08.includes(id)?pooled:estimate))/20;
  if(process.argv.includes('--list')) console.log(id,m.toFixed(2));
  assert.equal(car.wheelbaseEstimateM,m,id);
}
for (const [i,errors] of validation.entries()){
  errors.sort((a,b)=>a-b);
  const median=mean([errors[Math.floor((errors.length-1)/2)],errors[Math.floor(errors.length/2)]]);
  console.log(i?'2017–2019':'2016', {controls:errors.length,meanErrorMm:Math.round(mean(errors)),
    medianErrorMm:Math.round(median),maxErrorMm:Math.round(errors.at(-1))});
}
console.log('Verified visual estimates:',guides.size);
