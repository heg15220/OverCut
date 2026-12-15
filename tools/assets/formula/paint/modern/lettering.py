"""Small painted signatures built out of pressure strokes, with no external fonts."""
from math import hypot
from paint.modern.marks import arc


class Nib:
    """A round nib of variable width. The coordinate system is 100 units high."""
    def __init__(self,b,x,y,w,h,length,ink,slope=0):
        self.b,self.ink=b,ink
        self.x=x-w*.5 if not b.left else x+w*.5
        self.y=y-h*.5
        self.w=(-1 if b.left else 1)*w/length
        self.h=h/100
        self.skew=(1 if b.left else -1)*slope*100/length
        self.mid=length*.5

    def point(self,x,y):
        return self.x+x*self.w,self.y+(y+self.skew*(x-self.mid))*self.h

    def dot(self,x,y,width):
        self.b.oval(*self.point(x,y),abs(self.w)*width*.5,self.h*width*.5,self.ink)

    def trace(self,start,*curves):
        """Start tuple (x,y,width), then cubic controls and terminal nib width."""
        x,y,r=start
        if r>2:
            self.dot(x,y,r)
        for ax,ay,bx,by,cx,cy,end in curves:
            pts=arc((x,y),(ax,ay),(bx,by),(cx,cy),16)
            outer,inner=[],[]
            for k,(u,v) in enumerate(pts):
                pa,pz=pts[max(0,k-1)],pts[min(len(pts)-1,k+1)]
                du,dv=pz[0]-pa[0],pz[1]-pa[1]
                weight=(r+(end-r)*k/(len(pts)-1))*.5/max(.001,hypot(du,dv))
                outer.append(self.point(u-weight*dv,v+weight*du))
                inner.append(self.point(u+weight*dv,v-weight*du))
            self.b.path(outer+inner[::-1],self.ink)
            x,y,r=cx,cy,end
            if r>2:
                self.dot(x,y,r)


def stake(b,x,y,w,h,ink,slope=0):
    """S descends beneath the connected baseline, with the final e ending in a sweep."""
    p=Nib(b,x,y,w,h,211,ink,slope)
    p.trace((49,24,10),(59,12,48,3,33,5,7),(13,8,2,24,12,37,13),
            (21,49,47,51,50,68,14),(53,83,36,95,21,94,7),
            (-1,93,4,70,17,66,10))
    p.trace((55,47,7),(66,41,79,40,90,35,6))
    p.trace((82,16,5),(79,26,65,56,65,69,11),(64,78,78,70,84,59,5))
    p.trace((112,47,7),(102,32,85,54,86,67,11),(87,81,102,72,111,52,5))
    p.trace((116,43,9),(111,57,102,81,117,73,11),(122,70,127,62,132,52,5))
    p.trace((143,17,7),(142,26,129,61,127,73,11))
    p.trace((160,37,10),(152,49,143,53,134,55,6),(144,65,151,82,163,87,11),
            (176,94,194,92,205,83,6))
    p.trace((172,62,7),(194,62,205,39,192,37,7),(176,34,158,56,170,70,11),
            (177,78,192,73,202,65,6))


def alfa(b,x,y,w,h,ink,stacked=False):
    """Fine, oblique script with a high crossbar, a looped descender and the terminal swash."""
    p=Nib(b,x,y,w,h,424,ink)
    if stacked:
        # C42. Short upward stroke above the raised capital R. The two
        # signature words share a nib but not the same baseline.
        p=Nib(b,x+(-1 if not b.left else 1)*.206*w,y-.177*h,w*.593,h*.562,172,ink,.316)
    a=p.trace
    a((58,45,4),(3,109,-10,52,43,17,13),(59,6,74,3,87,9,4),
      (97,15,85,24,80,23,3))
    a((96,5,11),(77,20,45,57,42,66,11),
      (38,81,55,78,67,63,3))
    a((20,65,3),(48,57,87,54,116,61,4))
    a((66,63,4),(97,41,126,2,109,8,4),(92,14,66,56,70,69,9),
      (74,81,89,67,100,57,3))
    a((100,54,3),(115,44,154,7,143,6,4),(129,4,105,46,99,66,9),
      (93,89,76,102,67,96,5),(65,88,83,77,112,65,3))
    a((94,46,4),(102,45,117,44,124,44,3))
    a((143,47,4),(130,36,106,65,116,72,9),(122,76,137,64,146,50,3))
    a((147,45,8),(138,59,128,79,146,71,7),(154,68,160,63,164,58,3))
    if stacked:
        p=Nib(b,x+(-1 if b.left else 1)*.071*w,y+.179*h,w*.861,h*.593,279,ink,.528)
        p.x-=145*p.w
        p.mid+=145
        a=p.trace
    a((183,36,4),(186,12,253,-7,261,17,7),(268,35,238,47,201,48,4))
    a((236,12,3),(216,23,196,64,176,69,11),(166,72,158,77,145,72,2))
    a((207,47,4),(248,38,215,73,237,74,9),(244,73,251,68,258,58,3))
    def o(k):
        a((k+25,43,3),(k+6,38,k-7,71,k+3,73,9),
          (k+19,76,k+37,40,k+25,43,4),(k+14,44,k+19,64,k+39,52,3))
    o(252)
    a((293,42,7),(285,55,279,65,275,72,8))
    a((283,62,3),(318,23,319,41,298,72,8))
    a((306,60,3),(327,34,351,32,330,58,8),(306,92,352,65,354,56,4))
    a((351,58,3),(371,56,382,43,374,41,4),(359,38,337,71,354,73,8),
      (363,76,376,67,386,56,3))
    o(381)
    a((418,53,3),(421,52,424,49,424,47,2))
