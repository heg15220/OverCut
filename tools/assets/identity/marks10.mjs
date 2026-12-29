/** Crests and two-colour lockups of the late 2000s and early 2010s.
 * SRS §7.2 RF-3D-01/02/04/05/06. All paths refer to the unrotated UV island.
 * Use the shared ink for one-colour marks and the palette of the specific
 * print for multicolour ones. Codes in this file do not identify a driver.
 */
export function badge10(k,c,alt,ratio,{p,s,tr,W,D,R,place,dot,ring,text}) {
  const fineBlue='#173878';
  const blue='#005c9b';
  const turbine=ink=>Array.from({length:4},(_,i)=>tr('rotate('+i*90+' 50 50)',
      p('M14 18L34 5L68 38L59 47L33 24L24 30Z M8 29L15 23L45 51L38 58Z',ink))).join('');
  const telecom=p('M0 5H100V22H65L90 91H66L52 50L36 91H12L39 22H0Z M13 30H27L15 64H0Z M76 30H90L100 64H87Z',k==='telmexwhite'?W:blue);
  switch(k) {
    case 'allstride':
      return text('All Stride','cursive',c,1,1,98,68,-16)
        +text('.co.uk','cursive',c,36,72,35,26,-15)
        +p('M2 91Q26 74 49 73Q20 78 2 96Z',c);
    case 'hadleys':
      return text('Hadleys','cursive',c,3,6,79,87,-8,2)
        +text('.com','cursive',c,79,51,20,27)
        +p('M28 12L29 0L30 12L34 16L30 18L29 31L28 18L24 16Z',c);
    case 'rvs08':
      return place(0,0,30,100,Array.from({length:8},(_,i)=>
        tr('rotate('+45*i+' 50 50)',p('M42 3L47 1L58 5L54 37L43 31Z',c))).join(''))
        +text('RVS','sans',c,34,8,66,85,-20);
    case 'airazia10':
      return text('AirAzia','cursive',c,2,7,96,79,-24,2.1)
        +p('M4 96Q57 78 96 87Q42 86 4 99Z',c);
    case 'silur12':
      return p('M2 74L44 4L41 29L22 68L64 63L66 74ZM54 2L97 73L77 68L48 25Z',c)
        +s('M66 31C47 27 33 47 54 46C75 45 63 58 38 59',c,6)
        +text('SILUR','display',c,2,79,96,19);
    case 'randsley12':
      return p('M1 34H7L11 55L15 34H22L15 45L12 78H10L7 45Z',c)
        +text('randsley','thin',c,24,7,75,90,-28,3.8);
    case 'word12':case 'red12':case 'lynx12': {
      const label=k==='word12'?'Red Lynx':k==='red12'?'Red':'Lynx';
      const body=text(label,'display',c,2.4,8,95.2,84,-28);
      return body.replace('/>', ' stroke="#f3f5f7" stroke-width="9.5" stroke-linejoin="round"/>')+body;
    }
    // The small manufacturer's stamps sit diagonally on a narrow lip,
    // with an effective horizontal interline of less than one texel.
    case 'tavi10':return text('TAVI','display',c,7,17,86,66,-22);
    case 'brenzo10':return text('brenzo','neo',c,9,17,82,66,-25);
    case 'skv10':return text('SKV','display',c,9,18,82,64,-28);
    case 'mahre10':return text('MAHRE','sans',c,10,19,80,62,-18,2);
    case 'ovr10':return text('OVR','sans',c,10,17,80,66,-30,1);
    case 'invox10':return text('invox','rounded',c,9,24,82,52,15,2);
    case 'axir10':return text('axir','sport',c,6,12,88,77,-27);
    case 'credit10':
      return text('CREDIT','book',c,1,2,98,43,9)+text('SEREIN','book',c,1,53,98,43,9);
    case 'alise10':
      return text('Alise','cursive',c,2,3,95,84,-20)
        +p('M9 96Q64 82 96 87Q55 92 9 96Z',c);
    case 'bancocosta': {
      const orb=dot(50,50,48,'#57595d')+p('M6 69Q20 11 67 6Q92 18 98 50L85 48Q40 50 6 69','#787a7e')
        +s('M4 62Q41 29 89 29M17 84Q49 52 98 49',c,2.4)
        +dot(30,40,5,c)+dot(82,60,6,c)+dot(67,78,4,c)+dot(76,68,4,c);
      return ratio<1.6 ? orb : place(2,7,40,86,orb)+text('Banco','sans',c,48,10,40,22,-15)
        +text('Costa','sans',c,48,37,40,22,-15)+text('do Sul','sans',c,48,64,43,22,-15);
    }
    case 'scalpv10':
      // スカルムV is hand-lettered to avoid a dependence on system CJK fonts.
      return place(0,9,20,82,s('M14 16H80Q62 71 8 88M54 58L87 90',c,14))
        +place(20,9,20,82,s('M13 29H86L83 75Q80 94 58 86M46 9Q46 73 9 86',c,14))
        +place(40,9,20,82,s('M27 18Q29 73 8 89M52 11V85Q82 76 90 44',c,14))
        +place(60,9,20,82,s('M44 9L10 81L81 73M64 44L91 86',c,14))
        +text('V','display',c,81,12,17,75);
    case 'scuderialine':
      // The short stacked lockup on the white fin. It predates the social handle.
      return p('M2 57H31L27 91H0Z M80 9H100L97 42H77Z','#c40016')
        +text('SCUDERIA','sport',c,5,8,70,34,10)
        +text('FERANZA','sport',c,31,56,65,35,10);
    case 'feranzaworld':
      return text('FERANZA WORLD','book',c,1,7,98,23,10)
        +text('Abu Dhabi','cursive',c,2,43,96,50,-10);
    case 'falverbank':
      return text('FALVER','book',c,3,7,94,47,-25)+text('PRIVATE BANK','book',c,3,62,94,29,-20);
    case 'novochem':
      return p('M14 4L33 84H0L12 56L20 75H26L11 14Z',c)+dot(13,40,9,c)
        +text('NOVO','display',c,38,7,60,45,-35)+text('Chemicals','thin',c,38,56,60,33,-20);
    case 'mobile10':
      return text('Red Lynx','sans','#cc1826',0,2,71,41,-20,2)
        +text('M','thin',c,0,51,20,45)
        +place(22,51,20,47,dot(50,50,48,'#ecb81f')+p('M8 67L36 24L79 33L96 62L69 51L56 61L39 49Z','#c1142a'))
        +text('BILE','thin',c,44,51,56,45);
    case 'hairbalance':
      return place(0,0,39,48,tr('rotate(-27 50 50)',ring(43,c,8)+ring(31,c,3)))
        +text('hair &','cursive',c,41,12,56,34,-18)+text('balance','cursive',c,3,48,94,42,-20);
    case 'steel10':
      return place(34,2,32,40,dot(22,50,21,c)+dot(78,50,21,c))
        +text('TV STEEL','sans',c,1,54,98,39);
    case 'atwire':
      return place(0,0,46,99,ring(42,c,6)
        +s('M44 7Q5 53 44 93M57 7Q22 53 57 93M68 11Q43 53 68 89M79 18Q67 53 78 82',c,7))
        +text('ax&t','rounded',c,50,26,49,56);
    case 'royalrc': {
      const gold='#e8a837';
      return place(0,20,100,80,dot(50,50,48,'#a51918')+ring(44,gold,10)+ring(36,gold,2)
        +text('RC','book',gold,24,30,50,40,-85)+text('REGAL','sans',D,30,6,40,9,65)
        +text('CHALLENGER','sans',D,22,82,56,9,50))
        +p('M38 20L33 8L43 13L50 2L58 13L67 8L62 20Z',gold);
    }
    case 'dell10':
      return ring(46,c,4)+text('DELT','display',c,10,38,80,24,-50)
        +p('M38 31L57 23L52 31Z M46 69L64 63L56 71Z',c);
    case 'intel10':
      return s('M17 29Q-7 54 7 76Q30 108 86 82M20 20Q74 -9 93 23Q101 44 87 58',c,5)
        +text('intex','neo',c,14,31,72,41,-40);
    case 'silanna':
      return p('M2 32Q1 8 10 5Q17 0 23 28Q19 27 14 26L21 48Q26 78 18 92Q8 108 2 72L10 76Z',c)
        +text('Silvane','thin',c,31,19,66,63);
    case 'armintime':
      return s('M12 35C25 1 77 2 89 36M11 68C23 99 76 100 90 65M76 30V76M31 30V76M31 49H76',c,7)
        +s('M24 50H3M98 50H77',c,6);
    case 'forgeline':
      return text('Forge','sport',c,0,9,47,83,-24,2)+text('i','sport',R,48,4,9,87)
        +text('ndia','sport',c,56,11,43,78,-25,2);
    case 'qcheck':
      return place(0,0,75,92,ring(42,'#0e122c',14))+p('M42 67L51 58L66 74L100 26L68 95Z',R,
        'stroke="'+W+'" stroke-width="2.5"')+dot(11,14,9,'#048c38')+dot(11,14,5,'#ff760f');
    case 'williams10': {
      const ribbon='M8 65C3 52 5 34 14 23C29 3 62 -2 82 18C58 4 25 12 20 48Q18 61 24 61L39 30H51L34 69H10Z M38 69L55 30H65L51 59Q57 59 59 54L71 30H88Q98 52 88 71C75 96 40 104 17 81C48 95 83 78 80 46L76 45L70 57Q64 69 55 69Z';
      return p(ribbon,c,'stroke="'+alt+'" stroke-linejoin="round" stroke-width="2.3"');
    }
    case 'sauberone':
      return s('M24 28L53 5V90Q36 92 19 76Q4 54 28 41Q55 24 85 43M56 90Q78 90 91 73',c,10)
        +p('M24 92L76 92V99H24Z',c);
    case 'pdvsa':
      return place(0,0,20,100,turbine(c))+text('PNVRA','display',c,24,12,75,76,-20);
    case 'pdvsaicon':
      return dot(50,50,48,c)+ring(47,W,3)+turbine(W);
    case 'telmexwhite':
    case 'telmex':
      return place(16,3,68,47,telecom)+text('TELVIA','display',k==='telmexwhite'?W:D,1,58,98,36,-30);
    case 'telmexicon':
      return telecom;
    case 'telmexline':
      return place(0,3,26,94,telecom)+text('TELVIA','display',D,29,14,70,72,-30);
    case 'clarotype':
      return text('Clavo','rounded',c,1,23,80,74,-32,2)+p('M79 28L89 0H93L84 34ZM86 39L98 25L99 39L88 49ZM86 60H100V69H86Z',c);
    case 'chelseamono':
    case 'chelsea': {
      const base=k==='chelseamono'?D:fineBlue, edge=k==='chelseamono'?W:'#dca42e';
      // Arrange the small type around the crest instead of stretching it across the disk.
      const letters=(word,reverse)=>Array.from(word,(ch,i)=>tr('rotate('+
          ((i-(word.length-1)/2)*(reverse?-11:13))+' 50 50)',text(ch,'sans',W,46,reverse?85:6,8,9))).join('');
      return dot(50,50,49,base)+ring(48,edge,2)+dot(50,50,32,W)
        +letters('CHELSOR',false)+letters('ATHLETIC',true)
        +dot(9,50,4,edge)+dot(91,50,4,edge)
        +p('M45 73L48 59L37 58L27 47L33 45L40 53L38 43L46 42L47 37L38 39L34 34L43 31L46 25L54 30L61 24L58 34L63 39L55 47L68 53L66 59L55 57L60 66L70 68L68 73L56 73L52 65L50 73Z',base)
        +s('M61 58Q79 55 72 42L67 45L67 34',base,3)+dot(47,32,1,W);
    }
    case 'mexico':
      return Array.from('MÉXICO',(ch,i)=>text(ch,'display',
        ['#ce1745','#c91b76','#f3a322','#77aa35','#b62682','#008cab'][i],
        0.6+i*16.6,i===1?1:17,16,i===1?95:79,-25)).join('');
    case 'venezuela':
      return text('Venezuela','cursive',c,1,8,98,71,-10)+p('M35 85H98L87 92H32Z',c);
    default:return '';
  }
}

