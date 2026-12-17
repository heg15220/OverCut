"""1987: open roll bars, Camel Lotus and the multicolour B187."""
from paint.heritage.marks import panel, inscribe
from paint.heritage.y1986 import graphics as retained
from paint.classic.marks import number


def graphics(b,p,d,c,l):
    if d.team in ('arrows','brabham','ferrari','ligier','mclaren','minardi','osella','williams','zakspeed'):
        return retained(b,p,d,c,l)
    if d.team=='lotus' and p in ('pod','nose','flap','flapRear'):
        b.clear('#FEDA08')
        if p=='nose':
            inscribe(b,'CAMEL',.5,.36,.78,.079,'#172958')
            number(b,d.number,.50,.61,.48,.16,'#151C29','narrow')
            inscribe(b,'elf',.5,.818,.5,.041,'#16273E')
        else:
            inscribe(b,'CAMEL',.5,.48,.74,.46,'#132956')
            if p=='pod':
                inscribe(b,'HONDA',.68,.82,.26,.095,'#182232')
        return True
    if d.team=='benetton' and p in ('nose','tub','pod','cover','deck','frontWing','rearEnd','flap','flapRear'):
        palette=['#00A052','#FFD000','#EC3523','#1573C7']
        if p=='nose':
            b.clear(palette[1])
            for i,v in enumerate(palette[2:]):
                y=.74+.124*i
                b.path([(0,y),(.5,y+.046),(1,y),(1,1),(0,1)],v)
        elif p=='pod':
            b.clear(palette[0])
            for x,y,z in [(0,0,1),(1,1,2),(0,1,3)]:
                b.path([(x,y),(.18+.64*x,y),(x,.36+.28*y)],palette[z])
        elif p=='cover':
            b.clear(palette[2])
        else:
            for i,v in enumerate(palette):
                b.path([(i*.25-.16,0),(i*.25+.1,0),(i*.25+.4,1),(i*.25+.14,1)],v)
    if d.team=='tyrrell' and p in ('nose','pod','tub'):
        b.rect(0,.71,1,.81,c['second'])
        b.rect(0,.81,1,.84,c['accent'])
    if d.team=='ags' and p in ('nose','tub','pod'):
        b.rect(0,.76,1,.83,c['second'])
    return False


def draw(b,p,d,c,l,alternate):
    return panel(b,p,d,c,l,alternate,graphics)
