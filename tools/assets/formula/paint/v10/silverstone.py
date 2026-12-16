"""F8-VII, revised F8-VIIB and the green-plate Force India VJM02."""

from math import cos, radians, sin

from livery import pin

from .marks import (
    BLACK, RED, WHITE, bib, bridgestone, container, gradient, letter, panel_text,
    path, side,
)
from .projection import Sail


def medion(b,x,y,w,h,ink,mobile=False):
    if mobile:
        letter(b,'MEDION',side(b,x,-.171*w),y,.643*w,h,'black',ink)
        letter(b,'mobile',side(b,x,.335*w),y,.319*w,.981*h,'thin',ink)
    else:
        letter(b,'MEDION',x,y,w,h,'black',ink)


def exact(b,x,y,w,h):
    letter(b,'Exact',x,y-.146*h,w,.608*h,'bold',WHITE)
    letter(b,'software',side(b,x,.078*w),y+.311*h,w*.761,.256*h,'bold',WHITE)
    pin(b,[(side(b,x,-.38*w),y+.44*h),(side(b,x,-.073*w),y-.436*h)],WHITE,.045*h)


def aldar(b,x,y,w,h):
    letter(b,'ALDAR',x,y-h*.132,w,.572*h,'regular',WHITE)
    letter(b,'A B U   D H A B I',x,y+h*.367,w*.777,.181*h,'regular',WHITE)


def etihad(b,x,y,w,h,ink=WHITE):
    letter(b,'ETIHAD',x,y-.126*h,w,.776*h,'thin',ink)
    letter(b,'A I R W A Y S',x,y+.408*h,w*.593,.171*h,'regular',ink)
    path(b,[(side(b,x,.072*w),y+.061*h),(side(b,x,.202*w),y-.279*h),
            (side(b,x,.369*w),y-.471*h)],ink)