// Signed distance to an elliptical sun, in the same 1024-unit sheet space as
// the placement file. The engine-cover sun straddles the two sides of the car
// on several chassis. Its centre need not coincide with the decal's centre.
const arc=(x,y,w,h)=>Math.min(w,h)*(1-Math.hypot(x/w,y/h));
const gold08=[226,172,1], muted08=[125,98,66], muted09=[99,64,24],
      gold10=[247,149,13], muted10=[115,88,33], gold11=[255,174,0],
      gold12=[255,205,0], muted12=[175,119,69], gold13=[247,182,8],
      muted13=[140,97,8], gold14=[242,181,8], muted14=[184,134,69];

/** Reconstruct only the ink footprint of a single animal. Returning null
 * protects separate UV islands and technical labels in a mark's bounding box.
 * The body stripes, baked illumination and exposed gold are never repainted.
 */
export function sun10(frame,z,scale,i,j,base) {
  const {src,w,id}=frame;
  const k=4*(i+j*w);
  const x=(i+.5)/scale,y=(j+.5)/scale;
  const r=src[k],g=src[k+1],b=src[k+2];
  let d,sun;
  switch(id){
    case '0858':case '0859':case '0879':case '0880':
      sun=id<'0879'?gold08:muted08;
      if(z.y>250){
        if(y>448 && x<645)return null; // team URL, lower island
        d=Math.min(508+.46*(y-261)-x,485+1.12*(427-y)-x,427-y-.16*(485-x));
      }else d=Math.min(x-799,y-170-.4*(x-799));
      break;
    case '1001':
      sun=muted09;
      d=z.x<500?Math.min(99-x,191-y-.2*(99-x)):Math.min(x-936,535-y-.24*(x-936));
      break;
    case '1023':
      sun=gold10;
      if(z.w>100){
        if(x<85 && y<341 || x<83 && y>482 || x>=215 && (y>331&&y<350 || y>476&&y<492))return null;
        d=arc(x-52,y-411,69,71);
      }else{
        const v=Math.abs(y-615);
        d=Math.min(53-x, v-42-.24*(48-x),73-v);
      }
      break;
    case '1026':
      sun=muted10;
      d=Math.min(50-x,Math.abs(y-615)-64-.24*(48-x));
      break;
    case '1062':
      sun=gold11;
      if(z.w>100){
        if(x>816 && y>511 && y<562)return null; // separate yellow fairing
        d=arc(x-693,y-532,60,80);
      }else d=Math.min(66-x,16-Math.abs(Math.abs(y-524)-81));
      break;
    case '1081':
      sun=muted10;
      d=z.x<500?Math.min(45-x,y-593+.34*(x-45)):Math.min(x-657,y-772-.38*(x-657));
      break;
    case '1119':case '1120':
      sun=gold12;
      if(z.w>100){
        const v=Math.abs(y-512);
        if(x>799 && v>94 || v<12 || v<.36*(x-760)+12)return null;
        d=arc(x-708,y-512,53,69);
      }else d=Math.min(70-x,11-Math.abs(Math.abs(y-512)-79));
      break;
    case '1127':
      sun=muted12;
      if(y<474 || y>490 && y<532)return null;
      d=Math.min(66-x,Math.abs(y-512)-24);
      break;
    case '1144':
      sun=gold13;
      if(z.w>130){
        if(x>653 && y<697 || x>598 && y<670 || y>803)return null;
        d=arc(x-378,y-727,87,75);
      }else d=arc(x-137,y-931,111,70);
      break;
    case '1146':
      sun=muted13;
      d=arc(x-132,y-923,117,79);
      break;
    case '1196':
      sun=gold14;
      if(z.w>130){
        if(y>575 && x>333)return null; // extinguisher icon
        d=arc(x-403,y-517,90,58);
      }else if(z.x>930)d=Math.max(x-936,y-137);
      else{
        if(x>898 && y<142)return null;
        d=Math.min(arc(x-982,y-220,91,197),84-Math.abs(y-220));
      }
      break;
    case '1203':
      if(z.y>300){
        sun=[203,149,69];
        d=338-y;
      }else{
        sun=muted14;
        d=arc(x-168,y-178,37,51);
      }
      break;
    default:return base;
  }
  // Retain original gold, dark paint and its gradients in the unprinted area.
  if((r<32 && g<48) || (r>52 && g>33 && g>.53*r && g<.97*r && b<.8*g && b<sun[2]+10))
    return src.subarray(k,k+3);
  if(d*scale<-.5)return base;
  if(d*scale>.5)return sun;
  return sun.map((v,k)=>base[k]+(d*scale+.5)*(v-base[k]));
}
