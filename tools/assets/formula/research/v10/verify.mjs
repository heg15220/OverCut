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
const frames = new Set()
const declared = { wheelbase: 0, length: 0, width: 0, height: 0 }

// RF-3D-01/02, RNF-03. Check the actual sections before Blender interpolates
// them. The 50 and 150 mm stations are modelling anchors for these seasons.
function geometry(id, year, f, evidence) {
  const { profile, sources } = evidence
  const { forebody, vertical } = profile
  function source(index) {
    assert.ok(Number.isInteger(index) && index >= 0 && index < sources.length, id + ' referencia')
    const url = new URL(sources[index])
    assert.ok(!url.username && !url.password && url.protocol === 'https:', id + ' enlace de referencia')
  }
  assert.ok(forebody.note.trim() && forebody.angles.length >= 3, id + ' contraste del perfil')
  const views = [profile, ...forebody.angles]
  assert.ok(distinct(views.map(v => v.photo)), id + ' fotos repetidas')
  for (const { src, photo } of views) {
    source(src)
    assert.match(photo, /^[0-9a-f]{20}$/, id + ' imagen de referencia')
    frames.add(photo)
  }
  const { lip, samples } = vertical.cowl
  assert.ok(lip.length === 2 && lip.every(Number.isFinite), id + ' boca de admisión')
  assert.ok(samples.length === 5 && samples.filter(Number.isFinite).length >= 3 &&
    samples.every(v => v === null || Number.isFinite(v)), id + ' muestras dorsales')
  for (const kind of ['spec', 'derived', 'photo', 'nominal']) {
    const estimated = kind === 'derived' || kind === 'photo'
    for (const [key, values] of Object.entries(evidence[kind] ?? {})) {
      assert.ok(values.length === (estimated ? 3 : 2) && values.every(Number.isFinite) &&
        values[0] > 0 && (!estimated || values[1] > 0), id + ' medida ' + kind + '.' + key)
      source(values.at(-1))
      if (kind === 'spec' && Object.hasOwn(declared, key)) declared[key]++
    }
  }

  function sections(name, columns, min, reverse = false) {
    const rows = f[name]
    assert.ok(rows?.length >= min, id + ' secciones de ' + name)
    for (const [i, row] of rows.entries()) {
      assert.ok(row.length === columns && row.every(Number.isFinite), id + ' valores de ' + name)
      if (i) {
        const step = row[0] - rows[i - 1][0]
        assert.ok(reverse ? step < 0 : step > 0, id + ' orden longitudinal de ' + name)
      }
    }
    return rows
  }
  const tub = sections('chassisLoft', 5, 6)
  const nose = sections('noseTrace', 5, 8, true)
  const axle = tub.at(-1)
  assert.ok(tub[0][0] > 0 && axle[0] === 1, id + ' cierre sobre el eje delantero')
  assert.ok(f.noseRoot.length === 4 && f.noseRoot.every(Number.isFinite), id + ' raíz del morro')
  assert.ok(nose.at(-1)[0] === 0 && [50, 150].every(d => nose.some(r => r[0] === d)), id + ' punta')
  for (const [, width, low, high, k] of [...tub, [0, ...f.noseRoot], ...nose]) {
    assert.ok(width > 0 && low >= 0 && high > low && k > 0 && k < 2, id + ' sección del morro')
  }
  // Up to 50 mm behind the cap, detect a fold or a near-vertical jump
  // between two control sections (not a limit from a sporting regulation).
  for (let i = 1; i < nose.length && nose[i][0] >= 50; i++) {
    const [y, , , z] = nose[i], [prevY, , , prevZ] = nose[i - 1]
    assert.ok(prevZ >= z && prevZ - z <= prevY - y, id + ' caída irregular a ' + y + ' mm')
  }
  const cover = sections('cowlTrace', 7, 10)
  assert.ok(cover[0][0] < 0 && cover.at(-1)[0] > 1, id + ' cierre de la tapa')
  for (const [, low, high, base, waist, neck, weight] of cover) {
    assert.ok(low > 0 && high > low && Math.min(base, waist, neck) > 0 &&
      weight >= 0 && weight <= 1, id + ' sección de la tapa')
  }
  if (year >= 2004) {
    assert.ok(f.finTrace?.length >= 3 && f.finTrace.every(r => r.length === 3 && r.every(Number.isFinite)),
      id + ' contorno de la aleta dorsal')
  }
  const wing = sections('frontStations', 3, 3)
  assert.ok(wing[0][0] === 0 && wing.at(-1)[0] === 1, id + ' semiala delantera')
}