def spyker(b,p,d,c,l,alt):
    orange,grey,green,ink=c['base'],c['second'],c['accent'],c['dark']
    late=d.id.endswith('viib')
    if p=='pod':
        b.clear(grey)
        edge=.909 if late else .969
        y=.426 if late else .407
        path(b,[(.003,.015),(.57,.011),(.837,.109),
                ((edge+.061,.166),(edge+.094,.772),(.737,.806)),
                (.445,.849),(.229,.741),(.302,.482)],orange)
        pin(b,[(.06,.109),(.34,.24),(.475,.142)],'#FCA34A',.016)
        if late:
            path(b,[(.0,.084),(.302,.122),(.44,.319),(.509,.696),(.266,.675)],grey)
            path(b,[(.003,.689),(.236,.431),(.471,.696),(.55,.849),(.0,.921)],ink)
            aldar(b,.693,y,.334,.487)
            medion(b,.942,.73,.079,.043,WHITE)
        else:
            aldar(b,.651,y,.359,.488)
        path(b,[(.0,.674),(.305,.818),(.669,.856),(.991,.822),(1,1),(0,1)],ink)
        letter(b,'WEIGL',.807,.892,.088,.062,'bold',WHITE)
        letter(b,'AVIS',.571,.898,.062,.047,'bold',WHITE)
    elif p=='deck':
        b.clear(orange)
        path(b,[(.0,.04),(.539,.387),((.799,.536),(.807,.252),(.945,.0)),
                (1,.0),(1,.937),(.888,.799),(.698,.683),(.424,.647)],grey)
        pin(b,[(.04,.008),(.388,.496),(.804,.658)],'#FB9B53',.021)
        if late:
            path(b,[(.269,.761),(.567,.977),(.643,.711),(.846,.584)],orange)
            letter(b,'OIKOS',.814,.262,.144,.059,'bold',WHITE)
        else:
            aldar(b,.568,.517,.203,.185)
    elif p in ('cover','fin'):
        b.clear(orange)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(-.037,.39),(.543,.061),(.662,.076),(.322,.247),
                ((.182,.427),(.046,.852),(.0,.974))],grey)
        path(b,[(.067,.33),(.617,-.041),(1.173,.0),(1.14,.36),(.816,.228),
                ((.577,.257),(.305,.397),(.067,.33))],grey)
        path(b,[(.366,.249),(.694,.126),(.867,.212),(.457,.321)],'#818385')
        medion(b,.568,.528 if late else .516,.544,.132,WHITE,True)
        if late:
            medion(b,.864,.432,.124,.049,WHITE)
            b.oval(.835,.181,.076,.113,WHITE)
            b.oval(.835,.181,.073,.105,grey)
            letter(b,'LeasePlan',.831,.183,.194,.054,'italic',WHITE)
        else:
            letter(b,'rhino’s',.815,.177,.169,.069,'bold',WHITE)
        path(b,[(.043,.845),(.374,.744),(.777,.821),(.259,.921)],grey)
        b.oval(.873,.763,.026,.057,WHITE)
        letter(b,'E',.873,.761,.033,.068,'bold',RED)
    elif p=='cockpit':
        b.clear(orange)
        path(b,[(.0,.788),(.331,.797),(.779,.711),(1,.55),(1,1),(0,1)],grey)
        letter(b,'ORANGE',.276,.543,.164,.063,'bold',WHITE)
        container(b,.271,.544,.181,.091,orange,WHITE,.009)
        letter(b,'ORANGE',.271,.543,.151,.052,'bold',WHITE)
    elif p=='tub':
        b.clear(grey)
        path(b,[(.0,.0),(1,.0),(1,1),(.504,1),(.347,.219),(.0,.0)],orange)
        path(b,[(.0,.069),(.345,.172),(.47,.959),(.33,.31),(.153,.207)],'#676B70')
        path(b,[(.072,.043),(.32,.058),(.333,.194),(.217,.238),(.124,.178)],green)
        letter(b,'SUPERFUND',.217,.137,.185,.092,'fast',WHITE)
        medion(b,.09,.414,.166,.127,WHITE)
        # Both race specifications have the small white over black
        # Navteq panel in front of the side camera.
        u=.781 if late else .775
        container(b,u,.444,.087,.434,ink)
        container(b,u,.363,.081,.198,WHITE)
        letter(b,'NAVTEQ',u,.363,.075,.131,'regular',ink)
        letter(b,'ON BOARD',u,.555,.077,.102,'bold',WHITE)
        letter(b,'rhino’s',.662,.214,.071,.089,'bold',WHITE,ink)
    elif p=='sill':
        b.clear(ink)
        if late:
            container(b,.517,.47,.47,.362,WHITE)
            letter(b,'OIKOS',.504,.44,.394,.174,'bold',ink)
            letter(b,'oikos-paint.com',.503,.591,.351,.059,'regular',ink)
        else:
            pin(b,[(.076,.204),(.364,.317),(.733,.057)],'#555859',.046)
    elif p=='nose':
        b.clear(orange)
        from .marks import marelli
        letter(b,'SPYKER',.496,.131,.592,.039,'regular',WHITE)
        etihad(b,.5,.302,.659,.055)
        letter(b,'rhino’s',.496,.405,.48,.042,'bold',WHITE)
        b.oval(.5,.492,.354,.047,WHITE)
        bib(b,d,.504,.493,.418,.051,'black',ink)
        aldar(b,.5,.599,.725,.052)
        medion(b,.5,.677,.751,.027,WHITE,late)
        marelli(b,.499,.738,.641,.045,WHITE)
        bridgestone(b,.5,.827,.512,.073,BLACK,WHITE)
        # Winged wheel. Unlike the airing slots on the later Force
        # India, this grey ellipse belongs to the constructor badge.
        b.oval(.5,.924,.299,.0045,grey)
        b.oval(.5,.924,.159,.017,grey)
        b.oval(.5,.924,.129,.014,'#AFB2B4')
        b.oval(.5,.924,.094,.011,'#687384')
        pin(b,[(.373,.93),(.641,.919)],WHITE,.0017)
    elif p=='frontEnd':
        b.clear(grey)
        exact(b,.387,.614,.561,.435)
        if late:
            path(b,[(.0,.039),(.769,.037),(.561,.09),(.062,.134)],orange)
    elif p=='frontWing':
        b.clear(orange)
        b.rect(.001,.836,1,1,ink)
        path(b,[(.0,.009),(.419,.039),(.142,.158),(.0,.727)],grey)
    elif p=='frontFlap':
        b.clear(orange)
        if late:
            # Spa. The secondary white lettering at the leading edge is
            # distinct but too soft in the source to read with confidence.
            for i in range(41):
                u=.091+.0188*i
                if i not in (7,14,24,34):
                    b.rect(u,.814,u+.014,.859+.005*(i%4),WHITE)
            for delta in (-.033,.033):
                x=.469+delta
                b.oval(x,.387,.049,.156,WHITE)
                b.oval(x,.387,.031,.127,grey)
            pin(b,[(.432,.263),(.514,.576)],WHITE,.023)
        else:
            b.rect(0,.0,.188,.522,grey)
        return True
    elif p=='rearEnd':
        b.clear(orange)
        path(b,[(0,.0),(.966,.0),(.99,.157),(.374,.083),(.021,.139)],grey)
        bridgestone(b,.424,.061,.589,.053,WHITE)
        letter(b,'M',side(b,.476,-.344),.217,.135,.111,'serif',WHITE,grey,outline=2)
        letter(b,'C',side(b,.476,-.25),.184,.053,.054,'serif',WHITE,grey,outline=2)
        letter(b,'GREGOR',side(b,.476,.094),.217,.628,.111,'serif',WHITE,grey,outline=2)
        medion(b,.463,.371,.801,.096,WHITE)
        letter(b,'medion.com',.441,.507,.768,.079,'regular',WHITE)
        if late:
            path(b,[(.073,.623),(.18,.623),(.18,.711),(.113,.743),(.073,.709)],WHITE)
            letter(b,'Trust',.394,.675,.369,.084,'bold',WHITE)
    elif p in ('flap','flapRear'):
        b.clear(ink if p=='flapRear' else orange)
        etihad(b,.497,.496,.895,.807)
        pin(b,[(.04,.097),(.969,.097)],'#D9B171',.015)


