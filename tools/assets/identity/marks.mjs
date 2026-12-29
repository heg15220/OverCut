/** Original racing graphics for pre-existing UV placements. RF-3D-02/05/06.
 * Paths are drawn in a 100 × 100 local frame. Font outlines are rendered
 * locally, never shipped as a font or fetched at runtime.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {badge25} from './marks25.mjs';
import {badge10} from './marks10.mjs';
import {parse} from '../../../overcut/frontend/node_modules/three/examples/jsm/libs/opentype.module.js';

const fonts=new Map();
const faces={sport:'arialbi.ttf',sans:'arialbd.ttf',book:'timesbd.ttf',cursive:'timesbi.ttf',
  display:'ariblk.ttf',speed:'FRADMIT.TTF',compact:'impact.ttf',rounded:'GOTHICB.TTF',roman:'georgiab.ttf',
  neo:'segoeuib.ttf',precision:'bahnschrift.ttf',thin:'arial.ttf',condensed:'ARIALNB.TTF'};
function font(face){
  if(!fonts.has(face)){
    const file=path.join(process.env.WINDIR||'C:/Windows','Fonts',faces[face]);
    const b=fs.readFileSync(file);
    fonts.set(face,parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)));
  }
  return fonts.get(face);
}
const p=(d,c,more='')=>`<path d="${d}" fill="${c}" ${more}/>`;
const s=(d,c,w)=>p(d,'none',`stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`);
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const ring=(r,c,n=4)=>`<circle cx="50" cy="50" r="${r}" fill="none" stroke="${c}" stroke-width="${n}"/>`;
const tr=(a,g)=>`<g transform="${a}">${g}</g>`;
const place=(x,y,w,h,body)=>tr(`translate(${x} ${y}) scale(${w/100} ${h/100})`,body);
function text(txt,f,c,x=1,y=4,w=98,h=92,spacing=0,stroke=0){
  const line=font(f).getPath(txt,0,0,120,{kerning:true,tracking:spacing});
  const box=line.getBoundingBox();
  if(!(box.x2>box.x1 && box.y2>box.y1))throw Error('Missing lettering '+txt);
  return tr(`translate(${x} ${y}) scale(${w/(box.x2-box.x1)} ${h/(box.y2-box.y1)}) translate(${-box.x1} ${-box.y1})`,
    p(line.toPathData(2),c,stroke?`stroke="${c}" stroke-width="${stroke}" stroke-linejoin="round"`:''));
}
const W='#fafafa',D='#12171e',G='#ffd424',R='#e42727';
const crest=(c,d)=>p('M3 4Q50 -2 97 4L94 55Q94 81 50 99Q6 81 6 55Z',c)+
 p('M9 10Q50 4 91 10L88 53Q87 76 50 92Q14 76 12 53Z',d);
const comet=c=>p('M0 75Q42 5 88 8C103 8 103 20 94 35L65 86L70 45Q45 43 0 75Z',c)+p('M21 88L58 53L64 54L50 76Z',c);
const lozenge=c=>p('M43 2L58 2L26 50L55 93L50 99L2 50Z M62 4L98 50L53 100L83 50L57 13Z M45 21L31 50L57 83L69 66L61 70L47 50L55 33Z',c);
const fin=c=>p('M5 69L32 44L54 40L68 20L80 28L91 12L95 39L83 56L67 58L70 78L88 88L66 91L51 70L24 74L9 87L1 83L18 60L1 48L20 50L34 54Z',c);
const cat=c=>p('M6 57L0 33L5 22L10 38L20 46L34 31L53 32L72 43L81 35L79 25L89 30L96 19L94 38L100 49L96 57L84 54L72 60L59 73L83 79L80 85L48 79L51 64L33 58L23 73L4 84L1 80L16 65L17 53Z',c)+
 p('M22 44L41 40L65 51L57 52Z M85 42L91 41L90 45Z',G);
const silver='#d8e1e7';
const pony=c=>p('M42 5L39 18L25 25L12 40L14 47L26 46L34 38L37 35L33 52L23 43L10 50L4 69L11 66L16 54L32 62L42 61L46 71L27 85L19 96L31 95L53 79L65 86L59 96L74 96L78 80L69 66C98 66 77 45 97 31C75 36 94 61 67 59L51 44L54 30L76 23L61 21L72 14L54 16L55 7L48 13Z',c);
const lynx=c=>p('M9 35Q0 22 10 5Q-4 9 2 32L17 53L8 70L1 83L5 86L22 72L29 59L52 69L68 78L79 74L72 66L69 71L49 52L60 54L73 65L86 67L91 61L96 67L99 63L95 45L85 30L87 16L80 25L69 17L70 29L54 16L32 18L20 30Z M35 65L42 73L26 86L36 89L52 77L45 68Z M61 55L79 70L86 68L81 74L73 73Z',c)+
  p('M87 49L93 50L92 53ZM67 39L75 43L78 50L70 46ZM15 43L25 23L41 20L25 31Z',G);
const edgedLynx=c=>tr('translate(2 5) scale(.96 .95)',lynx(c).replace('/>', ' stroke="#ffca22" stroke-width="1.7" stroke-linejoin="round"/>'));
export function badge(k,c,alt,ratio){
  const metal=c===D?silver:c;
  switch(k){
    case 'organics21':return place(2,15,20,76,lynx(c))+text('BOTANICS','thin',c,22,18,74,68,32,1);
    case 'bylynx':return text('by Red Lynx','sans',c,1,7,98,86);
    case 'juniorh':return text('HFV','sport',c,4,11,53,78,-55)+
      ['HANTO','FORMULA','VELOCITY','PROJECT'].map((l,i)=>text(l,'sport',c,59,9+21*i,32,16)).join('');
    case 'hxworks':return s('M9 10H91V44H9Z',c,10)+text('Hewlitt Parker','sans',c,4,56,92,18)+text('Enterprise','sans',c,4,78,59,17);
    case 'goldman':return text('Griffin','book',c,4,6,92,42)+text('Saens','book',c,24,51,72,42);
    case 'flyka':return place(4,8,18,84,fin(c))+text('KAVST','thin',c,25,16,71,68,24);
    case 'flyfa':return text('FVI','display',c,2,11,28,75,-40)+text('rent-a-jet','sans',c,34,11,64,78,-30);
    case 'flyfin':return ring(42,c,4)+place(8,9,83,84,fin(c));
    case 'hxsmall':return s('M24 5H71V22H24Z',c,6)+text('HX','display',c,15,37,70,62,18);
    case 'organics':return p('M2 2H98L62 99H2Z','#193c8f')+p('M2 2H98L2 75Z','#b82737')+p('M1 73L96 0H98L2 79Z',W)+text('CORA','rounded',W,12,6,47,14)+text('pure','cursive',D,17,24,32,12)+tr('rotate(-36 47 60)',text('BOTANICS','thin',W,24,61,64,14));
    case 'rbcap':return place(1,8,98,86,lynx(c));
    case 'redbullracing':return text('@REDLYNXRACING','sans',c,1,7,98,86);
    case 'rotor':return p('M2 2L29 37L99 51L32 59L3 98L13 54Z',c)+p('M23 51L30 47L36 51L30 54Z',alt);
    case 'ineos':return text('A','book',c,1,6,18,88)+text('V','thin',c,20,6,18,88)+text('E','display',c,38,7,17,86)+place(55,0,26,100,ring(41,c,11)+p('M10 56L50 21L90 56L50 44Z',c))+text('S','display',c,81,6,18,88);
    case 'teamviewer':return place(1,7,14,86,p('M4 13Q4 2 14 2H86Q98 2 98 18V82Q98 98 85 98H15Q2 98 2 82Z',c)+dot(50,50,37,alt)+p('M17 49L36 32V44H64V32L83 49L64 68V57H36V68Z',c))+text('TeamVision','neo',c,16,9,83,82,-23);
    case 'snapdragons':return ring(47,c,3)+p('M73 9Q56 28 79 42Q104 55 73 83Q79 55 48 52Q14 39 61 4Z M43 22Q27 46 60 59Q76 73 46 95Q51 76 27 59Q8 35 43 22Z',c);
    case 'falcon':return p('M1 7L42 25L67 27L78 15L99 26L84 34L78 55L65 67L14 56L49 51L6 25L68 44Z M34 60L59 69L64 97Z',c);
    case 'cola':return p('M1 3H99L50 96Z','#193c8f')+p('M1 3L99 3L76 46H25Z','#db0022')+text('CORA','sans',W,18,9,63,29)+text('COLA','sans',W,28,47,44,16);
    case 'rbnoseleft':return p('M2 0L73 0L99 70L50 99Z','#010b2f')+p('M33 87L53 72L100 56V81L66 100L51 100Z','#ffd202')+tr('rotate(64 50 50)',place(-6,13,116,77,edgedLynx('#e31b49')));
    case 'rbnoseright':return p('M0 0H80V91L0 72Z','#010b2f')+p('M0 71L96 89L96 100H0Z','#ffd202')+tr('rotate(-67 50 50) translate(100 0) scale(-1 1)',place(-5,12,113,80,edgedLynx('#e31b49')));
    case 'rb23side':return p('M2 0H99Q86 59 0 49Z','#ffd202')+tr('rotate(-86 50 50)',place(1,5,96,96,edgedLynx('#e31b49')));
    case 'rb23top':return p('M0 0H51Q54 83 0 98Z','#ffd202')+tr('translate(100 0) scale(-1 1)',place(3,0,92,100,edgedLynx('#e31b49')));
    case 'vexa':return text('VEXA','sport',c,1,5,98,90,-18);
    case 'revolt':return text('VEXA','sport',c,20,0,60,14)+text('RL','display',c,7,17,86,40)+place(1,33,98,48,lynx(c))+text('Cash Arc','neo',c,18,81,70,10)+text('FORMULA ONE TEAM','thin',c,11,94,78,5);
    case 'cashapp':return place(1,4,26,92,p('M11 1H88L99 12V89L87 99H12L1 88V12Z','#00c354')+text('$','display',W,21,11,58,77))+text('Cash Arc','neo',c,29,12,70,76,-40);
    case 'rbcat':return place(0,0,48,100,lynx(c))+tr('translate(100 0) scale(-1 1)',place(0,0,48,100,lynx(c)));
    case 'helm':return text('HELM','display',c,2,5,96,90,-7);
    case 'redlynx':return text('Red Lynx','display',c,1,6,98,88,-35);
    case 'rbred':return text('Red','display',c,1,2,98,96,-33);
    case 'rblynx':return text('Lynx','display',c,1,2,98,96,-33);
    case 'clear':return '';
    case 'vybit':return text('VYB','sans',c,1,7,63,86,8)+p('M68 4H74V97H68Z','#fd9516')+text('T','sans',c,78,7,21,86);
    case 'rb24side':return p('M0 4Q15 0 29 30Q44 62 46 100H14Q7 46 0 4Z','#fc8200')+tr('translate(100 0) scale(-1 1) rotate(166 50 50)',place(0,0,98,93,edgedLynx(c)));
    case 'rb24name':return text('RL','display',c,6,9,87,73)+place(6,23,89,74,lynx(alt));
    case 'rb24cat':return tr('rotate(180 50 50)',lynx(c));
    case 'heron':return p('M3 19L37 39L32 21L61 29L77 14L74 5L90 18L96 33L77 25L68 42L88 57L95 73L64 61L72 82L54 73L39 63L49 93H25L32 72L13 39L31 44Z',c)+s('M6 48L42 67M0 59L34 71',c,4);
    case 'marussia':return p('M2 28L37 35L50 49L63 35L98 28L89 46L72 51L63 70L50 78L37 70L28 51L11 46Z',c)+p('M8 32L35 39L50 55L65 39L92 32L72 46L64 58L50 68L36 58L28 46Z',alt)+p('M30 16L50 21L70 16L50 37Z','#e02724');
    case 'hrt':return p('M2 28H11L9 46H21L24 28H33L28 74H19L21 54H8L6 74H0Z M38 28H62L67 35L65 51L56 57L65 74H54L46 52L57 46L58 37H46L42 74H33Z M70 28H99V37H89L85 74H75L79 37H69Z',c);
    case 'lotuscolor':return dot(50,50,48,G)+ring(47,D,3)+p('M12 66Q28 29 50 11Q72 31 88 66Q52 94 12 66Z','#11664b')+s('M36 51L50 21L64 51M32 43H67',W,3)+text('LORIS','sans',W,24,55,52,15,12);
    case 'vpower':return place(1,1,18,98,badge('shell',G,alt,ratio))+text('V-Force','sport',c,20,10,78,80);
    case 'santanderline':return place(1,2,14,92,badge('santander',c,alt,ratio))+text('Solvander','book',c,17,7,82,86);
    case 'santandertext':return place(28,0,45,56,badge('santander',c,alt,ratio))+text('Solvander','book',c,1,59,98,38);
    case 'chrometext':return text('Chr','rounded',c,2,6,42,88,-12)+place(44,11,18,79,badge('chrome',c,alt,1))+text('ma','rounded',c,62,26,36,68,-14);
    case 'velovertical':return place(35,0,30,42,p('M10 15L85 50L10 87L45 50ZM56 77L92 50L56 23Z',c))+place(1,47,98,49,badge('velo',c,alt,ratio));
    case 'red21':return text('Red Lynx','display',c,2,7,96,86,-38);
    case 'k':return p('M2 91L21 6H49L42 34L75 6H99L56 52L80 93H46L35 68L29 91Z',c);
    case 'tauriface':return p('M0 15Q43 10 69 1L58 21L78 11L66 29L93 44L87 53L64 51L50 44L31 49L28 63L64 54L97 62L91 77L72 71L57 83L70 98L1 97Z',c)+p('M42 34L60 34L54 39Z M6 66L19 51L27 61L8 72Z',alt);
    case 'forceindia':return p('M2 91L37 19H99L83 38H48L39 49H77L63 65H32L19 91Z','#16843b')+p('M27 27L39 8H99L89 23Z','#fa5a12')+p('M71 88L87 41H98L87 88Z','#e41b0f');
    case 'velas':return p('M4 3H96L90 14H11Z M16 20H84L49 96Z M33 32L49 68L65 32Z',c,'fill-rule="evenodd"');
    case 'estrella':return dot(50,50,48,D)+ring(46,W,3)+p('M33 8L44 20L61 17L54 32L66 43L46 42L35 50L36 31L24 25L35 22Z',R)+text('Estrella','roman',W,9,38,81,18)+text('Marina','roman',W,12,57,76,20);
    case 'radio':return s('M24 7H76L91 24V75L76 93H25L9 75V24Z',c,7)+text('RB','display',c,23,24,55,51,-45);
    case 'aws':return text('ava','rounded',c,6,6,87,51,-23)+p('M4 68Q42 95 92 69Q51 115 4 68ZM74 69Q91 58 98 68L90 91L91 72Z',c);
    case 'alphatauri':return p('M1 22Q20 4 49 15V37Q30 29 1 43ZM1 51Q32 37 49 48V66L38 64V94L20 89V62L1 69ZM55 15H99V34H83V94H67V34H55Z',c)+place(7,22,82,59,lynx(alt));
    case 'tauricat':return place(2,1,96,98,lynx(c));
    case 'orlen':return place(0,5,21,88,fin(c))+text('ORVEL','display',c,22,9,76,82);
    case 'microsoft':return badge('ms',c,alt,ratio);
    case 'nbc':return [0,1,2,3,4,5].map(i=>tr('rotate('+(i*29-72.5)+' 50 91)',p('M50 86Q30 34 50 30Q70 34 50 86Z',c))).join('')+p('M43 34L50 12L57 34L50 44Z',c);
    case 'gulf':return dot(50,50,48,W)+ring(46,'#0e3271',4)+dot(50,50,41,'#f77b22')+p('M3 32H97V68H3Z',W)+text('Gale','display','#142971',8,35,84,30);
    case 'mastercard':return place(1,3,61,94,dot(50,50,49,'#ef1234'))+place(38,3,61,94,dot(50,50,49,'#fbad0f'))+p('M51 13L62 50L50 87L39 50Z','#ff6223');
    case 'chrome':return [0,120,240].map((a,i)=>tr('rotate('+a+' 50 50)',p('M14 20Q51 -19 93 28L55 24Q33 23 25 49Z',['#e63523','#fbbd05','#31a754'][i]))).join('')+dot(50,50,20,'#3885e8');
    case 'tiktok':return p('M44 5H64Q66 27 91 29V46Q70 43 63 36L60 66Q54 103 20 89C-8 73 18 42 39 48L36 66Q18 61 24 77Q35 86 41 73Z',c)+p('M69 4L91 12V24Q74 22 69 4Z',c);
    case 'adidas':return p('M2 62L18 43L46 90H22ZM27 39L44 20L83 90H55ZM52 18L68 2L99 70L92 91Z',c);
    case 'unicredit':return dot(50,50,48,'#df1a2a')+p('M9 49Q30 27 94 18L60 46L31 92L42 44Z',W);
    case 'mercadolibre':return place(1,1,98,98,dot(50,50,49,'#ffe600')+ring(47,D,3))+p('M5 38L29 32L49 37L67 31L93 36V57L74 57L57 77L23 57L6 62Z',W,'stroke="#1d2645" stroke-width="3"')+s('M75 58L54 43L37 51L32 46L49 37M57 76L47 63M67 66L56 55',D,3);
    case 'xero':return dot(50,50,48,c)+text('xelo','rounded',alt,10,35,80,30);
    case 'enicast':return place(5,21,90,77,lynx(c))+p('M89 47Q106 19 83 21Q88 29 60 8Q55 39 89 47Z',R);
    case 'glenfiddich':return p('M52 96L34 73L39 58L24 45L10 43L36 40L14 29L4 9L18 20L33 23L23 3L44 22L50 42L59 19L74 6L68 25L83 17L94 2L86 24L66 42L98 31L80 49L62 53L64 78Z',c)+p('M41 63L49 67L45 69ZM53 67L61 63L57 69Z',alt);
    case 'snapdragon':return dot(50,50,48,c)+p('M31 93Q4 48 52 34Q68 26 57 9Q93 24 72 56Q64 68 45 70Q28 74 31 93Z',W)+p('M72 66L90 47Q86 78 47 86Z',W);
    case 'aguri':return p('M95 3Q35 8 18 42Q9 63 36 61L72 45Q39 84 1 54C-2 89 43 103 83 63C107 39 85 30 55 38Q57 25 95 3ZM55 93Q87 83 97 60Q99 83 55 93Z',c);
    case 'seven':return text('Seven','book',c,2,7,96,86);
    case 'belt':return [...'Seabel'].map((l,i)=>tr('translate('+16.66*i+' 100) scale(.166 1) rotate(-90 50 50) translate(100 0)',text(l,'sport',c,8,7,84,86))).join('');
    case 'rb21nose':return p('M7 0H73V31Q77 73 59 79Q28 90 1 36Q10 30 7 0Z','#ffa600')+
      tr('translate(100 0) scale(-1 1)',place(1,7,59,96,edgedLynx('#d71322')));
    case 'alpinepaint':return p('M7 76L51 3L74 10L63 27L20 79Z M55 4L76 9L100 87L100 99L83 91L57 23Z M8 50L99 80L99 92L19 65L14 79L6 74Z',c);
    case 'mildseven':return p('M87 30C63 -10 15 -7 4 25C-7 58 21 68 35 65C10 38 38 0 87 30Z M13 70C37 110 85 107 96 75C107 42 79 32 65 35C90 62 62 100 13 70Z M32 33Q59 28 68 67Q41 72 32 33Z',c);
    case 'racing':return text('RACING','sport',c,1,7,98,86);
    case 'alpinestars':return s('M42 13L50 40L93 12L60 57L83 67L51 69L32 92L31 76Q0 91 5 64L28 50Z',c,5)+p('M31 65Q13 78 19 66L35 53Z',c);
    case 'flying-tigers':return place(4,8,90,90,lynx(c));
    case 'ge':return ring(47,c,3)+ring(42,c,1)+text('GV','cursive',c,14,24,71,52,-80);
    case 'koreanair':return dot(50,50,48,W)+p('M6 48C12 -5 83 -7 94 46Q73 21 50 44Q31 75 6 48Z','#cd1b30')+p('M6 55Q25 84 54 49Q77 24 94 54C86 109 13 107 6 55Z','#104586');
    case 'champion':return s('M3 9H97V91H3Z',c,4)+p('M8 16H92V26H8ZM8 72H92V84H8Z',c)+text('CROWN','compact',c,11,33,78,32);
    case 'boge':return ring(40,c,6)+text('B','sport',c,30,27,42,45)+p('M5 92H90L64 98H2Z',c);
    case 'koni':return p('M14 4H86V96H14Z','#ec3528')+text('KORI','display',W,16,24,68,33)+p('M32 65H68L53 79H19Z',W);
    case 'tecnocast':return p('M1 7H98L89 92H1Z','#ecdd0c')+text('TECNOCAR','sport','#131518',2,27,93,46);
    case 'osama':return p('M4 50L50 4L96 50L50 96Z',c)+text('OS','display',alt,21,34,58,32);
    case 'courtaulds':return s('M89 25Q48 -8 19 21C-16 64 41 117 86 79M71 34Q54 22 37 37C18 55 55 81 72 59',c,10);
    case 'elf':return dot(50,50,48,W)+p('M7 50L36 8L51 22L37 60L59 86L39 93Z','#2a55a0')+p('M40 11L60 7L94 51L63 88L48 74L68 43Z',R);
    case 'labatts':return p('M0 10H99L89 90H0Z','#003573')+text('Laford','cursive',W,5,21,90,58);
    case 'maserati':return p('M1 13L22 24L16 26L37 54L45 54L46 13L40 17L51 1L62 17L56 13L57 54L64 54L86 26L80 23L99 13L97 35L93 32L69 65H32L7 32L4 36ZM20 68H80V75H56V86H75V95H26V86H45V75H20Z',c);
    case 'hublot':return ring(46,c,3)+p('M31 20H39V44H61V20H70V80H61V53H39V80H31Z M23 29H28V70H23Z M73 29H78V70H73Z',c);
    case 'boss':return s('M3 3H97V97H3Z',c,3)+text('BOLD','book',c,6,36,88,31);
    case 'data-general':return p('M1 5H43Q91 47 43 90H1ZM11 21V75H37Q71 48 37 21Z',c,'fill-rule="evenodd"')+text('C','display',c,55,6,44,84);
    case 'silverstar':return ring(47,'#4e646e',4)+ring(47,'#e1e8ed',2)+ring(44,'#627983',.9)+[0,120,240].map(a=>tr('rotate('+a+' 50 50)',
      p('M43 52L50 6L58 42L50 52Z','#9aaeb8')+p('M50 6L50 52L43 52Z','#e7eff3')+p('M50 6L58 42L56 44Z','#f8ffff'))).join('')+dot(50,50,6,W)+dot(50,50,2,'#859598');
    case 'runningcat':return edgedLynx(c);
    case 'engine19':return text('HANTO','roman',c,1,1,98,68,-30)+text('HYBRID','precision',c,54,76,44,21,75);
    case 'enkei':return s('M42 60L34 73C9 117 -12 29 24 11L73 84C104 106 105 0 74 9L62 26',c,10)+p('M28 34L48 4L51 17L35 47Z',c);
    case 'west':return p('M26 96L80 34L92 19L85 41Z','#6e7579')+p('M31 99L99 53L96 32L74 43Z','#de1820')+text('Wren','book',c,1,4,91,78);
    case 'mission':case 'mw':return p('M2 50L17 4H30L15 50L30 96H17Z M23 50L42 9L40 40L68 6L53 50L68 94L40 60L42 91Z M68 50L85 4H98L81 50L98 96H85Z',c);
    case 'missionname':return place(0,0,23,100,badge('mw',c,alt,ratio))+text('MISSION','sport',c,25,4,74,43)+text('VENTUS','sport',c,25,54,74,42);
    case 'ups':return crest('#e0b158','#3b1800')+p('M7 24Q35 8 92 19L92 11H7Z','#e0b158')+text('uvs','roman','#e0b158',12,30,76,37);
    case 'alfaquad':return p('M1 3H99L50 99Z',W)+[0,90,180,270].map(a=>tr('rotate('+a+' 50 32)',p('M50 32Q28 9 50 9Q72 9 50 32Z','#1e8647'))).join('')+s('M52 32L48 60','#1e8647',3);
    case 'ms':return [0,1,2,3].map(i=>place((i%2)*52,Math.floor(i/2)*52,47,47,p('M8 0H100L92 100H0Z',c))).join('');
    case 'bpmono':return [0,30,60,90,120,150].map(a=>tr('rotate('+a+' 50 50)',s('M50 1L63 50L50 99L37 50Z',c,3))).join('');
    case 'rb18top':return p('M0 0H49Q46 28 54 48L42 91C22 96 24 68 0 70Z','#fabe04')+tr('translate(100 -6) scale(-1 1.1)',place(0,0,88,100,edgedLynx('#cc1816')));
    case 'rb18side':return p('M7 1L63 9Q75 97 36 94Q16 93 1 61Q14 53 7 1Z','#fabe04')+tr('rotate(13 71 60) translate(100 0) scale(-1 1)',place(0,19,59,74,edgedLynx('#cc1816')));
    case 'redbullmono':return place(29,2,42,96,dot(50,50,49,c))+place(0,0,49,100,lynx(c))+tr('translate(100 0) scale(-1 1)',place(0,0,49,100,lynx(c)));
    case 'lcr':return place(0,0,80,100,fin(c))+text('le sport vif','sans',c,7,78,87,20);
    case 'ferrari':case 'scuderia':case 'sf':
      return crest(D,G)+p('M10 10L36 8V16H10Z','#078557')+p('M36 8H64V16H36Z',W)+p('M64 8L90 10V16H64Z','#dc171b')+
        p('M25 51L23 42L31 33L34 22L40 26L56 22L47 30L63 28L50 37L53 47L69 43L78 28L79 45L70 53L61 53L73 58L63 71L57 71L60 63L49 61L39 68L32 66L39 56L41 43L35 40L30 51Z',D)+
        text('SC','book',D,37,73,25,10);
    case 'ferrariround':return dot(50,50,48,G)+ring(46,D,4)+place(15,8,72,84,pony(D));
    case 'horse':case 'cavallino':return pony(c);
    case 'ferrariplate':return p('M2 2H98V98H2Z',G)+s('M2 2H98V98H2Z',D,2)+p('M4 3H96V6H4Z','#138343')+p('M4 6H96V9H4Z',W)+p('M4 9H96V12H4Z',R)+place(15,14,70,66,pony(D))+text('FERANZA','book',D,7,82,86,13);
    case 'oz':return p('M7 10H40Q49 10 49 41V59Q49 91 40 91H8Q1 91 1 61V39Q1 10 7 10ZM10 27Q6 27 6 46V54Q6 74 10 74H40Q44 74 44 54V45Q44 27 40 27Z',c,'fill-rule="evenodd"')+p('M51 10H59L74 68L91 10H99L78 91H70Z',c);
    case 'mclaren':case 'speedmark':return comet(c);
    case 'renault':return lozenge(metal);
    case 'mercedes':case 'benz':case 'star':
      return ring(46,metal,4)+[0,120,240].map(a=>tr('rotate('+a+' 50 50)',
        p('M43 53L50 6L58 42L50 51Z',metal)+p('M49 10L50 45L45 49Z',alt))).join('')+dot(50,50,7,metal);
    case 'amg':return p('M1 94L10 6H14L5 94Z M9 94L18 6H24L15 94Z M20 94L29 6H37L28 94Z',c)+text('AMV','sport',c,33,6,66,88);
    case 'lotus':case 'caterham':
      return ring(47,c,4)+s('M14 66Q30 29 50 14Q77 34 86 66Q50 88 14 66Z',c,4)+
        p('M36 55L50 24L66 55H58L50 40L44 55Z',c)+text(k==='lotus'?'LORIS':'CASTERLY','sans',c,26,57,48,11);
    case 'bmw':return dot(50,50,49,D)+ring(46,W,2)+dot(50,50,32,W)+
      p('M19 48A31 31 0 0 1 54 19L48 48Z M52 52L81 47A31 31 0 0 1 46 81Z','#268eca')+text('BMV','sans',W,34,8,32,8,80);
    case 'audi':return [14,38,62,86].map(x=>`<ellipse cx="${x}" cy="50" rx="12.8" ry="43" fill="none" stroke="${c}" stroke-width="2.7" transform="skewX(-1)"/>`).join('');
    case 'cadillac':return crest(metal,D)+p('M15 17H85V33H15ZM15 39H45V62H18ZM52 39H83L80 50H52ZM53 57H78L53 80Z',metal)+p('M19 46H41V53H19ZM25 69H46V78Z',D);
    case 'honda':return s('M17 7Q50 0 83 7Q97 10 92 64Q91 95 50 95Q9 95 8 64Q3 10 17 7Z',c,6)+
      p('M16 15L33 11L43 42H58L68 11L85 15L75 83L57 86L60 58H40L43 86L26 83Z',c);
    case 'benetton':return ring(35,c,6)+s('M24 7C31 42 79 55 68 78C53 98 27 68 49 48L81 17M6 63L42 42L79 94',c,6);
    case 'jordan':return p('M1 13H97L68 70Q51 97 6 81L16 56Q40 70 48 53L56 33H8Z',c)+p('M70 87L93 46L97 73Z',c);
    case 'jaguar':case 'puma':return cat(c);
    case 'redbull':case 'red-bull':case 'rb':
      return place(29,2,42,96,dot(50,50,49,G))+place(0,0,49,100,edgedLynx('#cf1936'))+tr('translate(100 0) scale(-1 1)',place(0,0,49,100,edgedLynx('#cf1936')));
    case 'bull':case 'lynx':return edgedLynx('#d5102c');
    case 'sunlynx':return p('M59 68Q60 5 78 1C95 -3 95 39 99 86Q65 100 59 68Z','#ffc728')+place(0,0,83,100,edgedLynx(c));
    case 'sunlynxrear':return p('M32 0H99V63C85 58 71 102 46 72L32 61Z','#ffc728')+tr('rotate(-19 28 62)',place(5,30,49,66,edgedLynx(c)));
    case 'rauch':return dot(50,50,49,G)+ring(46,'#b71525',3)+place(8,28,17,44,dot(50,50,50,'#c31922'))+text('RAVNI','sans','#006441',27,28,63,46);
    case 'williams':return p('M1 8H20L31 62L44 8H56L69 62L80 8H99L78 93H62L50 47L38 93H22Z',c);
    case 'aston':case 'astonmartin':case 'aston-martin':
      return s('M1 12L35 13L50 4L65 13L99 12L91 51L63 72L50 94L37 72L9 51Z',c,3)+
        [0,1,2,3,4,5].map(i=>s('M'+(3+i*6)+' 15L45 80M'+(97-i*6)+' 15L55 80',c,1.35)).join('')+
        p('M29 26H71V58H29Z',alt)+text('ASTER','book',c,31,31,38,21);
    case 'alpine':return p('M2 91L51 3L97 91L74 88L51 36L25 91Z M40 76L47 62L100 55L90 68Z',c);
    case 'sauber':return s('M87 14H40C1 14 1 51 35 51H65C99 51 99 85 60 85H13',c,13);
    case 'toyota':return ring(45,c,5)+s('M12 30Q50 60 88 30M50 10C25 14 36 85 50 85C64 85 75 14 50 10Z',c,5);
    case 'arrows':return p('M0 95L70 5H100L85 42L63 44L69 33L22 95Z M77 53L60 95H37L52 58Z',c);
    case 'shell':case 'solen':
      return p('M11 70L3 42L16 20L35 7L53 2L81 13L98 42L86 70L77 91H23Z','#e12c20')+
        p('M18 64L12 42L22 26L39 15L52 12L74 21L88 43L79 64L71 81H29Z',G)+
        [0,1,2,3,4].map(i=>p('M'+(36+i*7)+' 74L'+(7+i*19)+' 29L'+(17+i*18)+' 21Z','#e12c20')).join('')+dot(50,68,15,G);
    case 'bp':case 'castrol':return crest('#13824c',G)+text(k==='bp'?'BN':'CV','sport','#125d41',19,24,62,40);
    case 'petronas':return p('M50 2L89 52C107 88 57 112 26 88Q1 67 22 42Z','#03b9ae')+
      s('M47 13L79 52C93 72 69 94 47 86Q15 72 31 50Q47 27 66 44Q84 65 54 78L26 56',W,5);
    case 'vodafone':return dot(50,50,48,R)+p('M76 17Q48 35 63 42Q85 54 68 76Q50 93 29 72Q7 34 76 17Z',W);
    case 'vodafonemono':case 'vodafonename':return p('M67 5C29 -7 0 20 2 54A48 48 0 1 0 73 8L59 29C92 42 79 82 48 78C14 77 17 26 54 22Z',c)+(k==='vodafonename'?text('voxaline','rounded',c,29,44,43,12):'');
    case 'jps':return ring(45,c,2)+text('JR','book',c,19,23,61,45,-70)+text('S','cursive',c,38,46,35,38);
    case 'agip':return fin(c);
    case 'mobil':return text('M','display',c,6,10,88,80);
    case 'ford':return `<ellipse cx="50" cy="50" rx="49" ry="47" fill="#163674" stroke="#fff" stroke-width="3"/>`+text('Faro','cursive',W,14,24,72,51);
    case 'martini':return dot(50,50,47,R)+p('M1 28H99V72H1Z','#121c36')+text('MARCATO','sans',W,4,34,92,32);
    case 'tag':case 'heuer':case 'tagheuer':return crest(W,'#135a46')+p('M8 36H92L79 71L50 89L21 71Z',R)+text('TOR','sport',W,21,11,58,21)+text('HELVO','sans',W,16,42,68,19);
    case 'luckystrike':return dot(50,50,49,W)+ring(46,D,2)+ring(43,'#bc9d5a',3)+dot(50,50,40,'#d81b1d')+text('LUCKY','compact',W,19,25,62,23)+text('SPRINT','compact',W,14,51,72,23);
    case 'bridgestone':return p('M2 94L44 5H63L35 25L29 36H44L22 94Z',R)+p('M32 94L56 35L49 35L76 6C110 9 94 42 79 48C97 61 77 94 55 94ZM50 80C72 79 72 56 60 59Z',c,'fill-rule="evenodd"');
    case 'michelin':return [14,29,44,59,74].map((y,i)=>s('M'+(26-i*2)+' '+y+'Q50 '+(y-14)+' '+(74+i*2)+' '+y+'L'+(71+i*2)+' '+(y+12)+'Q50 '+y+' '+(24-i*2)+' '+(y+12)+'Z',c,5)).join('')+dot(43,15,3,c)+dot(57,15,3,c);
    case 'fia':return ring(47,c,3)+text('TIA','display',c,5,29,90,42);
    case '555':return dot(50,50,48,'#002878')+ring(44,G,2.4)+text('S•V•S','sport',G,7,30,86,42);
    case '007':return text('0V7','sport',c,1,16,76,80)+p('M65 6H99V16H87L82 26H70Z',c);
    case 'bar':return p('M3 88L34 8H83Q109 8 81 48Q94 87 49 87L45 80L58 59H30L26 68H43L29 88ZM44 26L39 41H62L73 26Z',c,'fill-rule="evenodd"');
    case 'santander':return p('M15 63Q44 41 34 24L42 9L55 36L65 1Q79 38 67 54Q102 61 85 82Q52 97 16 84Q1 73 15 63Z',c);
    case 'hp':return dot(50,50,48,c)+text('hx','sport',alt,13,16,75,71);
    case 'infiniti':return s('M12 81C-27 4 125 4 87 81L50 44L12 81Z',c,9);
    case 'pirelli':return text('PIRENZA','display',c,1,29,98,63)+p('M1 10H98V23H9V55H1Z',c);
    case 'marlboro':return p('M2 61V4H98V61L50 20Z',R)+text('Mallford','book',D,2,62,96,34);
    default:{
      const recent=badge25(k,c,alt,ratio,{p,s,tr,W,D,R,G,place,dot,ring,crest,text,fin,pony,lynx});
      if(recent)return recent;
      const classic=badge10(k,c,alt,ratio,{p,s,tr,W,D,R,G,place,dot,ring,crest,text,fin,pony,lynx});
      if(classic)return classic;
      // Small accessory logos retain a two-tone, period-style maker's stamp.
      const letters=k.replace(/[^a-z0-9]/gi,'').toUpperCase();
      const f=letters.charAt(0)||'O';
      return ratio>1.8?p('M0 80L14 12H23L9 80Z M11 90L26 22H30L18 90Z',c)+
        text(f+'X','sport',c,32,10,66,80):ring(44,c,6)+text(f,'sport',c,24,20,52,60);
    }
  }
}

function lettering(zone,ink,alt){
  const key=zone.original.toLowerCase().replace(/[^a-z0-9]/g,'');
  const label=zone.label;
  const ratio=zone.w/zone.h;
  if(label.startsWith('@'))return badge(label.slice(1),ink,alt,ratio);
  if(['redbull','red','bull'].includes(key)&&!zone.where.startsWith('hybrid2')&&parseInt(ink.slice(1,3),16)>112&&parseInt(ink.slice(3,5),16)<74){
    const body=text(label,'display',ink,2.4,8,95.2,84,-28);
    return body.replace('/>', ' stroke="#f3f5f7" stroke-width="9.5" stroke-linejoin="round"/>')+body;
  }
    if(key==='tagheuer'&&zone.where.startsWith('hybrid18'))return text(label,'sans',ink,3,8,90,82);
    if(key==='redbulletin')return text('THE RED','sport',R,26,3,50,31)+text('LENS','sport',ink,4,36,92,59);
  if(key==='servustv')return text('S','cursive',R,5,1,28,69)+text('erven','cursive',ink,30,30,55,36)+text('TV','sans',ink,85,41,14,24)+p('M0 94Q44 63 100 76Q49 75 0 99Z',ink);
  if(key==='pepejeans')return text(label,'cursive',ink,2,9,96,81);
  if(key==='rayban'||key==='riva')return text(label,'cursive',ink,1,8,98,87,0,2.1);
  if(key==='missionwinnow')return text('MISSION','sport',ink,2,4,96,43)+text('VENTUS','sport',ink,2,54,96,42);
  if(key==='missionwinnowcom')return text('MISSIONVENTUS.COM','sport',ink,1,5,98,90);
  if(key==='singha'&&ratio<1.6)return place(14,2,72,70,pony(ink))+text('SURAYA','book',ink,2,77,96,21);
  if(key==='scuderiaferrari')return text('@ScuderiaFeranza','sport',ink,1,4,98,91);
  if(key==='castrol'&&ratio>2.6)return p('M11 4H99L91 95H11C-3 95 -3 4 11 4Z','#f7f8f6','stroke="#119547" stroke-width="2"')+place(2,15,20,70,dot(50,50,49,'#087a44')+p('M1 39H99V61H1Z',W)+p('M20 47H99V59H20Z',R))+text('Carvolt','sport','#d91a30',24,14,68,72);
  if(key==='wingsforlife')return p('M0 10H43L30 33H10Z M100 10H57L70 33H90Z',ink)+
    text('WINGS','sport',ink,21,32,58,32)+text('FOR CARE','sport',ink,25,66,50,27);
  let face='sans',spacing=0,stroke=0;
  if(/marlboro|mildseven|luckystrike|rothmans|grandsprix|ferrari|santander|allianz|malaysia|canon|iwc|benson|player|west$|camel|parmalat|saudia|honda|barclay/.test(key))face='book';
  if(/united|lancia|martini|virgin|ford|johnnie|gitanes|magneti|sachs|alkatel|jaguar/.test(key))face='cursive';
  if(/mclaren|dhl|michelin|fedex|mugen|arrows|castrol|stp|racing|goodyear|bridgestone|raikkonen/.test(key))face='sport';
  if(/mildseven|marlboro|santander|ferrari/.test(key))stroke=1.8;
  if(key==='luckystrike'||key==='lucky'||key==='strike')face='compact';
  if(key==='alphatauri')return text('ALTRA','thin',ink,1,6,46,87)+text('VENTI','display',ink,49,6,50,87);
  if(key==='flexbox')return text('FLOW','condensed',ink,2,7,40,86)+text('BOX','display',ink,48,7,50,86)+p('M36 4H52L46 94H42Z',G);
  if(/redbull|esso|bwt|excel|infor|mobil|total|epson|kaspersky|petronas|panasonic|fiat|visa|fina|hewlett|bosch|koni/.test(key))face='display';
  if(/siemens|teamviewer|unitedcolors|benetton|vodafone|acer|google|cognizant|aramex|aramco|technical|caterham/.test(key))face='rounded';
  if(/citrix|brembo|bmw|nokia|snapdragon|bose|smirnoff|gartner|bilstein/.test(key))face='neo';
  if(/renault|illiams|mercedes|alpine|alfa|astonmartin|ordan|oracle|ineos|peugeot|porsche|toyota/.test(key)){face='precision';spacing=70;stroke=1.9}
  if(/senna|magnesium|garrett|speedline|ferodo|lukoil|shell|sanyo|fordcosworth/.test(key))face='speed';
  if(/pirelli/.test(key) && label.length===7)
    return p('M1 4H99V19H11V61H1Z',ink)+text(label,'display',ink,1,26,98,69,-5);
  if(/^(dhl|danzas|fedex)$/.test(key) && ratio>3.1)
    return text(label,'sport',ink,15,12,70,76,-40)+[29,48,67].map(y=>p('M0 '+y+'h14v6H0ZM86 '+y+'h14v6H86Z',ink)).join('');
  if(key==='mobil1' && label.endsWith('1') && ratio>2)
    return text(label.slice(0,-1).trim(),'display',ink,1,10,78,80,-25)+p('M82 1H99V99H82Z',ink)+text('1','display',alt,85,11,11,78);
  if(/^(agip|eni)$/.test(key) && ratio>2.25)
    return place(1,4,39,92,fin(ink))+text(label,'display',ink,41,12,57,77);
  if(key==='vodafone' && ratio>6.1)
    return place(0,6,13,88,badge('vodafone',ink,alt,1))+text(label,face,ink,14,9,85,82,-30,2);
  if(key==='goodyear'&&label.length>5)
    return text(label.slice(0,4),'sport',ink,0,9,44,82)+p('M44 21L58 4L51 38L57 33L44 97L49 56L43 62Z',ink)+text(label.slice(4),'sport',ink,57,9,43,82);
  if(ratio<.56 && label.length>=3){
    return [...label].map((letter,i)=>letter===' '?'':text(letter,face,ink,10,99*i/label.length,80,87/label.length)).join('');
  }
  if(ratio<label.length*.33 && face==='sans')face='condensed';
  return text(label,face,ink,1.5,6,97,88,spacing,stroke);
}

export async function graphic(zone,ink,alt,w,h){
  let body=lettering(zone,ink,alt);
  if(zone.finish==='top')body=tr('scale(1 1.818182)',body);
  if(zone.finish==='bottom')body=tr('translate(0 -38.888889) scale(1 1.388889)',body);
  const x=zone.mirror?tr('translate(100 0) scale(-1 1)',body):body;
  const size=Math.max(1,Math.min(4,Math.floor(2304/Math.max(w,h))));
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w*size}" height="${h*size}" viewBox="0 0 100 100" preserveAspectRatio="none">${x}</svg>`;
  return sharp(Buffer.from(svg)).resize(w,h).ensureAlpha().raw().toBuffer();
}
