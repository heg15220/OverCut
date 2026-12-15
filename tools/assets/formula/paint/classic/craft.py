"""Formas y rótulos propios para los paneles de 1991 a 1995.

Las coordenadas se expresan en las UV del panel. Una figura de varias partes
se dibuja en Patch para conservar la lectura en la cara opuesta.
"""
from math import cos, sin, tau

from livery import pin
from paint.classic.marks import Patch, IVORY, INK, RED, BLUE, box


def text(b,label,x,y,w,h,ink=IVORY,face='bold',angle=0,edge=None,line=3):
    b.word(label,x,y,w,h,face,ink,edge,angle,line,stretch=True)


def flag_name(b,driver,flag,x=.31,y=.255,w=.235,h=.068,ink=IVORY,vertical=False):
    """Nombre de piloto. Usar sólo en una decoración de dorsal identificado."""
    patch=Patch(b,x,y,w,h)
    if flag:
        for i,col in enumerate(flag):
            a,c=i/len(flag),(i+1)/len(flag)
            if vertical:
                patch.rect(.143*a,0,.143*c,1.,col)
            else:
                patch.rect(0,a,.143,c,col)
    patch.type(driver,.589 if flag else .5,.535,.819 if flag else 1,.858,'italic',ink)


def stripe(b,points,width,color,offset=0):
    """Banda de anchura vertical constante sobre una línea poligonal."""
    line=[(u,v+offset) for u,v in points]
    b.path(line+[(u,v+width) for u,v in line[::-1]],color)


def field(b,points,color,above=False):
    """Extender una línea desde x=0 a x=1 hasta el borde superior o inferior."""
    y=0 if above else 1
    b.path([(points[0][0],y),*points,(points[-1][0],y)],color)


def ovalbox(b,x,y,w,h,bg,rad=.08):
    r=min(.5,h*rad/(w*b.aspect))
    b.rect(x-w*.5+r*w,y-h*.5,x+w*.5-r*w,y+h*.5,bg)
    b.rect(x-w*.5,y-h*(.5-rad),x+w*.5,y+h*(.5-rad),bg)
    for a in (-1,1):
        for c in (-1,1):
            b.oval(x+w*a*(.5-r),y+h*c*(.5-rad),w*r,h*rad,bg)


def hardware(b,x,y,w,h,light='#CED1D6',shade='#363840'):
    b.oval(x,y,w/2,h/2,shade)
    b.oval(x,y,w*.409,h*.409,light)
    b.path([(x-.251*w,y+.195*h),(x+.251*w,y-.195*h)],shade,.122*h)


def killswitch(b,x,y,w,h):
    q=Patch(b,x,y,w,h)
    q.path([(.05,.94),(.489,.052),(.97,.939)],IVORY)
    q.path([(.132,.904),(.489,.178),(.89,.904)],'#19498C')
    q.path([(.729,.044),(.471,.348),(.593,.384),(.247,.752),(.406,.489),(.288,.466)],RED)


def circle_e(b,x,y,w,h):
    b.oval(x,y,w*.5,h*.5,RED)
    b.oval(x,y,w*.424,h*.426,IVORY)
    text(b,'E',x,y,w*.465,h*.619,RED)


def lockup(b,fn,x,y,w,h,angle,*args,**kwargs):
    """Estampar un conjunto de símbolos con un giro común.

    Se pinta fuera del atlas, en su orientación normal, para poder girar
    también las siluetas y las iniciales en color.
    """
    from PIL import Image, ImageDraw
    from livery import Brush
    a=max(1,round(w*b.aspect*b.h))
    c=max(1,round(h*b.h))
    plate=Image.new('RGBA',(a,c))
    zone=Brush(plate)
    fn(zone,.5,.5,.984,.973,*args,**kwargs)
    if angle:
        plate=plate.rotate(-angle if b.left else angle,Image.Resampling.BICUBIC,expand=True)
    pixels=max(1,round(plate.width*b.w/(b.aspect*b.h)))
    plate=plate.resize((pixels,plate.height),Image.Resampling.LANCZOS)
    px,py=b.pt(x,y)
    b.img.paste(plate,(round(px-pixels/2),round(py-plate.height/2)),plate)


def diamond(b,x,y,w,h,color,clear=False):
    q=Patch(b,x,y,w,h)
    q.path([(.5,0),(.971,.451),(.592,.902),(.463,.893),(.811,.473),(.445,.121)],color)
    q.path([(.49,.136),(.159,.512),(.535,.869),(.487,.999),(.011,.553),(.414,.079)],color)


def icicle(b,x,y,w,h,ink):
    q=Patch(b,x,y,w,h)
    for i in range(5):
        a=.15*i
        q.path([(a,.964),(a+.07,.963),(a+.379,.027),(a+.305,.028)],ink)
