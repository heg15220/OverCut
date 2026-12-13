// Verifica el lote local sin acceso a la red ni a las fotos de trabajo.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))
const catalog = (await read('../../catalog.json')).filter(c => c.year >= 1996 && c.year <= 2009)
const tags = str => str.split(' ')
const color = /^#[0-9A-F]{6}$/
const palette = tags('base second accent dark white black silver gold carbon')
const patterns = tags('solid belt diagonal sweep spine stripes chevron wedge waves pinstripe blocks gradient')
const paint = tags('nose top tub pod cover fin frontWing rearWing frontEnd rearEnd mirror rim')
const shapes = {
  nose: tags('low high raised flat stepped finger twin short long thumb narrow wide'),
  intake: tags('oval triangle round square split none blade'),
  pod: tags('square rounded slim ramp undercut bathtub zero tall'),
  fin: tags('none small full cut'),
  exhaust: tags('low high periscope blown coanda single')
}
const main = tags('side front rear top front3q rear3q cockpit')
const angles = main.concat('detail')
const distinct = items => new Set(items).size === items.length
const checked = new Map()
const urls = new Set()
const counts = Object.fromEntries(angles.map(k => [k, 0]))
const extracted = x => x.wheelbaseM ?? x.wheelbaseEstimateM

function livery(entry, id) {
  assert.ok(patterns.includes(entry.pattern), id + ' patrón')
  assert.ok(entry.colors.length === 4 && entry.colors.every(x => color.test(x)), id + ' paleta')
  assert.deepEqual(Object.keys(entry.paint).filter(k => !['sill', 'pylon'].includes(k)).sort(), [...paint].sort(), id + ' regiones')
  for (const [region, ink] of Object.entries(entry.paint)) {
    if (region === 'pylon') {
      assert.equal(ink, true, id + ' decoración de pilón')
      continue
    }
    assert.ok(palette.includes(ink) || color.test(ink), id + ' color de ' + region)
  }
  for (const [name, text] of Object.entries(entry.labels)) {
    assert.ok(tags('side cover nose rear front endplate cockpit').includes(name), id + ' rótulo ' + name)
    assert.equal(typeof text, 'string', id + ' rótulo ' + name)
  }
}

function inspect(id, rec) {
  livery(rec, id)
  if (rec.right) livery(rec.right, id + ' derecha')
  for (const [field, values] of Object.entries(shapes)) {
    assert.ok(values.includes(rec.shape[field]), id + ' geometría ' + field)
  }
  assert.ok(distinct(rec.special) && rec.special.every(s => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)), id + ' rasgos')
  assert.ok(typeof rec.notes === 'string' && rec.notes.trim(), id + ' notas')
  assert.equal(Number('wheelbaseEstimateM' in rec) + Number('wheelbaseM' in rec), 1, id + ' batalla')
  assert.ok(Number.isFinite(extracted(rec)) && extracted(rec) >= 2.5 && extracted(rec) < 3.6, id + ' escala')
  if ('widthM' in rec) assert.ok(rec.widthM >= 1.7 && rec.widthM <= 2, id + ' anchura')
  if ('lengthM' in rec) assert.ok(rec.lengthM >= 3.9 && rec.lengthM < 5.3, id + ' longitud')
  const seen = new Set()
  assert.ok(distinct(rec.sources.map(s => s.url)), id + ' referencias duplicadas')
  for (const s of rec.sources) {
    const url = new URL(s.url)
    assert.equal(url.protocol, 'https:', id + ' enlace')
    assert.ok(!url.password && !url.username, id + ' enlace')
    assert.ok(Array.isArray(s.views) && distinct(s.views), id + ' perspectivas')
    if (s.samples) {
      for (const photo of s.samples) {
        assert.match(photo.id, /^[0-9a-f]{20}$/, id + ' clave de imagen')
        assert.ok(photo.views.length && distinct(photo.views), id + ' ángulos de imagen')
      }
      const shown = new Set(s.samples.flatMap(p => p.views))
      assert.deepEqual(shown, new Set(s.views), id + ' ángulos de galería')
    }
    for (const view of s.views) {
      assert.ok(angles.includes(view), id + ' perspectiva ' + view)
      seen.add(view)
    }
    urls.add(s.url)
  }
  for (const view of seen) counts[view]++
  assert.ok(seen.has('side') && seen.has('front') && seen.has('front3q') &&
    (seen.has('rear') || seen.has('rear3q')), id + ' referencia visual insuficiente')
  const absent = main.filter(view => !seen.has(view))
  assert.deepEqual([...(rec.missingViews || [])].sort(), absent.sort(), id + ' vistas sin documentar')
  if (absent.length) assert.ok(rec.search?.trim(), id + ' consulta para las vistas pendientes')
}

for (let year = 1996; year <= 2009; year++) {
  const table = await read(year + '.json')
  const ids = catalog.filter(c => !c.existing && c.year === year).map(c => c.id)
  assert.deepEqual(Object.keys(table).sort(), ids.sort(), 'Catálogo de ' + year)
  for (const [id, rec] of Object.entries(table)) {
    inspect(id, rec)
    checked.set(id, rec)
  }
}
for (const [id, rec] of checked) {
  const { derivedFrom, wheelbaseOffsetM } = rec.shape
  if (derivedFrom === undefined && wheelbaseOffsetM === undefined) continue
  const origin = checked.get(derivedFrom)
  assert.ok(origin && origin !== rec && Number.isFinite(wheelbaseOffsetM), id + ' chasis base')
  assert.ok(Math.abs(extracted(origin) + wheelbaseOffsetM - extracted(rec)) < 0.0005, id + ' variación de batalla')
}
const estimated = [...checked.values()].filter(r => 'wheelbaseEstimateM' in r).length
console.log(checked.size, 'chasis,', urls.size, 'enlaces,', estimated, 'batallas estimadas')
console.log('Chasis con cada perspectiva', counts)
