"""Panel-to-panel transfers measured in the body coordinate system.

The cowling and the narrow vertical sail use different UV windows. Render a
single original motif across both using a common side elevation. Clipping is
left to the individual atlas tile, never to a photograph or a screen-space
overlay. This also keeps right and left type upright through Brush.word.
"""

from livery import Brush


class Sail(Brush):
    """Express a fin brush in the UV coordinates of the engine cover."""
    def __init__(self, brush, d):
        super().__init__(brush.img, brush.left)
        half=d.backY
        crown=d.backbone
        bottom=d.form.get('uvCowlSill',min(d.podTop-.031,crown-.162))
        leading=half-.139
        trailing=d.form.get('uvFinTail',d.form['sailY'])
        high=max(crown,d.form['sailZ']+.019)
        low=d.form.get('uvFinSill',d.form['sailZ']-.341)
        self.x0=(half*.125-trailing)/(leading-trailing)
        self.y0=(high-crown-.004)/(high-low)
        self.src_w,self.src_h=brush.w,brush.h
        self.w=brush.w*half*.875/(leading-trailing)
        self.h=brush.h*(crown+.004-bottom)/(high-low)
        self.aspect=half*.875/(crown+.004-bottom)

    def pt(self,x,y):
        u=self.x0*self.src_w+x*self.w
        v=self.y0*self.src_h+y*self.h
        return round(self.src_w-u if self.left else u),round(v)

    def sample(self,x,y):
        # A projected logo may be centred just beyond the fin. Read the
        # nearest point in the actual tile, never in the virtual cowl.
        u,v=self.pt(x,y)
        return self.img.getpixel((min(self.src_w-1,max(0,u)),
                                  min(self.src_h-1,max(0,v))))