def kingfisher(b,x,y,w,h,col=RED):
    for k,color in enumerate((col,WHITE,'#236599')):
        x0=side(b,x,(-.491+k*.027)*w)
        path(b,[(x0,y-h*.312),(side(b,x,-.26*w),y-h*(.883-.19*k)),
                (side(b,x,-.27*w),y-h*(.629-.174*k))],color)
    letter(b,'KINGFISHER',x,y+.083*h,w*.969,.836*h,'serif',col)
    path(b,[(side(b,x,.41*w),y+.131*h),(side(b,x,.526*w),y+.667*h),
            (side(b,x,.467*w),y+.06*h)],col)


def mackay(b,x,y,w,h):
    """Arched Scotch lettering and two outward-facing rampant lions."""
    text='WHYTE & MACKAY'
    for k,ch in enumerate(text):
        if ch==' ':
            continue
        t=k/(len(text)-1)-.5
        a=radians(t*62)
        u=side(b,x,.925*w*t)
        v=y+h*(-.357+.218*(1-cos(a))/.143)
        letter(b,ch,u,v,.061*w,.202*h,'serif',BLACK,angle=62*t if b.left else -62*t)
    letter(b,'GLASGOW',x,y-h*.093,w*.419,.078*h,'bold',BLACK)
    for k in (-1,1):
        def at(a,z):
            return x+k*a*w,y+z*h
        b.path([at(.037,.206),at(.118,.151),at(.099,.109),at(.133,.067),at(.223,.062),
                at(.229,.105),at(.263,.108),at(.247,.178),at(.187,.182),
                at(.218,.264),at(.259,.24),at(.288,.144),at(.312,.163),
                at(.282,.285),at(.228,.317),at(.267,.365),at(.312,.404),
                at(.311,.439),at(.239,.436),at(.163,.34),at(.139,.359),
                at(.17,.446),at(.086,.451),at(.064,.375),at(.085,.297)],RED)
        pin(b,[at(.072,.253),at(.024,.174),at(.067,.075),at(.03,.033)],RED,.034*h)
        pin(b,[at(.038,.471),at(.354,.47)],RED,.026*h)


