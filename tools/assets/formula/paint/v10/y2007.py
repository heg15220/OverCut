"""Original paint masks for the 2007 chassis without existing models."""

from livery import pin

from .marks import (
    BLACK, WHITE, bib, bridgestone, elf, letter, panel_text, path, paint, renault, side,
)
from .projection import Sail
from .y2003 import hanjin
from .cologne import toyota
from .milton import red_bull
from .faenza import toro_rosso
from .hinwil import bmw_sauber
from .leafield import sa07
from .brackley import honda
from .woking import mclaren
from .grove import williams
from .silverstone import spyker


def lion(b,x,y,w,h,coat):
    """The reclining lion on the white lozenge of the R27."""
    def at(a,z):
        return side(b,x,(a-.5)*w),y+(z-.5)*h
    silhouette=[(.021,.936),(.0,.843),(.043,.777),(.152,.752),(.227,.614),
                (.203,.542),(.179,.593),(.164,.486),(.129,.568),(.131,.405),
                (.016,.387),(.047,.239),(.111,.192),(.115,.126),(.181,.133),
                (.212,.067),(.316,.029),(.428,.084),(.457,.187),(.512,.266),
                (.578,.371),(.444,.406),(.526,.443),(.683,.467),(.809,.599),
                (.864,.764),(.897,.561),(.849,.382),(.801,.308),(.846,.196),
                (.914,.239),(.943,.349),(.97,.672),(.933,.853),(.887,.949),
                (.493,.947),(.474,.876),(.57,.799),(.618,.727),(.416,.759),
                (.32,.896),(.265,.908),(.222,.96)]
    b.path([at(*q) for q in silhouette],coat)
    for line in ([(.114,.206),(.189,.201),(.176,.259)],[(.111,.341),(.184,.373),(.213,.318)],
                 [(.239,.124),(.319,.194),(.305,.362),(.341,.47)],
                 [(.4,.163),(.381,.304),(.447,.359)],[(.361,.628),(.296,.825),(.249,.903)],
                 [(.698,.883),(.624,.793),(.662,.549),(.79,.667)],
                 [(.099,.763),(.186,.823),(.267,.693)],[(.467,.521),(.357,.62),(.531,.602)]):
        pin(b,[at(*q) for q in line],WHITE,.033*h)


def ing(b,x,y,w,h,ink='#172F55',orange='#F37C27'):
    letter(b,'ING',side(b,x,-.177*w),y+.066*h,.603*w,.781*h,'serif',ink)
    lion(b,side(b,x,.324*w),y,w*.321,h,orange)


