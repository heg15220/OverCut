# Buckingham Fountain in Grant Park · Atlas 47

SRS §7.2 RF-3D-02/03/04 and RNF-02/03/05/07. The Chicago scene places the
monument east of Columbus Drive, opposite the timing straight. This is a
procedural reconstruction of a major water display. It uses no imported
sculpture, third-party mesh, map tile or photograph as artwork.

## Registration

Positions are metres east and south of (−87.62056°, 41.87583°). In the
[USGS Cook County point cloud](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/USGS_LPC_IL_4County_Cook_2017_LAS_2019/ept.json)
the low wall forms four circular lobes joined to four square returns. We fit
a symmetric plan to the 1 m raster of first returns derived from that survey.
Within 34–46 m of the site, 540 samples between 0.52 and 1.46 m above the
local ground include the rim, jets and fittings. A robust soft-L1 fit gives
a centre of (133.746, 3.458), rotation −0.0167 rad from east towards south,
extreme radius 42.22 m, lobe centre offset 14.47 m and corner offset 30.59 m.
The median absolute residual for these samples is 0.56 m. This is an
estimate at the resolution of the raster. The fit includes outliers.

The model uses centre (133.75, 3.46), the published pool diameter, lobe
centre offset 14.4 m and square half-width 30.48 m. The [USDA NAIP flight
on 3 August 2025](https://naipeuwest.blob.core.windows.net/naip/v002/il/2025/il_060cm_2025/41087/m_4108712_nw_16_060_20250803.tif)
confirms the arrangement of the four diagonal sculptures and four axial
groups. The source tiling in the project is il_m_4108712_nw_16_060_20250803.
USGS and USDA imagery and measurements are US government public-domain data.
The [3DEP collection](https://registry.opendata.aws/usgs-lidar/) identifies
the underlying point source. The date in the project name and the 2019
release date do not establish which lights or pumps ran during any race.

The [Chicago Park District inventory](https://www.chicagoparkdistrict.com/parks-facilities/clarence-f-buckingham-memorial-fountain)
gives the four diameters and the 25 ft rise. The intermediate levels use the
observed steps between the return plateaux. The lower surface lies about
0.14 m below the 183 m project datum. The module checks the underlying
triangle network to prevent terrain intrusions.

| Surface | Official diameter | Local return height above ground, approximate | Rise modelled above main pool |
| --- | ---: | ---: | ---: |
| Main pool | 85.344 m | 0.94 m | 0 m |
| First tier | 31.3944 m | 3.01 m | 2 m |
| Second tier | 18.288 m | 5.04 m | 4.07 m |
| Crown | 7.3152 m | 8.61 m | 7.62 m |

## Modelling decisions

The [municipal landmark record](https://webapps1.chicago.gov/landmarksweb/web/landmarkdetails.htm?lanId=1257),
[Choose Chicago](https://www.choosechicago.com/articles/parks-outdoors/buckingham-fountain-in-grant-park/)
and [CBS Chicago's view with the pumps stopped](https://www.cbsnews.com/chicago/news/buckingham-fountain-shut-down-maintenance/)
inform the granite courses, pink marble, small consoles, drum, bronze
patina and exposed rim. A deterministic 512-square grain field provides
crystals, veins and damp streaks. The four pairs of bronze hippocamps are
original interpretations of the surveyed groups. The curved tails, heads,
fins, reliefs, exact nozzle arrangements and colour variations are inferred.

The Park District's itemised inventory totals 133 outlets. Its capacity
paragraph also mentions 134. We use the itemisation. One central plume,
34 crown outlets, 34 console spouts, three rings of 12 arcs, eight mouths
and four clusters of five feed the pools. The strands and spill sheets
are not extra nozzles. The active display is a static snapshot at the
published 150 ft peak, 45.72 m above the main pool. The scan captured
returns up to about 33.5 m above local ground. Spray is intermittent and
neither this model nor the scan represents a timed pump sequence.

## Pipeline and checks

Use the local mask from venues.chicago.mask(site) when clipping the generic
pond footprints in Earthwork. Call venues.chicago.build(site, layer, stats)
after constructing the terrain and before the generic roadside pass. Only
the four enclosing retaining-wall proxies are removed from the in-memory
context. The service building, openings, paths and surveyed perimeter fence
remain. The measured distribution of 220 elevated samples within 2 m of
that fence has a median height of 0.86 m. A 0.93 m fence represents the
low rail where no tagged height is available. The [OpenStreetMap
contributors](https://www.openstreetmap.org/copyright) supply the original
plan footprints through OpenMapTiles under ODbL.

The change adds four batches named atlas-chicago-stone, atlas-chicago-bronze,
atlas-chicago-water and atlas-chicago-foam. Stone and bronze share one
tile. After compiling 47, run the decoded GLB regression test from the
repository root.

    node --test tools/assets/atlas/venues/chicago.integration.mjs

The checks cover the four water levels and diameters, upward normals,
terrain, duplicated ponds and walls, foliage, all four pairs of raised
heads, plume extent, material sharing, topology and the triangle budget.
