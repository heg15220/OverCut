"""Hand-painted race-specific UV panels. A handler claims a panel by returning True."""
import importlib
from functools import lru_cache
from design import group

FIRST={'1988-ags-jh23','1996-benetton-b196','2011-virgin-mvr-02','2026-williams-fw48'}


@lru_cache(maxsize=42)
def studio(year):
    return optional(f'paint.{group(year)}.y{year}')


def optional(filename):
    try:
        return importlib.import_module(filename)
    except ModuleNotFoundError as ex:
        if filename!=ex.name and not filename.startswith(ex.name+'.'):
            raise


def bodywork(d):
    module=optional(f'paint.{group(d.year)}.bodywork')
    if module:
        module.build(d)


def draw(b,part,d,c,l,alternate):
    if d.id in ('2007-mclaren-mp4-22','2021-mercedes-f1-w12'):
        from showcase_pair import paint
        if paint(b,part,d,c,l,alternate):
            return True
    if 1998<=d.year<=2009 and part=='mirror':
        from mirrors98 import artwork
        return artwork(b,d,c)
    if 1998<=d.year<=2009 and part=='floor':
        from paint.v10.beam import lower_face
        if lower_face(b,d,c):
            return True
    if 2022<=d.year<=2026 and part in ('nose','tub'):
        from paint.modern.nose22 import draw as nose_paint
        if nose_paint(b,part,d,c,l,alternate):
            return True
    module=studio(d.year)
    if module and module.draw(b,part,d,c,l,alternate):
        return True
    if d.id in FIRST:
        from paint.reference import reference
        return reference(b,part,d,c,l,alternate)
    return False
