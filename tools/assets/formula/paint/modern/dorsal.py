"""One side elevation for the two UV charts of the engine cover and dorsal spine.

The fin starts further towards the tail than the cover chart and ends just
short of the intake. Transform the artwork, so an emblem crossing the seam
keeps its pitch, size and baseline on both surfaces. Coordinates follow
the side projection in shell.backbone.
"""


class Fin:
    def __init__(self, brush, d):
        x,peak=d.backY,d.backbone
        full=d.fin=='full'
        end=d.form.get('sailY',d.tailY+.272 if full and d.year in (2008,2009,2010,2017)
                       else .075 if full else x*.23)
        upper=d.form.get('sailZ',peak-.054 if full else peak-.126 if d.fin=='cut' else peak-.267)
        crown=max(upper+.019,peak)
        end=d.form.get('uvFinTail',end)
        length=x-.139-end
        height=crown-d.form.get('uvFinSill',upper-.341)
        sill=min(d.podTop-.031,peak-.162)
        self.brush=brush
        self.left=brush.left
        self.aspect=.875*x/(peak+.004-sill)
        self.dx=.875*x/length
        self.dy=(peak+.004-sill)/height
        self.x0=(x*.125-end)/length
        self.y0=(crown-peak-.004)/height

    def xf(self, u):
        return self.x0+self.dx*u

    def yf(self, v):
        return self.y0+self.dy*v

    def sample(self,x,y):
        return self.brush.sample(self.xf(x),self.yf(y))

    def clear(self,color):
        self.brush.clear(color)

    def path(self,pts,col,width=None):
        self.brush.path([(self.xf(x),self.yf(y)) for x,y in pts],col,width*self.dy if width else None)

    def oval(self,x,y,rx,ry,col):
        self.brush.oval(self.xf(x),self.yf(y),self.dx*rx,self.dy*ry,col)

    def rect(self,x0,y0,x1,y1,col):
        self.brush.rect(self.xf(x0),self.yf(y0),self.xf(x1),self.yf(y1),col)

    def word(self,label,x,y,w,h,*args,**kwargs):
        self.brush.word(label,self.xf(x),self.yf(y),w*self.dx,h*self.dy,*args,**kwargs)


class Cowl(Fin):
    """Continue below the shoulder into the skirt without stretching its last texel.

    The default coaming sits at y=1 for all designs. With an extended engine
    chart, y>1 reaches the formerly inaccessible portion of the lower panel.
    """
    def __init__(self, brush, d):
        super().__init__(brush,d)
        peak=d.backbone
        old=min(d.podTop-.031,peak-.162)
        new=d.art['paint']['uvCowlSill']
        self.x0=self.y0=0.
        self.dx=1.
        self.dy=(peak+.004-old)/(peak+.004-new)


def side_panel(brush, part, d):
    if part=='fin':
        return Fin(brush,d)
    if 'uvCowlSill' in d.art.get('paint',{}):
        return Cowl(brush,d)
    return brush


def body_field(brush, part, d, base):
    """Provide one coordinate space for gradients crossing the dorsal join."""
    from paint.modern.marks import Spray
    layer=Spray(brush,base)
    brush=side_panel(brush,part,d)
    if isinstance(brush,Fin):
        layer.x=(layer.x-brush.x0)/brush.dx
        layer.y=(layer.y-brush.y0)/brush.dy
    return brush,layer
