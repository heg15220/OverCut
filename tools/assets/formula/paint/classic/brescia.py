"""BMS Scuderia Italia. La producción de Dallara antes del T93/30."""
from paint.classic.craft import text, flag_name, killswitch, circle_e, hardware
from paint.classic.marks import Patch, IVORY, RED, BLUE, agip, red_peak, gy, number, box
from paint.classic.partners import pirelli, carta_si


def lusfina(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    q.type('Lusfina',.493,.541,.889,.686,'elegant',ink)
    q.path([(.071,.964),(.656,.919),(.86,.854),(.994,.711)],ink,.041)


def bms(b,x,y,w,h,ink=IVORY):
    q=Patch(b,x,y,w,h)
    q.type('BMS',.482,.303,.948,.602,'narrow',ink)
    q.type('SCUDERIA ITALIA',.493,.848,.989,.202,'bold',ink)


def dallara(b,p,d,c):
    early=d.year==1991
    red,white,yellow,black=d.art['colors']
    if p=='pod':
        b.clear(red)
        text(b,'Lucchini',.82 if early else .726,.424,.234 if early else .358,.393,white,'narrow')
        if early:
            agip(b,.431,.381,.064,.186)
            text(b,'Agip',.35,.4,.083,.141,white,'bold')
        else:
            text(b,'Agip',.411,.782,.069,.089,white)
            agip(b,.473,.777,.037,.113)
            text(b,'MEGA DRIVE',.602,.731,.164,.063,white,'fast')
            text(b,'SEGA',.61,.829,.1,.071,white)
            text(b,'OSAMA',.88,.741,.121,.055,white,'fast')
            text(b,'FINE INSTRUMENTS',.879,.822,.12,.038,white)
            for i,logo in enumerate(('brembo','BBS','MAGNETI','MARELLI')):
                text(b,logo,.318,.305+i*.094,.078,.057,white,'fast')
            gy(b,.318,.737,.093,.052,white)
        if early:
            bms(b,.875,.783,.147,.129)
            text(b,'MAGNETI MARELLI',.632,.786,.222,.079,white)
            text(b,'brembo',.45,.768,.109,.073,white)
            text(b,'SKF',.337,.766,.061,.071,white)
        b.rect(.067,.949,.996,1,black)
    elif p=='cover':
        b.clear(red)
        b.path([(.106,.701),(.291,.439),(.465,.341),(.721,.323),(.998,.31),
                (1,.706),(.479,.692)],white)
        red_peak(b,.409,.534,.099,.203,RED)
        text(b,'Marlboro',.642,.525,.31,.222,black,'serif')
        red_peak(b,.879,.526,.126,.226,RED)
        if early:
            carta_si(b,.759,.804,.168,.106)
            text(b,'JUDD',.541,.799,.148,.066,white)
        else:
            text(b,'Ferrari',.759,.789,.148,.094,white,'serif')
            killswitch(b,.855,.213,.042,.083)
    elif p=='cockpit':
        b.clear(red)
        if early:
            flag_name(b,'E. PIRRO',('#00853A',white,RED),.656,.39,.255,.063,white,True)
        else:
            flag_name(b,'JJ LEHTO',(white,'#1365B8',white),.678,.388,.253,.061,white)
        circle_e(b,.861,.532,.055,.092)
    elif p=='tub':
        b.clear(red)
        if early:
            bms(b,.146,.489,.171,.218)
        else:
            text(b,'SPAL',.131,.288,.193,.128,white,'black')
            text(b,'AUTOMOTIVE TECHNOLOGY',.131,.377,.202,.036,white)
            b.path([(.002,.471),(.121,.452),(.197,.569),(.224,.719),
                    (.171,.872),(.028,.782)],'#831E29')
            text(b,'GHIDINI',.065,.591,.128,.045,white,'bold',-48)
            text(b,'GHIAL',.094,.678,.116,.071,white,'bold',-48)
            text(b,'BBS',.144,.735,.077,.055,white,'black',-48)
            hardware(b,.254,.566,.017,.041)
    elif p=='nose':
        b.clear(red)
        agip(b,.501,.335,.418,.104)
        bms(b,.492,.477,.347,.053)
        if not early:
            box(b,'FIN-ECO',.498,.566,.968,.052,BLUE,white,'serif')
        number(b,d.number,.492,.706,.782,.163,white)
        text(b,'MAGNETI',.499,.826,.571,.029,white)
        text(b,'MARELLI',.499,.864,.58,.03,white)
        text(b,'BBS',.5,.926,.454,.037,white,'fast')
    elif p=='frontEnd':
        b.clear(red)
        b.path([(.041,.407),(.99,.382),(.907,.891),(.118,.94)],white)
        if early:
            text(b,'LUSFINA',.426,.676,.611,.211,'#471C21','serif')
        else:
            lusfina(b,.426,.678,.623,.234,'#6B2125')
    elif p in ('frontWing','frontFlap'):
        b.clear(black)
        if p=='frontWing':
            if early:
                pirelli(b,.489,.713,.618,.186)
            else:
                gy(b,.482,.724,.624,.154,white)
        elif early:
            b.rect(.086,.203,.879,.702,white)
        return True
    elif p=='rearEnd':
        b.clear(black)
        if early:
            box(b,'Agip',.673,.241,.494,.129,yellow,black)
            text(b,'CAMOZZI',.62,.414,.566,.071,white,'fast')
            number(b,d.number,.436,.58,.437,.223,white)
        else:
            b.path([(.081,.028),(.966,.039),(.94,.942),(.048,.945)],white)
            b.path([(.064,.103),(.141,.103),(.94,.823),(.956,.916)],red)
            box(b,'Agip',.642,.159,.525,.167,yellow,black)
            number(b,d.number,.734,.396,.346,.223,red,'bold')
            text(b,'CAMOZZI',.381,.517,.791,.099,black,'black',-46)
    elif p in ('flap','flapRear'):
        b.clear(white)
        text(b,'FIN-ECO',.501,.531,.889,.78,BLUE,'serif')
    elif p in ('rearWing','rearLogo'):
        b.clear(black)
