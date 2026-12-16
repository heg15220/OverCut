"""Small painted panels shared by the lower wing and upper wishbones."""
from .marks import letter, winfield, michelin, bridgestone, WHITE, BLACK


def lower_face(b,d,c):
    from rear98 import profile
    from links98 import settings
    sign=profile(d.id)['marks'][2]
    arm=settings(d.id).get('mark')
    if arm:
        if sign!='-':
            raise ValueError(f'{d.id}: conflicting wishbone and beam prints')
        b.aspect=15
        red='#D51E24'
        b.clear(red if d.year==1998 else BLACK)
        if arm=='fondmetal':
            letter(b,'FONDMETAL',.506,.5,.807,.6,'bold',WHITE if d.year==1998 else red)
        elif arm=='michelin':
            michelin(b,.5,.496,.736,.695)
        elif arm=='bridgestone':
            bridgestone(b,.5,.51,.792,.68,WHITE)
        else:
            raise ValueError(f'{d.id}: unknown wishbone print {arm}')
        return True
    # The halo panel remains free in the years before 2018. It avoids
    # stealing the number, turning-vane or sidepod-lip print from another
    # piece. Paint the entire span so either word may differ.
    if sign in ('-','bridgestone'):
        return False
    b.clear(BLACK)
    if sign=='sauber':
        b.clear(c['second'])
        if d.year==1998:
            letter(b,'SAUBER',.292,.486,.245,.542,'regular',WHITE)
            b.oval(.45,.505,.023,.274,WHITE)
            letter(b,'PETRONAS',.73,.486,.305,.542,'regular',WHITE)
        else:
            letter(b,'SAUBER',.278,.48,.296,.526,'bold',WHITE)
            letter(b,'PETRONAS',.744,.48,.326,.526,'bold',WHITE)
    elif sign=='yellow':
        b.clear(c['base'])
    elif sign in ('tyre','michelin','winfield'):
        for x in (.238,.762):
            if sign=='tyre':
                # Long, low side of the Bridgestone strip, white on black.
                b.aspect=15
                bridgestone(b,x,.519,.334,.55,WHITE)
            elif sign=='michelin':
                b.rect(x-.184,.156,x+.184,.842,WHITE)
                b.rect(x-.181,.192,x+.181,.808,BLACK)
                michelin(b,x,.502,.338,.619)
            else:
                winfield(b,x,.49,.332,.578)
    else:
        raise ValueError(f'{d.id}: unknown lower panel {sign}')
    return True