def renault07(b,p,d,c,l,alt):
    white,yellow,orange,navy=c['base'],c['second'],c['accent'],c['dark']
    if p=='pod':
        b.clear(orange)
        line=[(.207,.0),((.184,.33),(.276,.716),(.458,.79)),(.92,.837),
              ((.977,.562),(.979,.294),(.963,.0))]
        path(b,line,white)
        path(b,[(.0,.38),(.229,.613),(.439,.808),(.661,.868),
                (.979,.777),(.993,1),(.0,1)],navy)
        ing(b,.664,.438,.461,.376,navy,orange)
        for text,u,ink in (('MUTUA',.503,white),('elf',.669,white),('RENAULT',.749,yellow)):
            letter(b,text,u,.908,.095,.049,'bold',ink)
    elif p=='deck':
        b.clear(orange)
        path(b,[(.276,.537),(.607,.16),(.987,.047),
                (.998,.951),(.831,.995),(.252,.961)],white)
        pin(b,[(.153,.079),(.625,.124),(.992,.007)],navy,.018)
        ing(b,.716,.602,.437,.242,navy,orange)
        letter(b,'RENAULT',.236,.238,.243,.097,'serif',navy)
    elif p in ('cover','fin'):
        b.clear(orange)
        if p=='fin':
            b=Sail(b,d)
        path(b,[(.0,.786),(.146,.463),(.463,.14),(.743,.092),
                ((.954,.277),(.978,.764),(.92,.789)),(.218,.899)],white)
        ing(b,.611,.451,.573,.352,navy,orange)
        path(b,[(-.07,.789),(.431,.759),(.948,.731),(1,.836),
                (.055,.972),(.008,.838)],navy)
        path(b,[(.013,.807),(.552,.788),(.99,.756),(.893,.911),(.088,.948)],yellow)
        letter(b,'RENAULT',.461,.852,.465,.092,'serif',navy)
    elif p=='coverTop':
        b.clear(white)
        ing(b,.536,.29,.803,.29,navy,orange)
    elif p=='cockpit':
        b.clear(white)
        pin(b,[(.0,.927),(.336,.671),(.661,.394),(.952,.234)],navy,.028)
        path(b,[(.221,.912),(.497,.49),(.981,.208),(1,.441),(.486,.751)],orange)
        letter(b,'ING',.462,.617,.171,.112,'serif',navy)
    elif p=='tub':
        b.clear(yellow)
        path(b,[(.0,.021),(.581,.037),(.977,.084),(.989,.271),
                (.66,.153),(.286,.123),(.0,.08)],navy)
        hanjin(b,.251,.397,.148,.176)
        elf(b,.092,.331,.143,.177,navy)
        path(b,[(.0,.0),(.049,.23),(.054,.474),(.017,.84),(.0,.864)],orange)
        letter(b,'RENAULT',.791,.428,.14,.065,'serif',navy)
        path(b,[(.919,.0),(1,.0),(1,.947),(.903,.717)],navy)
    elif p=='sill':
        b.clear(navy)
        letter(b,'RENAULT',.412,.486,.507,.249,'serif',white)
    elif p=='nose':
        b.clear(yellow)
        for ink,t in ((navy,.036),(orange,.023),(white,.0)):
            path(b,[(.087-t,.0),(.874+t,.0),(.836+t,.223),
                    ((.762+t,.501+t),(.232-t,.491+t),(.176-t,.228))],ink)
        letter(b,'ING',.506,.167,1.016,.107,'serif',navy,angle=-90)
        lion(b,.49,.332,.426,.074,orange)
        bib(b,d,.507,.521,.38,.058,'regular',navy)
        letter(b,'RENAULT',.498,.593,.503,.023,'serif',navy)
        renault(b,.499,.705,.284,.063,WHITE,navy)
        letter(b,'B',.503,.789,.241,.045,'fast',BLACK)
        b.rect(.037,.832,.963,1,navy)
    elif p=='frontWing':
        b.clear(navy)
        path(b,[(.0,.561),(.402,.36),(.856,.581),(1,.851),(1,.0),(.0,.0)],white)
    elif p=='frontFlap':
        b.clear(white)
        ing(b,.417,.542,.722,.53,navy,orange)
        pin(b,[(.0,.021),(.741,.031),(.935,.191)],orange,.039)
        return True
    elif p=='frontEnd':
        b.clear(navy)
        path(b,[(.0,.0),(.791,.0),(.221,.229)],white)
    elif p=='rearEnd':
        b.clear(navy)
        bridgestone(b,.426,.321,.717,.065,white)
        pin(b,[(.0,.68),(.379,.729),(.743,.718)],'#475977',.009)
    elif p in ('flap','flapRear'):
        panel_text(b,'RENAULT',navy,white,'serif',.887,.569)

ARTISTS = {
    '2007-spyker-f8-vii': spyker,
    '2007-spyker-f8-viib': spyker,
    '2007-renault-r27': renault07,
    '2007-williams-fw29': williams,
    '2007-mclaren-mp4-22': mclaren,
    '2007-honda-ra107': honda,
    '2007-super-aguri-sa07': sa07,
    '2007-bmw-sauber-f1-07': bmw_sauber,
    '2007-toro-rosso-str2': toro_rosso,
    '2007-red-bull-rb3': red_bull,
    '2007-toyota-tf107': toyota,
}


def draw(b, part, d, c, l, alternate):
    return paint(ARTISTS, b, part, d, c, l, alternate)
