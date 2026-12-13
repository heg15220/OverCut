"""Visual proportions and hard points; never feed dimensions back into the physics."""
import json
from forms import shape_of
from pathlib import Path
from statistics import median

HERE=Path(__file__).resolve().parent
CACHE=HERE.parent / '.cache/formula'
ASSETS=HERE.parents[2] / 'overcut/frontend/public/manager-assets'
DATA=HERE.parents[2] / 'overcut/frontend/src/modules/overcutManager/data'


def load(file):
    return json.loads(file.read_text('utf-8-sig'))


INDEX = {x['id']: x for x in load(HERE/'catalog.json')}
SECTIONS = load(HERE/'sections.json')
FIGURE = load(DATA / 'balance/driver-figure.json')['seat']


def group(year):
    return 'classic' if year<=1995 else 'v10' if year<=2009 else 'modern'


def research(row):
    file=HERE/'research'/group(row['year'])/(str(row['year'])+'.json')
    if file.exists():
        return load(file).get(row['id'])
    return None


def bounded(a, value, b):
    return median((a, value, b))


class Design:
    def __init__(self, row, artwork):
        self.row=row
        self.id=row['id']
        self.art=artwork
        self.paint_flap=False
        self.form=form=shape_of(self.id)
        self.year=y=row['year']
        self.team=row['teamRef']
        self.shape=shape=artwork.get('shape',{})
        self.special=set(artwork.get('special',[])).union(form.get('special',[])).difference(form.get('omit',[]))
        self.number=str(artwork.get('number') or (row['numbers']+[''])[0])
        self.tyre=(row['tyres']+['pirelli'])[0]
        self.halo=y>=2018
        self.venturi=y>=2022
        self.active=y==2026
        self.drs=y>=2011
        self.grooves=1998<=y<=2008
        self.large_rims=y>=2022
        self.covers=2022<=y<=2025
        self.old=y<=1995
        self.periscope=1998<=y<=2008
        self.fins=2003<=y<=2008
        self.nose=shape.get('nose') or ('low' if y<1993 else 'high' if y<=2013 else 'thumb' if y<2022 else 'short')
        self.pod=shape.get('pod') or ('square' if y<=1999 else 'rounded' if y<=2003 else 'ramp' if y>=2022 else 'undercut')
        self.fin=shape.get('fin') or ('full' if y==2017 else 'small' if y>2017 else 'none')
        self.intake=shape.get('intake') or ('triangle' if 1995<=y<=2013 else 'oval')
        self.exhaust=shape.get('exhaust') or ('low' if y<1998 else 'periscope' if y<2010 else 'blown' if y<=2011 else 'coanda' if y<=2013 else 'single')
        self.intake=form.get('intake',self.intake)
        self.open_hoop=self.intake=='none' or 'open-roll-hoop' in self.special
        self.nose=form.get('nose',self.nose)
        self.pod=form.get('pod',self.pod)
        self.fin=form.get('fin',self.fin)
        self.early_chassis=y<=1994 and self.nose not in ('high','raised','stepped')
        self.widebody=y<1993
        self.barge=form.get('barge',1994<=y<=2021 or 'bargeboards' in self.special)
        # Select the visible mechanism, respecting the change within a season.
        paddles=(self.team=='ferrari' and y>=1989 or self.team=='williams' and y>=1991 or
                 self.id=='1992-mclaren-mp4-7a' or
                 y>=1993 and self.id not in ('1993-footwork-fa13b','1993-tyrrell-020c','1993-march-cg911c',
                    '1993-minardi-m193','1994-pacific-pr01','1994-simtek-s941','1995-forti-fg01'))
        self.paddles=form.get('paddles',paddles)
        values=next(r for r in SECTIONS['rows'] if r[0]<=y<=r[1])
        self.era=dict(zip(SECTIONS['columns'],values))
        for key,value in self.era.items():
            setattr(self,key,value)
        # Keep a log of published measurements outside plausible limits instead of
        # distorting the model to fit a unit error or a quoted track width.
        self.excluded={}
        def dimension(key,low,default,high):
            v=shape.get(key,artwork.get(key))
            if v is None:
                return default
            if not isinstance(v,(int,float)) or not low<=v<=high:
                self.excluded[key]=v
                return default
            return v
        progenitor=shape.get('derivedFrom')
        estimate=dimension('wheelbaseEstimateM',self.wheelbase-.38,self.wheelbase,self.wheelbase+.38)
        self.wb=dimension('wheelbaseM',self.wheelbase-.38,estimate,self.wheelbase+.38)
        if 'wheelbaseOffsetM' in shape:
            if progenitor in INDEX:
                parent=research(INDEX[progenitor]) or {}
                data=parent.get('shape',{})
                pivot=data.get('wheelbaseM',parent.get('wheelbaseM',
                     data.get('wheelbaseEstimateM',parent.get('wheelbaseEstimateM'))))
                # The variant's estimate already includes the offset. Apply the
                # change to the original wheelbase exactly once (PS01 -> PS01B).
                if pivot is not None:
                    self.wb=pivot+dimension('wheelbaseOffsetM',-.25,0,.25)
        self.wb=form.get('wb',self.wb)
        self.width=dimension('widthM',self.width-.22,self.width,self.width+.09)
        over=self.front+self.rear
        length=dimension('lengthM',self.wb+over-.42,None,self.wb+over+.33)
        # With both catalogue length and axle spacing available, use the photograph
        # for the front/rear split only. Include the endplate shoe, protruding nose
        # and lamp in that measurement. No deformation of the rolling chassis.
        self.front=form.get('front',self.front-(.053 if y>=2022 else .0))
        self.rear=form.get('rear',self.rear)
        if length:
            ahead=.007 if y<=1994 else 0
            if self.feature('anhedral-wing','arched-front-wing'):
                ahead=-.012
            ahead=max(ahead,-form.get('tipSetback',1.))
            behind=.0405 if y>=2017 else .0235
            remaining=length-self.wb-ahead-behind
            share=self.front/(self.front+self.rear)
            self.front=remaining*share
            self.rear=remaining-self.front
        self.wingF=form.get('wingF',self.wingF)
        self.wingR=form.get('wingR',self.wingR)
        self.topR=form.get('topR',self.topR)
        self.backbone=form.get('hoop',self.backbone-(.06 if y>=2010 else .015 if y>=1998 else 0))
        self.coaming=form.get('coaming',self.coaming-(.085 if y>=2014 else .06 if y>1995 else .026))
        self.headHeight=form.get('headHeight',self.headHeight-(.065 if y>=2017 else .034 if y>=2009 else 0))
        self.noseY=self.wb+self.front
        self.tailY=-self.rear
        self.radF=self.diamF/2
        self.radR=self.diamR/2
        self.rim=.2286 if self.large_rims else .1651
        self.wheels={}
        for axle in ('f','r'):
            f=axle=='f'
            tw=self.tyreF if f else self.tyreR
            radius=self.radF if f else self.radR
            track=self.width-tw-(.005 if f else .025)
            for s in (-1,1):
                key='wheel_'+axle+('l' if s<0 else 'r')
                self.wheels[key]=((s*track/2,self.wb if f else 0,radius),tw,radius)
        # Station of the head. Front and rear bulkheads follow its position so that
        # the cockpit and hands stay aligned when the blueprint changes wheelbase.
        self.headY=form.get('headY',self.wb*(.567 if y<=1990 else .552 if self.old else .524 if y<2010 else .533))
        self.headZ=self.headHeight
        self.rimZ=self.headZ-next(e['m'] for e in FIGURE['headAboveRimM']['eras'] if e['from']<=y<=e['to'])
        self.steerY=self.headY+form.get('reach',.425 if y<=1991 else .451 if self.old else .486)
        self.steerZ=self.headZ-(.195 if y<=1991 else .178 if self.old else .159)
        self.backY=self.headY-.188
        self.dashY=self.steerY+.131
        self.podY=form.get('intakeY',self.headY+(.38 if self.old else .41 if y<2004 else .324 if y<2017 else .287 if y<2022 else .347))
        self.podHalf=form.get('podHalf',self.podWidth/2)
        self.floorZ=.046 if y>=1995 else .040
        self.podTop=form.get('shoulder',self.coaming-(.107 if self.old else .112 if y<2009 else .066 if y<2017 else .052))
        self.peakPosition=form.get('peakPosition',.245 if y>=2008 else .118 if not self.old else .095)
        self.guide={}
        self.mounts={}
        self.cockpit={'status':'measured','rimM':round(self.rimZ,5)}
        self.eyeBehind=self.steerY-self.headY+FIGURE['headFromEye'][0]
        self.engine=row['engines'][0] if row['engines'] else ''
        self.turbo='turbo' in self.engine.lower() or self.engine.endswith(' T') or y>=2014
        self.rake=.018 if 2009<=y<2022 else .006 if y>=1995 else .002

    def feature(self,*names):
        return bool(self.special.intersection(names))

    def level(self, full, medium, distant):
        return (full,medium,distant)[self.lod]

    def default_paint(self,key):
        return self.art.get('paint',{}).get(key,'base')