def force_india(b,p,d,c,l,alt):
    white,green,orange,ink=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(white)
        # The orange stripe rolls over the shoulder and widens to carry
        # Gitanjali. Its aft point meets the outer strip of the deck.
        path(b,[(.091,.623),((.36,.525),(.477,.278),(.689,.298)),
                ((.846,.291),(.953,.451),(1,.459)),(1,0),(.091,0)],orange)
        letter(b,'G I T A N J A L I',.836,.159,.229,.099,'serif',ink)
        letter(b,'L I F E S T Y L E',side(b,.836,-.059),.237,.109,.032,'serif',ink)
        mackay(b,.697,.589,.394,.477)
        bridgestone(b,.269,.672,.094,.069,ink)
        letter(b,'zapak.com',.389,.676,.105,.061,'bold',ink)
        b.oval(.478,.676,.014,.053,'#F5BB28')
        letter(b,'AIRBUS    EADS',.335,.787,.184,.059,'bold',ink)
        pin(b,[(.011,.888),(.756,.913),(.99,.901)],orange,.014)
    elif p=='deck':
        b.clear(white)
        path(b,[(.061,.265),((.344,.759),(.697,.181),(.997,.31)),
                (1,.477),((.636,.258),(.297,.891),(.061,.265))],green)
        path(b,[(.151,.786),((.481,.696),(.689,.372),(1,.555)),
                (1,1),(.151,1)],orange)
        # A separate strip of this chart turns over the leading edge.
        container(b,.789,.904,.238,.148,'#2A1D29','#AE8C63',.006)
        letter(b,'ROYAL',.789,.868,.149,.054,'serif',WHITE)
        letter(b,'CHALLENGE',.789,.933,.219,.056,'serif',WHITE)
    elif p in ('cover','fin'):
        b.clear(white)
        if p=='fin':
            b=Sail(b,d)
        kingfisher(b,.752,.201,.357,.134)
        letter(b,'PREMIUM',.74,.317,.153,.042,'serif',RED)
        container(b,.253,.309,.252,.173,'#2A1D29','#AE8C63',.012)
        b.oval(.253,.228,.029,.053,'#AD7C43')
        for k,label in enumerate(('ROYAL','CHALLENGE')):
            letter(b,label,.25,.278+.077*k,.156 if not k else .229,.061,'serif',WHITE)
        medion(b,.322,.498,.504,.101,ink,True)
        b.oval(.504,.721,.114,.135,'#155449')
        b.oval(.501,.714,.102,.107,'#245D4E')
        letter(b,'Signature',.499,.735,.185,.075,'elegant','#EBD09B')
        b.oval(.87,.524,.029,.063,RED)
        b.oval(.87,.524,.026,.057,white)
        letter(b,'E',.87,.526,.03,.067,'bold',RED)
    elif p=='cockpit':
        b.clear(white)
        path(b,[(-.055,.775),(.593,.741),(.989,.326),(1,1),(0,1)],orange)
        medion(b,.357,.414,.271,.111,ink)
        pin(b,[(.0,.787),(.614,.756),(.998,.844)],green,.066)
    elif p=='tub':
        b.clear(orange)
        path(b,[(0,0),(1,0),(1,1),(.71,1),
                ((.494,.178),(.296,.128),(0,.184))],green)
        path(b,[(0,.108),((.29,.047),(.573,.278),(.71,1)),(.683,1),
                ((.533,.412),(.326,.211),(0,.18))],white)
        path(b,[(.652,0),(1,0),(1,1),(.851,1),
                ((.825,.568),(.777,.184),(.652,0))],white)
        medion(b,.163,.427,.214,.144,WHITE)
    elif p=='sill':
        b.clear(ink)
        path(b,[(.0,.0),(.735,.0),(.0,.406)],orange)
    elif p=='nose':
        b.clear(green)
        path(b,[(0,.652),((.23,.483),(.77,.483),(1,.652)),(1,1),(0,1)],white)
        letter(b,'KINGFISHER',.498,.259,1.836,.081,'serif',white,angle=-90)
        bib(b,d,.5,.624,.431,.071,'bold',RED)
        medion(b,.5,.733,.483,.036,ink)
        letter(b,'B',.498,.818,.251,.051,'fast',ink)
        path(b,[(.379,.801),(.504,.802),(.343,.843)],RED)
        path(b,[(.357,.906),(.646,.876),(.524,.929),(.427,.947)],orange)
        path(b,[(.393,.922),(.571,.928),(.436,.967)],green)
    elif p=='frontEnd':
        b.clear(white)
        kingfisher(b,.423,.577,.717,.298)
    elif p=='rearLogo':
        # Small tricolour on each white upright. The round fasteners
        # sit at the foot of the removable nose and wing assembly.
        b.clear(white)
        path(b,[(.366,.402),((.457,.373),(.635,.384),(.671,.414)),
                (.532,.441),(.411,.423)],orange)
        path(b,[(.322,.513),(.389,.437),(.595,.465),(.435,.479)],green)
        pin(b,[(0,.873),(1,.873)],'#BA9F9C',.007)
        for x in (.141,.852):
            b.oval(x,.819,.029,.019,'#77808A')
            b.oval(x,.819,.017,.011,ink)
    elif p=='frontFlap':
        b.clear(white)
        kingfisher(b,.583,.483,.701,.492)
        return True
    elif p=='frontWing':
        b.clear(white)
        # The campaign's late Jerez specification has a plain white lip.
        pin(b,[(.015,.973),(.897,.969)],'#575F64',.023)
    elif p=='rearEnd':
        b.clear(green)
        path(b,[(.0,.507),(.32,.611),(.795,.522),(1,.478),(1,1),(0,1)],white)
        path(b,[(.0,.646),(.62,.605),(.877,.556),(.426,.637),(.123,.686)],orange)
        bridgestone(b,.47,.077,.739,.064,ink,white)
        medion(b,.467,.213,.793,.121,white)
        letter(b,'Reliance',.493,.342,.679,.097,'regular',ink)
        letter(b,'Reebok',.453,.469,.558,.073,'bold',white)
        letter(b,'DOUBLEMINT',.417,.714,.546,.057,'black','#27412C')
    elif p in ('flap','flapRear'):
        b.clear(ink if p=='flapRear' else white)
        kingfisher(b,.481,.473,.852,.688,white if p=='flapRear' else RED)
