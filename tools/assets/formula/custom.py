"""Hand-painted race-specific UV panels. A handler claims a panel by returning True."""
import importlib
from functools import lru_cache
from design import group

FIRST={'1988-ags-jh23','1996-benetton-b196','2011-virgin-mvr-02','2026-williams-fw48'}


@lru_cache(maxsize=42)
def studio(year):
    filename=f'paint.{group(year)}.y{year}'
    try:
        return importlib.import_module(filename)
    except ModuleNotFoundError as ex:
        if not filename.startswith(ex.name):
            raise


def draw(b,part,d,c,l,alternate):
    from paint.reference import reference
    if d.id in FIRST:
        return reference(b,part,d,c,l,alternate)
    module=studio(d.year)
    if module:
        return module.draw(b,part,d,c,l,alternate)
    return False
