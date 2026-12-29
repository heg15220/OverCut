"""Isolate the Studio radio/driver data from the signwriter's layer.

Keep the old names up to the point of typesetting so branch selection (colour,
stripe position, tracking, outlines, panel mirroring) remains identical.
"""
from collections import Counter
from contextlib import contextmanager
from functools import lru_cache
from unittest.mock import patch

import custom
from brands import alias
from studio_inventory import livery, candidate, source_context


# These signs were set one glyph at a time, or in separate coloured runs.
# Select by *painter*, never by a global replacement on a short string.
GLYPHS = {
    'heritage/marks:inscribe': 'JPS',
    'classic/marks:fiat': 'FIAT',
    'classic/marks:digital': 'digital',
    'classic/marks:loto': 'LOTO',
    'classic/independents:ursus': 'URSUS',
    'classic/perugia:andrea': 'MODA',
    'classic/y1988:rhen': 'rhen',
    'classic/y1988:rosa': 'ROSA',
    'classic/y1990:ags90': 'LAPIDUS',
    'classic/y1990:osella90': 'OSELLA',
    'v10/marks:fiat': 'FIAT',
    'v10/y1996:forti': 'TAT',
    'v10/y1997:jordan': 'EXCALIBUR',
    'v10/y2003:jordan': 'CCTV',
    'v10/y2003:sauber': 'MTC',
    'instruments98:bmw': 'BMW',
    'v10/leafield:united': 'SSUNITEDGROUPOILGASCOLTD',
    'v10/silverstone:mackay': 'WHYTEMACKAY',
    'v10/y2004:eros': 'EROS',
    'modern/hinwil:serpent': 'ALFAROMEO',
    'modern/charging:mobil': 'Mobil',
    'modern/enstone_22:plug': 'plug',
}
LINKS = {
    'MODA': ('ANDREA MODA', slice(7,None)),
    'ALFAROMEO': ('ALFA ROMEO', slice(None)),
    'WHYTEMACKAY': ('WHYTE MACKAY', slice(None)),
    'SSUNITEDGROUPOILGASCOLTD': ('SS UNITED GROUP OIL GAS CO LTD', slice(None)),
}


@lru_cache(maxsize=256)
def letters(sequence):
    key, portion = LINKS.get(sequence,(sequence, slice(None)))
    result = alias(key)[portion].replace(' ','')
    if len(result) != len(sequence):
        raise ValueError(f"{sequence}: need {len(sequence)} glyphs for {result!r}")
    return result


@lru_cache(maxsize=1)
def fragments():
    # A few letters are drawn as circles, vertical strokes, etc. in the art.
    # Leave those paths alone and compose the remaining type from the alias.
    output = {}
    def split(functions, word, *runs):
        target = alias(word)
        for key in functions.split():
            for source, start, stop in runs:
                item = target[start:stop]
                if ' ' in source and ' ' not in item:
                    item = ' '.join(item)
                output[key,source] = item
    split('classic/huntingdon:chesterfield','Chesterfield',('hesterfield',1,None))
    split('classic/ockham:braun','BRAUN',('UN',3,None))
    split('classic/partners:faure','FAURE',('AURE',1,None))
    split('classic/perugia:andrea','ANDREA',('REA',3,None))
    split('classic/partners:burago','burago',('urago',1,None))
    split('classic/independents:korean_air','KOREAN AIR',('AN',4,6))
    split('classic/ockham:korean_pod v10/marks:korean','KOREAN AIR',('REAN',2,6))
    split('v10/y1999:mclaren v10/y2000:mclaren','COMPUTER ASSOCIATES',('ASSOCIATES',9,None))
    split('v10/y2000:yahoo','YAHOO',('OO',3,None))
    split('v10/y2004:imode','MODE',('M O D E',0,None))
    split('v10/hinwil:dell modern/nosemarks22:dell','DELL',('LL',2,None))
    split('modern/arrow_19:ineos','INEOS',('IN',0,2))
    split('modern/charging:bybit','BYBIT',('B Y B',0,3))
    split('modern/grove_19:rokit','ROKiT',('KiT',2,None))
    split('modern/enstone_22:electric','ALPINE',('L P I N E',1,None))
    # Moser's initial and surname would otherwise be protected like driver
    # signatures. Only the watchmaker's cockpit plaque gets this exception.
    output['modern/enstone_22:electric','H. Moser & Cie.'] = 'H. ' + alias('Moser Watch').split()[0] + ' & Cie.'
    split('modern/hinwil:banco','BANCO DO BRASIL',('BRASIL',9,None))
    split('modern/haas_19:ionos modern/nosepaint22:vf22','1&1 IONOS',('1&1',0,3))
    split('modern/haas_23:gazoo','GR TOYOTA GAZOO RACING',('GR',0,2))
    split('modern/nosemarks22:gazoo modern/y2026:gr','GR TOYOTA GAZOO RACING',('R',1,2))
    split('modern/haas_23:gazoo modern/nosemarks22:gazoo modern/y2026:gr','GAZOO',('AZOO',1,None))
    split('modern/silverstone:kingfisher','KINGFISHER',('INGFISHE',1,-1))
    return output