function livery(entry, id) {
  assert.ok(patterns.includes(entry.pattern), id + ' patrón')
  assert.ok(entry.colors.length === 4 && entry.colors.every(x => color.test(x)), id + ' paleta')
  assert.deepEqual(Object.keys(entry.paint).filter(k => !['sill', 'pylon', 'spanFlaps'].includes(k)).sort(), [...paint].sort(), id + ' regiones')
  for (const [region, ink] of Object.entries(entry.paint)) {
    if (region === 'pylon' || region === 'spanFlaps') {
      assert.equal(ink, true, id + ' decoración de ' + region)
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
  const forms = await read('../../forms/' + year + '.json')
  const dimensions = await read('dimensions/' + year + '.json')
  const ids = catalog.filter(c => !c.existing && c.year === year).map(c => c.id)
  assert.deepEqual(Object.keys(table).sort(), ids.sort(), 'Catálogo de ' + year)
  for (const [id, rec] of Object.entries(table)) {
    inspect(id, rec)
    geometry(id, year, forms[id], dimensions[id])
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
console.log(frames.size, 'imágenes de contraste de las secciones, medidas en spec', declared)

// Las vistas complementarias no son entradas de Blender. Una foto adicional
// puede reforzar otra del mismo ángulo, pero el chasis cuenta una sola vez.
const extra = await read('extra-views.json')
assert.ok(extra && !Array.isArray(extra) && Object.keys(extra).length, 'Suplemento vacío')
const added = Object.fromEntries(angles.map(k => [k, 0]))
const combined = { ...counts }
const pending = {}
const samples = new Set([...checked.values()].flatMap(r => r.sources.flatMap(s =>
  (s.samples ?? []).map(p => p.id))))
const pictures = new Set()
const pages = new Set()
const extraUrls = new Set()
for (const [id, rows] of Object.entries(extra)) {
  const rec = checked.get(id)
  assert.ok(rec && Array.isArray(rows) && rows.length, id + ' suplemento')
  const prior = new Set(rec.sources.flatMap(s => s.views))
  const found = new Set()
  for (const row of rows) {
    const { view, photo } = row
    assert.ok(angles.includes(view) && !prior.has(view), id + ' vista adicional ' + view)
    assert.match(photo, /^[0-9a-f]{20}$/, id + ' clave de imagen adicional')
    assert.ok(!samples.has(photo) && !frames.has(photo) && !pictures.has(photo),
      id + ' imagen ya documentada')
    const url = new URL(row.url)
    assert.ok(url.protocol === 'https:' && !url.username && !url.password, id + ' enlace adicional')
    if (row.file === undefined) {
      assert.ok(!extraUrls.has(url.href) && !urls.has(url.href), id + ' imagen ya referenciada')
    }
    if (row.file !== undefined) assert.match(row.file, /^[^/\\?&#]+\.(?:jpg|jpeg|png|webp)$/i)
    const page = url.href + ' ' + (row.file ?? '')
    assert.ok(!pages.has(url.href + ' '), id + ' galería sin identificar la primera foto')
    assert.ok(!pages.has(page), id + ' página repetida sin identificar la foto')
    for (const field of ['source', 'context', 'description', 'limits']) {
      assert.ok(typeof row[field] === 'string' && row[field].trim(), id + ' suplemento ' + field)
    }
    pictures.add(photo)
    pages.add(page)
    extraUrls.add(url.href)
    found.add(view)
  }
  for (const view of found) {
    added[view]++
    combined[view]++
  }
}
for (const [id, rec] of checked) {
  const seen = new Set(rec.sources.flatMap(s => s.views))
  for (const row of extra[id] ?? []) seen.add(row.view)
  const missing = angles.filter(view => !seen.has(view))
  if (missing.length) pending[id] = missing
}
console.log(pictures.size, 'fotos adicionales en', extraUrls.size, 'enlaces para',
  Object.keys(extra).length, 'chasis', added)
console.log('Chasis con cada perspectiva tras incorporar las fotos adicionales', combined)
console.log('Vistas aún pendientes', pending)
