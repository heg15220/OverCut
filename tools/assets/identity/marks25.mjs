/** Original small badges for late-season UV sheets. SRS §7.2 RF-3D-01/02/04/05/06.
 * The printer positions and rotates these unit graphics, including on transparent decals.
 */
// The RB22 has a second set of black wordmarks woven into a navy surface.
// Recover only the blue channel, leaving the raised motifs and trim intact.
export function carbon25({src,dst,w,h},i,j,span) {
  const at=(j*w+i)*4;
  if(dst[at]||dst[at+1]||dst[at+2]>52)return null;
  let blue=src[at+2];
  if(blue<47)for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    for(let d=2;d<span*.24;d+=2){
      const x=i+u*d,y=j+v*d;
      if(x<0||y<0||x>=w||y>=h)break;
      const p=(y*w+x)*4;
      if(src[p]||src[p+1])break;
      blue=Math.max(blue,src[p+2]);
      if(blue>=47)break;
    }
    if(blue>=47)break;
  }
  return blue>12?[0,0,blue]:null;
}

export function badge25(k,c,alt,ratio,{p,s,tr,W,D,R,G,place,dot,ring,crest,text,fin,pony,lynx}) {
  const spin=(n,body)=>Array.from({length:n},(_,i)=>tr('rotate('+360*i/n+' 50 50)',body)).join('');
  const twin=body=>body+tr('translate(100 0) scale(-1 1)',body);
  const disc=()=>dot(50,50,45,c);
  const square=(x,y,w,h,tone)=>p('M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z',tone);
  switch (k) {
    case 'r6turbo':
      return text('R6 TURBO 4E','sport',c,1,1,98,98,-35,1);
    case 'bwt':
      return p('M11 3L39 21V56Q39 70 52 70Q63 70 63 58Q63 50 46 41V24L71 39Q88 49 85 66Q79 94 46 89Q22 86 22 58V23L11 16Z',c)
        +s('M12 24V58Q12 97 49 97Q87 98 92 65Q95 45 76 33L44 13',c,5);
    case 'bwl': {
      const tint=c==='#06346e'?W:'#13141a';
      return text('BWL','display',tint,3,7,93,85,-50,8)+text('BWL','display',c,3,7,93,85,-50,2);
    }
    case 'msc':
      return place(0,7,24,86,spin(10,p('M44 21L50 1L56 21Z',c))+ring(28,c,4)+text('V','book',c,36,32,28,38))
        +text('MSV','book',c,28,9,71,81);
    case 'business':
      return ring(45,c,6)+dot(49,25,11,c)+p('M7 39L45 48L78 25L84 34L56 56L75 81L58 88L41 65L27 80L16 68L32 54Z',c);
    case 'change': {
      const ocean=c===W?W:'#e577a1';
      return place(27,0,45,43,ring(44,ocean,6)+p('M8 26L26 13L36 24L61 32L43 50L50 68L38 89L34 63L19 55L24 40Z M58 16L84 24L94 43L68 38L59 61L51 39Z',ocean))
        +text('SHAPE','display',c,4,43,92,19)+text('THE WORLD','display',c,8,64,84,15)
        +text('sip by sip','cursive',ocean,24,81,69,18);
    }
    case 'castore':
      return twin(p('M48 73Q20 59 1 4L15 10L47 50L25 12L37 19L49 47Z M43 74L9 51L1 30L23 52Z',c))
        +text('CASTRA','neo',c,9,79,82,16,130);
    case 'binance':
      return spin(4,p('M10 40L50 0L65 14L51 28L38 20L24 35L30 44Z',c))+p('M50 32L68 50L50 68L32 50Z',c);
    case 'apecoin':
      return ring(46,c,6)+p('M13 57L20 30L47 11L43 35L81 24L71 49L84 70L56 89L44 67L27 74L28 50Z',c)
        +p('M53 51L68 45L61 56Z',alt);
    case 'bancobrb':
      return square(0,24,28,65,c)+s('M6 80L23 42M4 35L23 75',alt,4)+text('BLB','sport',c,31,23,68,67)
        +text('banco','sans',c,1,1,30,18);
    case 'arctic':
      return p('M0 92L19 4L39 92L22 62L13 79L9 56Z',c)+text('ARCTIC','sans',c,44,6,55,39)+text('WIND','sans',c,46,51,50,41);
    case 'modo':
      return place(0,0,34,100,spin(4,p('M46 7L60 34L89 41L57 43L48 25L34 39Z',c)))
        +text('moda','rounded',c,38,4,61,44)+text('CASINO','sans',c,36,54,63,38);
    case 'mntn':
      return p('M2 5H98V95H2Z',c)+p('M17 76V22L43 50L60 28L83 52V72L57 52L40 72L31 57L27 76Z',alt);
    case 'oakberry':
      return p('M2 69L26 12Q46 -5 54 28L45 48L42 25L28 55L34 62L32 68Z',c)
        +dot(37,18,3,alt)+text('OAKBEECH','cursive',c,1,58,97,32,0,2)+square(1,93,46,4,c);
    case 'wh':
      return s('M8 20L50 3L92 20V93H8Z M50 70L18 24H82Z',c,4)+text('WN','display',c,32,27,36,21)
        +p('M15 46L48 81L84 46V58L50 90L15 58Z',c);
    case 'citi':
      return text('crest','neo',c,1,29,98,66,-50)+s('M13 26Q47 -11 86 26',c,8);
    case 'rcibank':
      return place(0,0,47,100,disc()+text('RVI','display',alt,11,36,78,32))
        +text('BANK','sans',c,49,22,47,23)+text('SERVICES','sans',c,49,53,49,23);
    case 'dupont':
      return s('M16 21Q30 2 50 4Q71 4 89 21M16 79Q30 98 50 96Q71 96 89 79',c,7)+text('DUPORT','compact',c,2,24,96,55);
    case 'coreweave':
      return p('M2 50L17 4H43L35 25H25L17 50L25 75H37L45 96H17Z M38 45L53 5L60 23L45 65Z M48 78L68 5L77 25L57 97Z M67 81L90 4L98 21L75 98Z',c);
    case 'maaden':
      return s('M3 83L24 16H37L45 33L32 75L60 16H74L97 83H51L61 59',c,11);
    case 'valvoline':
      return p('M0 5H30L64 88H36Z','#c5262b')+p('M37 89L69 5H99L66 90Z','#0876a5')+p('M37 89L50 57L58 75L49 89Z','#13486e');
    case 'pepperstone':
      return p('M8 18L63 9Q93 5 94 32Q98 71 47 68L38 94L11 87Z',c)
        +p('M23 33H61Q76 34 71 45Q69 53 50 53L54 44L43 45L33 73L23 71L33 40H22Z',alt);
    case 'bombardier':
      return p('M2 2H46L72 29H30Z M8 39H81L98 50L81 61H20L46 50Z M30 71H72L46 98H2Z',c);
    case 'hpopen':
      return p('M2 50A48 48 0 1 0 98 50A48 48 0 1 0 2 50Z M34 10H43L35 35H52L39 73H29L39 43H32L21 73H12Z M55 35H65L67 47L77 35H88L70 56L75 73H65L62 62L45 88H33L59 54Z',c,'fill-rule="evenodd"');
    case 'celsius':
      return p('M21 25Q49 -14 83 21Q59 19 47 39Q27 76 74 75Q87 75 95 61Q72 108 31 89Q7 82 12 53Z',c)
        +dot(19,12,8,c);
    case 'ibm':
      return Array.from({length:8},(_,i)=>'<clipPath id="grid'+i+'"><rect x="0" y="'+(2+i*12)+'" width="100" height="8"/></clipPath><g clip-path="url(#grid'+i+')">'+text('IBV','book',c,1,1,97,96,-45,5)+'</g>').join('');
    case 'bo':
      return text('B','rounded',c,1,1,43,98,-30)+text('&','sans',c,53,0,45,46,-45)
        +text('O','rounded',c,46,48,53,52,-40);
    case 'omr':
      return place(0,0,37,100,ring(41,c,13)+p('M50 14L84 71H16Z',c))
        +p('M42 25L50 9V92H42Z M53 25L63 9V92H53Z M65 25L75 9V92H65Z M78 9Q103 20 89 47L98 91H87L77 50Q95 37 78 28Z',c);
    case 'genesys':
      return dot(71,12,12,c)+dot(73,84,12,c)+p('M11 45Q14 36 28 36H76Q97 44 76 65H28Q7 63 11 45Z',c);
    case 'vantage':
      return p('M3 9H29L64 80L50 98Z M32 9H98L75 63L65 47L72 26H43Z',c);
    case 'svgw':
      return ratio>2
        ?text('VGX','display',c,1,6,62,86,-60)+text('PLAY','neo',G,65,41,34,51,-40)
        :text('VGX','display',c,1,6,98,48,-60)+text('PLAY','neo',G,26,57,53,35,-40);
    case 'rayban': {
      const shade=parseInt(c.slice(1,3),16)>122?text('Ray-Vex','cursive',D,4,19,93,76,-68,4):'';
      return tr('rotate(-10 50 50)',shade+text('Ray-Vex','cursive',c,1,14,93,76,-68,3));
    }
    case 'scuderiatag':
      return text('@ScuderiaFeranza','sport',c,1,4,98,91);
    case 'ferrariname':
      return text('Feranza','book',c,1,11,98,84,55,2)+square(1,5,86,8,c);
    case 'okx':
      return p('M2 5H30V85H27L31 97H21L18 85H2Z M11 30H21V61H11Z',c,'fill-rule="evenodd"')
        +p('M34 5H45V37H54V5H65V42H59V72H54V95H45V72H40V42H34Z M69 5H80V32H87V5H98V36H90V65H98V95H87V68H80V95H69V65H77V36H69Z M80 39H87V61H80Z',c,'fill-rule="evenodd"');
    case 'dropbay':
      return twin(p('M1 22L22 4L46 24L24 42Z M4 59L26 39L46 59L31 74Z',c))+p('M25 79L50 64L76 79L49 97Z',c);
    case 'arrow':
      return p('M1 92L9 8H12L20 92H17L15 71H6L4 92Z M7 60H14L10.5 22Z M22 92V8H32C40 8 40 56 33 56L40 92H36L28 46H32C36 46 36 18 32 18H25V92Z'
        +'M39 8H42L48 76L54 8H57L49.5 92H46.5Z M63 8H70C78 8 78 92 70 92H63C55 92 55 8 63 8Z M63 18C59 18 59 82 63 82H70C74 82 74 18 70 18Z'
        +'M78 8H82L88 39L94 8H98L90 50L98 92H94L88 61L82 92H78L86 50Z',c,'fill-rule="evenodd"');
    case 'cirro':
      return [14,27,42,30,17,29,43,33,17].map((h,i)=>square(4+i*10,26-h/2,4,h,c)).join('')
        +text('CIRRO','display',c,9,55,83,38,64);
    case 'estrelladry':
      return text('Estrella','roman',c,1,1,98,33,-40)+text('Marina','roman',c,4,36,92,32,-40)+text('0,0','thin',c,31,72,38,26);
    case 'dqworld':
      return place(0,0,22,100,p('M6 57Q31 3 98 48Q40 -31 6 57Z','#15a4b9')
        +p('M40 11Q16 49 76 72Q23 70 40 11Z','#ce297c')+p('M10 40Q9 92 77 84Q49 103 20 85Q3 73 10 40Z','#80dbad'))
        +text('DQ WORLD','display',c,25,24,74,55,25);
    case 'chromatype':
      return text('Chr','rounded',c,1,7,43,91,-47)+text('ma','rounded',c,62,20,37,77,-35)
        +place(44,14,18,80,[0,120,240].map((a,i)=>tr('rotate('+a+' 50 50)',p('M14 20Q51 -19 93 28L55 24Q33 23 25 49Z',['#e63523','#fbbd05','#31a754'][i]))).join('')+dot(50,50,21,'#3885e8'));
    case 'workarc':
      return s('M18 45Q45 -18 82 43',c,6)+text('workarc','rounded',c,2,43,96,55,20);
    case 'fvia':
      return ring(46,c,4)+p('M11 38L93 12L47 91L41 49L65 28L36 45Z',c);
    case 'delt':
      return text('D','display',c,2,5,25,53,-55)+tr('rotate(-10 41 35)',text('E','display',c,28,5,25,52,-55))
        +text('LT','display',c,54,5,44,53,-55)+text('Technologies','thin',c,1,63,97,35);
    case 'hilven':
      return s('M3 4H97V65H3Z',c,4)+text('Hilven','book',c,12,16,76,37,20)
        +text('FOR THE STAY','display',c,2,75,95,24,60);
    case 'dewort':
      return text('DeVort','display',c,2,24,96,52,-35)+square(1,2,98,13,c)+square(1,85,98,13,c);
    case 'velo':
      return p('M0 5H8L15 51L21 5H29L15 95Z',c)
        +text('OLA','rounded',c,28,4,70,91,-34);
    case 'marketmono':
      return ring(46,c,3)+s('M4 35L33 41L45 36L64 58L75 58L85 49L96 45M5 57L21 50L48 74L55 70L56 65L62 66L65 61M32 41L24 48L42 44L57 62M22 24L43 32L59 24L76 30L91 26M38 58L48 67M50 54L59 61',c,3);
    case 'colorwindow':
      return p('M2 5L49 1V47H2Z','#ef5428')+p('M53 1L98 8V47H53Z','#80b61c')
        +p('M2 51H49V98L2 92Z','#0aa5d2')+p('M53 51H98V92L53 98Z','#ffba14');
    case 'enimono':
      return tr('translate(100 0) scale(-1 1)',lynx(c))+p('M87 35Q63 16 70 3L97 18Z',c);
    case 'greene':
      return s('M44 13H23Q7 17 7 47Q7 83 21 87H44V47H23V56H35V74H21Q14 71 14 48Q14 24 24 24H36V36H23M48 13V90',c,4)
        +text('Greene','sans',c,52,15,47,30)+text('Trent','sans',c,52,52,44,32);
    case 'rb25top': {
      // Capot, 1532. La trama de carbono y el sol cruzan esta misma isla.
      const gold='#e6be00';
      const pattern='<defs><pattern id="twine" width="1.85" height="3.2" patternUnits="userSpaceOnUse">'
        +square(0,0,1.85,3.2,'#090809')+p('M0 0H.62L0 1.08Z M0 3.2V2.1L1.23 0H1.85V1.07L.62 3.2Z','#211e21')+'</pattern></defs>';
      return pattern+p('M0 12L100 35V100H0Z','url(#twine)')
        +p('M8 0H41V18Q29 81 0 96V66L8 16Z',gold)
        +tr('translate(100 0) scale(-1 1)',place(0,0,99,111,lynx(c).replace('/>', ' stroke="'+gold+'" stroke-width="2.7" stroke-linejoin="round"/>')));
    }
    case 'rb25side':
      return p('M0 0H43L100 35V100H0Z','#10141e')
        +p('M.8 .7H5L34 68Q22 88 21 100H0V81L.7 80Z','#e6be00')
        +p('M.5 18L4 2Q25 3 39 9L62 21L71 24L76 46L84 41L91 56L94 56L99 79L97 84L87 77L81 80L64 63L56 61L46 66L41 58L23 71L38 71L31 92L20 97L12 87L17 78L8 78L5 88L1 83L5 56L1 65Z',c,'stroke="#e6be00" stroke-width="1.5" stroke-linejoin="round"')
        +p('M1 43L5 30L8 44L5 39Z M9 72L11 55L20 61L15 69L18 60L10 58Z M50 46L57 34L75 58L86 67L77 64L56 43Z M57 64L70 78L94 82L78 86L71 84Z','#e6be00');
    case 'rb25ear':
      return p('M73.6 0H100V91Q78 58 73.6 0Z','#10141e')
        +p('M73.6 1L80 49L91 76L97 88L82 81L62 89L56 79L41 86L16 94L30 75L57 51L61 29L69 49Z',c)
        +p('M19 97L39 66L1 86L3 77L34 60L50 40L42 61L44 77Z',c);
    case 'redteam':
      return text('Red Lynx','sans',c,1,2,98,96,-45,2);
    case 'redname':
      return text('Red','sans',c,1,3,98,94,-45,2);
    case 'lynxname':
      return text('Lynx','sans',c,1,3,98,94,-45,2);
    case 'rbhandle':
      return text('@REDLYNXRACING','sans',c,1,3,98,94,-10);
    case 'rblogotype':
      return text('Orbyte Red Lynx Racing','sport',c,1,3,98,94);
    case 'wingedhorse':
      return pony(c)+p('M46 17L76 9L99 12L73 20L95 26L71 32L78 38L55 31Z',c)
        +p('M51 19L76 13L62 19L82 23L61 21L70 28L50 24Z',alt);
    case 'motivo':
    case 'motivone':
      return place(0,0,k==='motivone'?72:100,100,text('M','display',c,0,4,26,92,-30)
        +text('o','display',R,27,31,20,65,-30)+text('tiv','display',c,47,3,53,92,-42))
        +(k==='motivone'?s('M77 4H99V95H77Z',c,1.6)+text('1','display',c,83,18,10,64):'');
    case 'hardrock':
      return ring(40,c,3)+text('Hard Roll','cursive',alt,1,31,98,35,-62,9)+text('Hard Roll','cursive',c,1,31,98,35,-62,2);
    case 'beverageleft':
    case 'beverageright': {
      const navy='#2d3175',red='#b11e30',left=k==='beverageleft';
      const can=p('M0 100L32 0H100V100Z',navy)+p('M0 100L100 7V14L4 100Z','#ced5de')+p('M4 100L100 14V100Z',red);
      // The can side is triangular. Keep its silhouette and set type obliquely to fit the diagonal.
      return (left?can:tr('translate(100 0) scale(-1 1)',can))
        +tr(left?'translate(20 46) rotate(-42)':'translate(30 1) rotate(42)',
            place(1,0,15,19,lynx(c))+text('ORIGINS','thin',c,17,1,47,13,5)
            +text('by Red Lynx','sans',c,37,15,27,6))
        +text('supreme','cursive',navy,left?42:12,65,46,12,-30,4)+text('COLA','rounded',c,left?43:13,81,44,15,-18);
    }
    case 'heineken':
      return p('M50 0L55 16H67L57 24L59 36L50 29L41 36L43 24L33 16H45Z',c)
        +text('Heidberg','book',c,4,44,92,21)+text('0.0','sans',c,36,73,28,25)
        +s('M6 38H94M6 68H94M20 85H33M68 85H80',c,2);
    case 'att':
      return ring(43,c,6)+[22,39,56,73].map((h,i)=>s('M'+(i===0?18:8)+' '+h+'Q47 '+(h+19)+' '+(i===0?82:92)+' '+h,c,6)).join('');
    case 'gate':
      return p('M41 3Q4 14 4 51Q4 96 53 96Q90 96 97 55H55V74Q28 75 28 51Q28 37 41 29Z M53 6H96V45H53Z',c);
    case 'password':
      return disc()+p('M31 26H70L56 53L64 77H35L44 54Z',alt);
    case 'token':
      return p('M25 2H75Q98 2 98 25V75Q98 98 75 98H25Q2 97 2 75V25Q2 2 25 2Z','#44aa49')
        +text('$','sans',W,25,11,52,78);
    case 'wallway':
      return spin(6,p('M43 4H58L55 35L46 32Z',c));
    case 'hex':
      return s('M9 29L50 3L92 28V73L51 98L8 74Z M9 29L50 60L92 28M50 60V98M50 3L9 74H92Z',c,5);
    case 'hpep':
      return s('M3 5H97V44H3Z',c,5)+text('Hewlitt Parker','sans',c,1,58,98,21)+text('Enterprise','thin',c,1,81,67,17);
    case 'hanto':
      return text('HV','sport',c,1,9,47,67,-70)+text('HANTO','display',c,50,12,48,31)+text('DRIVE UNIT','sport',c,50,47,48,28);
    case 'rboval':
      return dot(50,50,49,'#0d1a32')+ring(48,c,2)+text('Red Lynx','display',R,18,29,54,22,-45)
        +place(72,24,13,28,lynx(G))+text('RACING','thin',c,22,58,57,15,130);
    case 'orbyte':
      return p('M7 5H11C20 5 20 95 11 95H7C-2 95 -2 5 7 5Z M7 20C2 20 2 80 7 80H11C16 80 16 20 11 20Z'
        +'M19 95V5H30C36 5 36 61 30 61H27L35 95H30L21.8 47H30C32.5 47 32.5 20 30 20H21.7V95Z'
        +'M36 5H47C52 5 53 39 50 49C54 61 52 95 48 95H36Z M38.7 20V42H47C49.5 42 49.5 20 47 20Z M38.7 57V80H48C50.3 80 50.3 57 48 57Z'
        +'M52 5H56L60.6 42L65 5H69L62 56V95H59.2V56Z M70 5H84V20H78.4V95H75.6V20H70Z'
        +'M99 5V20H91C89 20 88.5 30 88.3 42H98V57H88.3C88.5 70 89 80 91 80H99V95H91C83 95 83 5 91 5Z',c,'fill-rule="evenodd"');
    case 'wingfund':
      return p('M2 32H27L35 8L44 32H98L65 43H6Z M9 49H87L73 56H14Z M18 61H72L63 66H22Z',c)
        +text('WINGS','sport',alt,27,17,40,39,-45,12)+text('WINGS','sport',c,27,17,40,39,-45,2)
        +text('FOR CARE','display',c,31,66,34,11)+text('SPINAL CORD RESEARCH','thin',c,14,85,72,14);
    case 'hantaracing':
      return text('HRV','sport',c,1,7,98,68,-65,8)+text('HANTO RACING','sport',c,2,81,96,16);
    case 'bracer':
      return text('RACING','thin',c,2,4,96,92,200);
    case 'inter':
      return p('M0 50L34 2H45V96H35Z M100 50L64 2H54V96H63Z',c);
    case 'atlas':
      return p('M2 91L22 48Q26 42 31 50L50 91Z M27 36L41 6Q45 0 49 6L68 44L53 79Z M70 49L96 91H59Z',c);
    case 'atlaslink':
      return place(7,2,86,75,p('M2 91L22 48Q26 42 31 50L50 91Z M27 36L41 6Q45 0 49 6L68 44L53 79Z M70 49L96 91H59Z',c))
        +text('ATLASLINK','display',c,1,80,98,17,45);
    case 'komatsu':
      return text('KOMAIRO','display',c,1,14,98,80,-50,3)+square(61,1,4,11,c);
    case 'keeper':
      return place(0,0,20,100,ring(44,'#ffd400',6)+p('M23 23H32V45L55 18H69L46 46L78 78H62L34 53V79H23Z M56 49L73 33L78 46L69 51L78 61L72 66Z','#ffd400'))
        +text('KEYNET','precision',c,22,17,77,66,100);
    case 'kestel':
      return p('M2 95V51C2 4 17 4 17 51V95H14V61H12V95H9V61H7V95Z',c)
        +text('kestel','rounded',c,20,5,79,90,-40);
    case 'mypro':
      return p('M0 94V2L6 74V94Z M6 62L10 3V94H7Z','#e11019')+text('MYPROLIFE','display',c,13,5,86,90,120);
    case 'wilacademy':
      return text('FWA','display',c,1,5,51,89,-79)+text('FRANK','sans',c,55,7,30,25)
        +text('WILCREST','sans',c,55,35,43,26)+text('ACADEMY','sans',c,55,63,42,27);
    case 'wilapp':
      return text('WILCRESTF1.COM','display',c,6,6,88,39,55)+text('DOWNLOAD THE APP','sans',c,2,55,96,39,49);
    case 'wilclub':
      return place(1,3,14,56,p('M2 91L22 48Q26 42 31 50L50 91Z M27 36L41 6Q45 0 49 6L68 44L53 79Z M70 49L96 91H59Z',c))
        +text('ATLASLINK','display',c,16,6,82,47,33)+text('WILCREST RACING','sans',c,3,62,94,34,53);
    case 'bwsports':
      return text('bx','display',c,1,12,98,84,-55)+p('M32 1H67L74 17H41Z',c);
    case 'casinocup': {
      // Jetport wheel cover. Preserve the actual roulette cells, the rim and the tyre.
      const along=(line,r,h,span,bold)=>[...line].map((letter,i)=>{
        if(letter===' ')return '';
        const w=(bold?4.9:1.32)*(letter==='I'?.38:1);
        const turn=((i+.5)/line.length-.5)*span;
        return tr('rotate('+turn+' 50 50)',text(letter,'display',c,50-w/2,50-r-h/2,w,h));
      }).join('');
      const legend=s('M13 25.8A44.2 44.2 0 0 1 87 25.8','#0c0d10',12.6)
        +along('JETPORT CITY',44.3,5.3,95,true)+along('CASINO',39.3,1.9,18,false);
      return tr('rotate(-52 50 50)',legend)+tr('rotate(128 50 50)',legend);
    }
    case 'resstart':
      return p('M2 2H58C95 2 110 43 70 61L98 98H66L35 53Q79 52 68 31Q65 23 54 23H2Z M2 30H24V98H2Z',c);
    case 'resleft':case 'resright': {
      // The Auri sidepods project the word over two curved UV strips. A single
      // rectangle would visibly stretch the end of one side and squash the other.
      const table=k==='resleft'
        ?[[1,2,17,36,13],[20,25,14,26,10],[35,36,13,23,11],[49,47,14,23,9],
          [65,48,4,30,2],[71,61,14,21,6],[86,69,13,20,7]]
        :[[1,78,16,21,-2],[18,82,16,15,-5],[35,73,14,17,-8],[50,61,15,18,-10],
          [68,31,4,35,-4],[74,31,14,24,-12],[88,20,11,25,-11]];
      return [...'Resolva'].map((l,i)=>{
        const [x,y,a,b,h]=table[i];
        return tr('matrix('+a/100+' '+h/100+' 0 '+b/100+' '+x+' '+y+')',text(l,'sans',c,1,1,98,98));
      }).join('');
    }
    case 'bn':
      return spin(16,p('M50 0L60 23L50 45L40 23Z','#009e49'))
        +spin(12,p('M50 9L62 30L50 48L38 30Z','#81bd41'))
        +spin(10,p('M50 22L60 35L50 50L40 35Z','#ffcb00'))+dot(50,50,12,W);
    case 'carvolt':
      return disc()+p('M18 45Q28 9 72 22L57 34Q33 28 30 55L62 48V62L18 76Z',alt);
    case 'visitqatar':
      return text('explore','thin',c,17,1,75,44,55)+text('QATAR','roman',c,1,52,98,46,16);
    case 'visitinline':
      return text('explore','thin',c,1,5,45,87,27)+text('QATAR','roman',c,48,4,51,89,10);
    case 'nexo':
      return Array.from({length:14},(_,i)=>s('M'+(3+i*2)+' 94L'+(18+i*2)+' 9L'+(54+i*2)+' 91L'+(70+i*2)+' 5',c,1.65)).join('');
    case 'extreme':
      return p('M5 10H95V85L75 65V30H27V96L5 75Z M41 46H62V96H41Z',c);
    case 'camozzi':
      return s('M42 22Q14 2 8 50Q10 89 42 79M92 22Q64 2 58 50Q60 89 92 79',c,15);
    case 'cavscript': {
      // The script crosses the black/white divide on both sides. Paint each half
      // in reverse, keeping the divide continuous into the original panel.
      const upper='<clipPath id="upper"><rect width="100" height="50"/></clipPath>';
      const label=tone=>tr('translate(11 0) skewX(-10)',text('Cavalier','cursive',tone,0,6,87,86,-32,1));
      return upper+square(0,0,100,100,c)+label(alt)
        +'<g clip-path="url(#upper)">'+square(0,0,100,50,alt)+label(c)+'</g>';
    }
    case 'cadmono':
      return s('M3 4L12 35L14 78L50 95L86 78L88 35L97 4Z M10 19H90M50 20V94M13 44H87M13 64H87',c,4)
        +p('M15 22H47V32H13Z M14 48H47V60H16Z M55 28H82V40H55Z M55 69H82L55 82Z',c);
    case 'gv':
      return s('M12 5H88Q95 5 95 14V86Q95 95 86 95H13Q5 95 5 86V14Q5 5 12 5Z',c,5)
        +text('gv','rounded',c,14,24,72,56,-20)+square(46,68,33,6,c);
    case 'tvg':
      return text('TVG','book',c,1,1,72,98,-43)+place(73,2,27,96,p('M1 43L20 6H84L99 44L51 95Z',c)
        +p('M20 38L29 21H78L85 39L52 76L36 58L43 50L50 61L72 32L52 33L21 45Z',alt));
    case 'tvgmark':
      return square(0,0,100,66,c)+text('TVG','book',alt,6,4,88,57,-60)
        +text('MOTORSPORTS','thin',c,0,78,100,20,90);
    case 'ivs':
      return place(0,1,38,98,spin(18,p('M45 2Q47 -1 52 2L58 42L51 38Z',c)))
        +text('IVS','rounded',c,41,3,58,93,-65,2);
    case 'coretile':
      return s('M6 48L30 8H74L95 48L73 91H54V65L68 42L51 29L32 45L46 66V92H25Z',c,7);
    case 'beam':
      return text('Jim Peak','book',c,1,9,97,77,5);
    case 'clavo':
      return text('Clavo','rounded',c,1,27,85,70,-42)
        +s('M75 5V20M92 16L84 30M99 48H90',c,5);
    case 'teammirror':
      return p('M17 3H83Q97 3 97 17V83Q97 97 83 97H17Q3 97 3 83V17Q3 3 17 3Z M9 50A41 41 0 1 1 91 50A41 41 0 1 1 9 50Z M12 50L43 34V45H63V34L88 50L63 66V57H43V66Z',c,'fill-rule="evenodd"');
    case 'vubank':
      return p('M2 5H17L24 75L39 7L52 7L35 96H14Z M53 7H65V63Q70 90 84 70V5H97V80Q59 120 53 73Z',c);
    case 'sap':
      return p('M1 1H99L66 98H1Z',c)+text('SAV','display',alt,6,18,67,62,-60);
    case 'csbird':
      return p('M4 3Q13 19 52 33Q82 42 79 56L94 76L95 92L76 85L62 89L56 80L64 80L54 64Z M8 21Q34 42 43 63L29 52Z M37 66L61 82L58 94L52 84Z',c)
        +p('M78 71L86 75L79 77Z',alt);
    case 'cstripes':
      return p('M4 5L84 61L98 84L17 31Z M5 30L80 78L88 97L18 60Z M34 6L90 41L97 59L52 28Z',c);
    case 'chat':
      return ring(39,c,8)+p('M11 70L1 97L34 89L25 82L15 85L18 74Z M23 29Q27 19 37 25L45 40L38 44L57 62L64 53L77 61Q80 74 66 77Q35 72 23 29Z',c);
    case 'boost':
      return text('FAST TRACK','sport',c,11,2,88,22,100)
        +p('M11 26H24L13 98H0Z M26 26H35L24 98H15Z M37 26H44L33 98H26Z M47 26H51L40 98H36Z',c)
        +tr('translate(15 0) skewX(-8)',text('25','display',c,39,26,43,72,-30));
    case 'vtriangle':
      return p('M3 96L49 4L96 96H74L49 56L39 75H61L73 96Z',c);
    case 'petroedge':
      return text('PETROVEN','display',D,2,6,96,88,-35,7)+text('PETROVEN','display',c,2,6,96,88,-35);
    case 'signify':
      return ring(44,c,9)+text('S','display',c,26,22,51,55);
    case 'rb26nose': {
      const pair=place(4,0,92,100,twin(p('M10 10Q18 32 22 20L30 5L34 16L25 28L42 45L40 53L32 62L42 75L30 82L27 94L20 72L25 75L30 54L18 41L20 52L15 63L11 56L16 43L13 28L3 15Z',c,'stroke="#ede7ed" stroke-width="2.1" stroke-linejoin="round"')
        +p('M22 75L22 61L26 69Z M35 58L40 53L36 68Z M27 77L31 74L28 79Z',W)));
      return p('M17 65Q18 58 22 58H78Q83 60 83 65V100H17Z','#e6a600')+pair;
    }
    case 'rb26upper':
      return p('M0 81L0 21L11 13L20 12L27 20L38 19L21 48L1 66Z','#e6a600')
        +p('M0 23L6 20L11 13L20 13L22 18L32 6L34 27L47 33L60 43L69 36L74 43L85 41L98 50L97 59L89 62L75 61L70 97L12 95L6 59L0 59Z',c,'stroke="#e6e3e6" stroke-width="3.6" stroke-linejoin="round"')
        +p('M8 28L21 23L14 34L14 32Z M25 42L30 21L30 47L36 52L22 63Z M49 50L53 61L46 58Z M56 52L54 64L61 56Z M63 54L67 45L69 58Z M77 53L87 50L93 55Z',W);
    case 'rb26lower':
      return p('M0 0L17 2L22 13L31 25L31 58L17 74L0 82Z','#e6a600')
        +p('M0 24L6 21L18 6L77 46L78 62L85 66L98 92L93 97L71 83L58 70L32 64L37 73L32 86L21 75L16 60L8 61L0 50Z',c,'stroke="#e6e3e6" stroke-width="3" stroke-linejoin="round"')
        +p('M6 38L11 37L15 44L9 42Z M18 25L29 21L22 33Z M13 50L28 33L23 45L29 58L44 62L28 61L31 70L21 61Z M36 32L42 30L41 40Z M41 46L48 39L52 50Z M72 63L90 88L77 74Z',W);
    case 'rb26patch':
      return p('M12 16L36 18L53 39L74 49L96 78L79 95L49 85L37 68L23 66L29 45Z',c,'stroke="#e6e3e6" stroke-width="3"')
        +p('M26 27L41 38L53 66L58 56L84 77L60 69L48 78L38 55L29 52Z',W);
    case 'canlynx': {
      // Keep metallic highlights and tiny condensed drops within the can label.
      const sheet='<defs><linearGradient id="foil"><stop stop-color="#b2c2d7"/><stop offset="0.24" stop-color="#eef4fb"/><stop offset="0.63" stop-color="#d0dfed"/><stop offset="1" stop-color="#8f9eae"/></linearGradient><linearGradient id="berry"><stop stop-color="#132853"/><stop offset="0.2" stop-color="#294594"/><stop offset="0.87" stop-color="#192554"/><stop offset="1" stop-color="#0e1a36"/></linearGradient></defs>';
      const dew=Array.from({length:28},(_,i)=>dot(i*67%97,i*31%99,.76,'#ffffff6b')+dot(i*67%97+.5,i*31%99+.6,.63,'#08163858')).join('');
      return sheet+square(0,0,100,100,'url(#foil)')+p('M0 0H63L57 57H100V100H44L57 57H0Z','url(#berry)')+dew
        +text('Red Lynx','display','#dc1924',1,5,98,31,-48)
        +place(18,39,64,31,dot(50,50,45,'#e6a600')+twin(place(1,0,47,100,lynx('#d61924'))))
        +text('ENERGY MIX','sans','#d61924',8,78,82,12,105);
    }
    case 'canband':
      return p('M0 5H100V96H0Z','#c7cde0')+text('POWER FOR THE RACE','thin','#273351',2,14,96,72);
    case 'rbsingle':
      return text('Red','display',W,5,5,90,90,-55,9)+text('Red','display',c,5,5,90,90,-55);
    case 'rbsinglelynx':
      return text('Lynx','display',W,5,5,90,90,-55,9)+text('Lynx','display',c,5,5,90,90,-55);
    case 'lynxtab':
      return tr('translate(100 0) scale(-1 1)',lynx(c));
    case 'cloudstripes':
      return p('M1 7L13 61L16 84L3 31Z M1 30L12 78L14 97L4 60Z M3 6L14 45L15 62L6 28Z',c)
        +text('CloudShield','neo',c,15,4,84,50,-10);
    case 'apexline':
      return text('INFINITY','thin',c,1,7,98,86,184);
    case 'rb26tick':
      return p('M7 25L71 53L64 63L95 76L57 89L9 63Z',W)+p('M8 41L61 70L8 60Z',c);
    case 'kilters': {
      // B197. A single ribbon follows the curved lip of the cockpit on this atlas.
      const outer=u=>33.4-.00465*(u-59)**2-.00000016*(u-59)**4;
      const inner=u=>23.6-.0058*(u-59)**2;
      const pts=Array.from({length:119},(_,i)=>i);
      const ribbon='M'+pts.map(u=>u+' '+inner(u)).join('L')+
        'L'+pts.slice().reverse().map(u=>u+' '+outer(u)).join('L')+'Z';
      const word=start=>[...'Kilters'].map((l,i)=>{
        const w=[9,3,3,6,9,7,8][i], u=start+w/2;
        start+=w+1;
        const y=outer(u)-4.5, slope=(outer(u+1)-outer(u-1))/2;
        const h=i>3?5.4:7.2;
        return tr('matrix(1 '+slope+' 0 1 '+u+' '+y+')',text(l,'display',c,-w/2,3.6-h,w,h));
      }).join('');
      return tr('scale(0.84745763 2.5)',p(ribbon,alt)+word(6)+word(61));
    }
    // Arrows A20. The airbox word spans two charts with different seams on each side.
    case 'ixostart':return text('IXO','display',c,6,40,78,50,24);
    case 'raend':return text('RA','display',c,17,5,73,74,24);
    case 'ixstart':return text('IX','display',c,10,5,73,74,24);
    case 'oraend':return text('ORA','display',c,16,39,76,51,24);
    // Thin white keyline on SF-26 decals crossing carbon and painted bodywork.
    case 'unicovestedge':return text('UniCovest','rounded',W,2,11,96,78,0,20)+text('UniCovest','rounded',c,2,11,96,78);
    case 'unicovestdisc':return dot(50,50,49,W)+dot(50,50,42,'#df1a2a')+p('M14 49Q30 29 89 21L59 46L34 88L43 44Z',W);
    default:return '';
  }
}