class Signwriter:
    def __init__(self, d, report):
        self.region = ''
        self.d = d
        self.report = report
        self.calls = report.setdefault('wordmarks',[])
        self.badges = report.setdefault('badges',[])
        self.count = Counter()

    def change(self, text, context):
        if self.region.rstrip('+') in ('dash','tyre'):
            return text
        if self.region.rstrip('+') == 'headrest' and text in ('FITTIPALDI','MODENA'):
            return alias(text+' TEAM').removesuffix(' TEAM')
        if (text == 'Fittipaldi' and self.region.rstrip('+') in ('tub','tubL')
                and 'heritage/marks:inscribe' in context):
            # The tub carries the constructor. The driver name at the cockpit
            # uses flag_name instead and must stay untouched.
            return alias('FITTIPALDI TEAM').split()[0].title()
        if text == 'T' and 'heritage/marks:inscribe' in context:
            return alias('LOTO')[2]
        if text == '555' and self.d.team=='bar' and 'v10/y' in context:
            return '558'
        if text == 'BR' and self.d.team == 'williams':
            # The Petrobras monogram. Keep the two-tone BR + UN on the 020.
            return 'PV'
        if text == 'Z' and 'v10/y1997:jordan' in context:
            return alias('ceZ')[-1]
        if text == 'Suisse' and 'modern/hinwil:alpine_panel' in context:
            # The Swiss flag flanked by three translations of the country.
            return text
        if text in ('COLA','ORGANICS') and context.startswith('paint/modern/faenza:cola_plate '):
            return alias('COLA ORGANICS').split()[int(text=='ORGANICS')]
        for trace in context.split():
            painter = trace.removeprefix('paint/')
            fragment = fragments().get((painter,text))
            if fragment:
                return fragment
            if len(text) == 1 and (sequence := GLYPHS.get(painter)) and text in sequence:
                positions = [i for i,c in enumerate(sequence) if c == text]
                key = (self.region, painter, text)
                index = positions[self.count[key] % len(positions)]
                self.count[key] += 1
                return letters(sequence)[index]
        if candidate(text,self.region,context):
            return alias(text)
        return text

    def typeset(self, text, context):
        if not isinstance(text,str) or not text:
            return text
        result = self.change(text, context)
        if result != text:
            self.calls.append([self.region,text,result])
        return result

    def badge(self, id):
        self.badges.append([self.region,id])


@contextmanager
def repaint(d, report):
    from studio_badges import badges, team_tab
    state = Signwriter(d,report)
    original, arc, paint = livery.Brush.word, livery.Brush.arc_letters, custom.draw

    def region(b,part,d,c,l,alternate):
        state.region = part + ('L' if b.left else '') + ('+' if alternate else '')
        return paint(b,part,d,c,l,alternate)

    def word(b,label,*args,**kw):
        text = state.typeset(label,source_context())
        if state.region.rstrip('+') == 'headrest' and label == d.row['team'].upper():
            state.badge('headrest')
            return team_tab(original,b,d,text,*args,**kw)
        if 1976 <= d.year <= 1990:
            from studio_heritage import print_classic
            return print_classic(original,b,state,label,text,*args,**kw)
        return original(b,text,*args,**kw)

    def curved(b,label,*args,**kw):
        return arc(b,state.typeset(label,source_context()),*args,**kw)

    with (patch.object(custom,'draw',region), patch.object(livery.Brush,'word',word),
          patch.object(livery.Brush,'arc_letters',curved), badges(state)):
        yield state
