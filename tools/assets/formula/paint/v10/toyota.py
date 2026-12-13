"""Hand-painted elements of the red and white Toyota cars from Cologne.

The ragged borders use a dry brush with variable bristle length. The
seed belongs to a panel so left and right sides line up on the shared skin.
"""

from random import Random

from .marks import BLACK, RED, WHITE, container, letter, path, side


def bristles(b, a, z, stroke, color, spread=.011, seed=3, count=76):
    """Paint an irregular line of pointed strokes from the edge a-z in direction stroke."""
    rng=Random(seed)
    dx,dy=z[0]-a[0],z[1]-a[1]
    for j in range(count):
        u=(j+rng.random())/count
        x,y=a[0]+u*dx,a[1]+u*dy
        k=(.38+.53*rng.random()**2)*(.54+1.79*u*(1-u))
        w=spread*(.1+.92*rng.random()**3)
        v,w0=stroke[0]*k,stroke[1]*k
        b.path([(x-.14*v-w*dx,y-.14*w0-w*dy),
                (x+v,y+w0),(x-.14*v+w*dx,y-.14*w0+w*dy)],color)


def panasonic(b,x,y,w,h,ink='#144898'):
    letter(b,'Panasonic',x,y,w,h,'black',ink)


def esso(b,x,y,w,h):
    b.oval(x,y,w*.508,h*.508,'#163D82')
    b.oval(x,y,w*.467,h*.439,WHITE)
    letter(b,'Esso',x,y,w*.796,h*.537,'bold',RED)


def denso(b,x,y,w,h,ink=RED):
    letter(b,'DENSO',x,y,w,h,'fast',ink)


def karcher(b,x,y,w,h,ink=BLACK):
    letter(b,'KÄRCHER',x,y-h*.087,w,h*.754,'black',ink)
    container(b,x,y+h*.435,w,.093*h,ink)


def wella(b,x,y,w,h,ink=WHITE):
    """Three hair waves and the profile above the word."""
    def pt(i,j):
        return side(b,x,i*w),y+j*h
    for i in range(3):
        v=-.45+.127*i
        path(b,[pt(-.377,v),
                (pt(-.195,v-.19),pt(.084,v+.251),pt(.471,v-.009)),
                pt(.458,v+.087),
                (pt(.117,v+.344),pt(-.14,v-.053),pt(-.377,v+.074))],ink)
    path(b,[pt(-.376,-.448),pt(-.411,-.327),pt(-.496,-.211),
            pt(-.428,-.193),pt(-.389,-.075),pt(-.315,-.103),pt(-.224,-.032)],ink,.039*h)
    letter(b,'WELLA',x,y+h*.29,.964*w,.397*h,'fast',ink)


def avex(b,x,y,w,h):
    letter(b,'avex',side(b,x,-.201*w),y-.062*h,.561*w,.358*h,'bold',WHITE)
    letter(b,'group',side(b,x,-.184*w),y+.214*h,.388*w,.178*h,'regular',WHITE)
    u=side(b,x,.308*w)
    b.oval(u,y,.164*w,.463*h,WHITE)
    letter(b,'a',u,y,.261*w,.739*h,'black',RED)


def nose_mark(b,x,y,w,h,ink=RED):
    """Period Toyota Motorsport crescent."""
    b.oval(x,y,w*.47,h*.463,ink)
    b.oval(x,y+h*.025,w*.418,h*.374,WHITE)
    b.oval(x,y-.07*h,w*.121,h*.358,ink)
    b.oval(x,y-.066*h,w*.071,h*.294,WHITE)
    b.oval(x,y-.205*h,w*.355,h*.159,ink)
    b.oval(x,y-.24*h,w*.326,h*.117,WHITE)
