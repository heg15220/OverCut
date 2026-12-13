// Regenera las consultas por chasis y los índices de fotos para inspección manual.
// Solo lee metadatos de páginas públicas. No distribuye ni incorpora las fotos.
import fs from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const args = process.argv.slice(2)
const refresh = args.includes('--fetch')
const selector = args.find(arg => !arg.startsWith('-')) || 'all'
const read = async url => JSON.parse(await fs.readFile(url, 'utf8'))
const catalog = await read(new URL('../../catalog.json', import.meta.url))
const output = new URL('../../../.cache/formula/references/v10/review/', import.meta.url)
const cars = catalog.filter(c => !c.existing && c.year >= 1996 && c.year <= 2009 &&
  (selector === 'all' || selector === String(c.year) || selector === c.id))
if (!cars.length) throw Error('Se necesita un año o un identificador de chasis pendiente de 1996 a 2009.')
await fs.mkdir(output, { recursive: true })

// Primer piloto utilizado para desambiguar las imágenes en las búsquedas.
const drivers = {
  "benetton-b196": "gerhard berger",
  "ferrari-f310": "eddie irvine",
  "footwork-fa17": "ricardo rosset",
  "forti-fg01b": "luca badoer",
  "forti-fg03": "luca badoer",
  "jordan-196": "rubens barrichello",
  "ligier-js43": "olivier panis",
  "mclaren-mp4-11": "mika hakkinen",
  "mclaren-mp4-11b": "mika hakkinen",
  "minardi-m195b": "pedro lamy",
  "sauber-c15": "heinz harald frentzen",
  "tyrrell-024": "mika salo",
  "williams-fw18": "damon hill",
  "arrows-a18": "pedro diniz",
  "jordan-197": "giancarlo fisichella",
  "lola-t97-30": "vincenzo sospiri",
  "minardi-m197": "jarno trulli",
  "prost-js45": "olivier panis",
  "sauber-c16": "nicola larini",
  "stewart-sf01": "rubens barrichello",
  "tyrrell-025": "mika salo",
  "arrows-a19": "mika salo",
  "benetton-b198": "alexander wurz",
  "ferrari-f300": "eddie irvine",
  "jordan-198": "damon hill",
  "minardi-m198": "esteban tuero",
  "prost-ap01": "olivier panis",
  "sauber-c17": "johnny herbert",
  "stewart-sf02": "jan magnussen",
  "tyrrell-026": "ricardo rosset",
  "williams-fw20": "heinz harald frentzen",
  "bar-01": "ricardo zonta",
  "benetton-b199": "giancarlo fisichella",
  "ferrari-f399": "eddie irvine",
  "jordan-199": "heinz harald frentzen",
  "mclaren-mp4-14": "mika hakkinen",
  "minardi-m01": "luca badoer",
  "prost-ap02": "jarno trulli",
  "sauber-c18": "pedro diniz",
  "stewart-sf3": "rubens barrichello",
  "williams-fw21": "ralf schumacher",
  "arrows-a21": "jos verstappen",
  "bar-002": "jacques villeneuve",
  "benetton-b200": "giancarlo fisichella",
  "jaguar-r1": "eddie irvine",
  "jordan-ej10": "heinz harald frentzen",
  "jordan-ej10b": "heinz harald frentzen",
  "mclaren-mp4-15": "mika hakkinen",
  "minardi-m02": "marc gene",
  "prost-ap03": "nick heidfeld",
  "sauber-c19": "pedro diniz",
  "williams-fw22": "ralf schumacher",
  "arrows-a22": "jos verstappen",
  "bar-003": "olivier panis",
  "benetton-b201": "giancarlo fisichella",
  "jaguar-r2": "luciano burti",
  "jordan-ej11": "heinz harald frentzen",
  "mclaren-mp4-16": "david coulthard",
  "minardi-ps01": "fernando alonso",
  "minardi-ps01b": "fernando alonso",
  "prost-ap04": "jean alesi",
  "sauber-c20": "nick heidfeld",
  "williams-fw23": "juan pablo montoya",
  "arrows-a23": "heinz harald frentzen",
  "ferrari-f2001b": "michael schumacher",
  "jaguar-r3b": "eddie irvine",
  "bar-005": "jacques villeneuve",
  "ferrari-f2002b": "michael schumacher",
  "ferrari-f2003-ga": "michael schumacher",
  "jaguar-r4": "antonio pizzonia",
  "jordan-ej13": "giancarlo fisichella",
  "mclaren-mp4-17d": "david coulthard",
  "minardi-ps03": "jos verstappen",
  "renault-r23b": "jarno trulli",
  "sauber-c22": "heinz harald frentzen",
  "toyota-tf103": "olivier panis",
  "williams-fw25": "juan pablo montoya",
  "bar-006": "jenson button",
  "jaguar-r5": "christian klien",
  "jaguar-r5b": "christian klien",
  "jordan-ej14": "giorgio pantano",
  "mclaren-mp4-19b": "david coulthard",
  "minardi-ps04": "gianmaria bruni",
  "renault-r24b": "fernando alonso",
  "sauber-c23": "giancarlo fisichella",
  "toyota-tf104": "cristiano da matta",
  "toyota-tf104b": "cristiano da matta",
  "williams-fw26": "ralf schumacher",
  "ferrari-f2004m": "rubens barrichello",
  "jordan-ej15b": "narain karthikeyan",
  "minardi-ps04b": "patrick friesacher",
  "red-bull-rb1": "david coulthard",
  "toyota-tf105b": "jarno trulli",
  "bmw-sauber-f1-06": "nick heidfeld",
  "super-aguri-sa05": "takuma sato",
  "toyota-tf106b": "ralf schumacher",
  "bmw-sauber-f1-07": "nick heidfeld",
  "honda-ra107": "rubens barrichello",
  "mclaren-mp4-22": "fernando alonso",
  "red-bull-rb3": "mark webber",
  "renault-r27": "giancarlo fisichella",
  "spyker-f8-vii": "adrian sutil",
  "spyker-f8-viib": "adrian sutil",
  "super-aguri-sa07": "takuma sato",
  "toro-rosso-str2": "vitantonio liuzzi",
  "toyota-tf107": "ralf schumacher",
  "williams-fw29": "nico rosberg",
  "toro-rosso-str2b": "sebastien bourdais",
  "toyota-tf108": "timo glock",
  "force-india-vjm02": "adrian sutil",
  "mclaren-mp4-24": "heikki kovalainen",
  "red-bull-rb5": "mark webber",
  "toyota-tf109": "jarno trulli",
  "williams-fw31": "nico rosberg"
}
const simple = value => decodeURIComponent(value).toLowerCase().replace(/[^a-z0-9]/g, '')
const category = {
  "forti-fg01b": "Forti_FG01",
  "stewart-sf01": "Stewart_SF1",
  "stewart-sf02": "Stewart_SF2",
  "stewart-sf3": "Stewart_SF03",
  "bar-01": "BAR_001",
  "ferrari-f2002b": "Ferrari_F2002",
  "ferrari-f2001b": "Ferrari_F2001",
  "renault-r23b": "Renault_R23",
  "jaguar-r5b": "Jaguar_R5",
  "mclaren-mp4-19b": "McLaren_MP4-19",
  "red-bull-rb1": "Red_Bull_RB1",
  "toyota-tf106b": "Toyota_TF106",
  "toyota-tf105b": "Toyota_TF105",
  "toyota-tf104b": "Toyota_TF104",
  "minardi-ps01b": "Minardi_PS01",
  "jordan-ej10b": "Jordan_EJ10",
  "renault-r24b": "Renault_R24",
  "mclaren-mp4-11b": "McLaren_MP4/11",
  "toro-rosso-str2b": "Toro_Rosso_STR2",
  "minardi-ps04": "Minardi_PS04B",
  "minardi-ps04b": "Minardi_PS04B",
  "ferrari-f2004m": "Ferrari_F2004",
  "jaguar-r3b": "Jaguar_R3",
  "bmw-sauber-f1-06": "BMW_Sauber_F1.06"
}
const aliases = { 'stewart-sf01': 'sf1', 'stewart-sf02': 'sf2', 'minardi-ps03': 'rs03',
  'bar-01': '001', 'stewart-sf3': 'sf03', 'minardi-ps04': 'ps04b',
  'renault-r24b': 'r24', 'toyota-tf105b': 'tf1055' }

const host = 'https://www.cr-images.de/'
const commons = 'https://commons.wikimedia.org/wiki/'
const revs = 'https://cdm17257.contentdm.oclc.org/digital/'
const responseCache = new Map()
const page = async url => {
  if (responseCache.has(url)) return responseCache.get(url)
  await delay(1200)
  const response = await fetch(url, {
    headers: { 'User-Agent': 'OverCutPhotoResearch/1.0 (+https://github.com/heg15220/OverCut)' },
    signal: AbortSignal.timeout(24000)
  })
  if (!response.ok) throw Error(response.status + ' ' + url)
  const text = await response.text()
  responseCache.set(url, text)
  return text
}

async function archive(year) {
  const events = await page(host + 'events.php?page=formula1')
  const indexes = new Set([...events.matchAll(/events_gallery.php\?event=(\d{4}_\d{2})/g)]
    .map(m => m[1]).filter(x => x.startsWith(year + '_')))
  const entries = []
  for (const event of indexes) {
    const pages = new Set([1])
    for (const n of pages) {
      const url = host + 'events_gallery.php?event=' + event + '&page=' + n
      const html = await page(url)
      for (const [, id, link] of html.matchAll(/\?event=(\d{4}_\d{2})&(?:amp;)?page=(\d+)/g)) {
        if (id === event && Number(link) <= 100) pages.add(Number(link))
      }
      for (const [, id, alt] of html.matchAll(/<img id="([\d_]+)" src="images\/[^"]+"[^>]*alt="([^"]+)"/g)) {
        const [, , place, model, driver] = alt.split(' | ')
        if (model) entries.push({ url: url + '#' + id, place, model, driver })
      }
    }
  }
  return entries
}

const subcategories = html => Array.from(new Set([...html.matchAll(/<a href="\/wiki\/Category:([^"#]+)"[^>]*>[^<]+<\/a>/g)].map(m => m[1])))
const excluded = /(?:showcars?|replicas?|scale_|models?|artworks?|cosplay|fictional|lego|miniature|drawings?|helmets|steering.wheels|illustrations?|engines?|logos?|\.svg|\.pdf)/i
async function wikimedia(car, uri) {
  const list = await page(uri)
  const options = [car.team + '_' + car.chassis, category[car.chassisId]].filter(Boolean).map(simple)
  const root = subcategories(list).find(s => options.includes(simple(s))) || category[car.chassisId] ||
    car.team.replaceAll(' ', '_') + '_' + car.chassis
  const queue = new Set([root])
  const files = new Set()
  for (const cat of queue) {
    const html = await page(commons + 'Category:' + cat)
    for (const sub of subcategories(html.slice(html.indexOf('id="mw-subcategories"')))) {
      if (queue.size < 13 && simple(sub).startsWith(simple(root)) && !excluded.test(sub)) queue.add(sub)
    }
    for (const [, image] of html.matchAll(/<a href="\/wiki\/(File:[^"]+)" class="mw-file-description">/g)) {
      if (/\.(jpe?g|png|webp)$/i.test(image) && !excluded.test(image)) files.add(commons + image)
    }
  }
  return [...files]
}

const settledYears = new Map()
const records = new Map()
async function query(car) {
  const { year, chassisId } = car
  if (!records.has(year)) records.set(year, await read(new URL(year + '.json', import.meta.url)))
  const entry = records.get(year)[car.id]
  const pilot = drivers[chassisId] || ''
  const model = car.team + ' ' + car.chassis
  const term = model + ' ' + year
  const designation = entry?.displayChassis || car.chassis
  const slug = (car.team + '-' + designation).toLowerCase().replace(/[^a-z0-9-]+/g, '-')
  const review = {
    id: car.id,
    designation,
    selected: entry?.sources || [],
    photoQueries: [
      year + ' ' + model + ' F1 Formula One Grand Prix ' + pilot + ' car on track side view photo',
      term + ' F1 rear three quarter exhaust diffuser back view grand prix photo',
      term + ' F1 Formula One overhead top view high angle Grand Prix cockpit aerial photograph',
      term + ' Formula One actual car front view pitlane head on photo',
      '"' + pilot + '" ' + car.team + ' ' + year + ' F1 "rear view" rear wing from behind European Grand Prix photograph',
      '"' + pilot + '" ' + car.team + ' ' + year + ' F1 "overhead" from above aerial view Monaco Grand Prix photo',
      model + ' F1 ' + year + ' sale auction fully restored gallery chassis exhaust gearbox',
      term + ' F1 リアビュー リアウイング リアエンド 写真 ' + pilot.split(' ').pop(),
      ...[entry?.search, entry?.displayChassis && year + ' ' + car.team + ' ' + designation + ' F1'].filter(Boolean)
    ],
    dimensionQuery: year + ' ' + model + ' F1 wheelbase mm specifications car',
    links: {
      cr: host + 'events.php?page=formula1',
      editorial: 'https://www.gettyimages.com.br/fotos/' + slug,
      cahier: 'https://www.f1-photo.com/Search/Team:' +
        (car.teamRef === 'bar' ? 'BAR' : car.team.replaceAll(' ', '_')) + '%20Year:' + year,
      commons: commons + 'Category:' + year + '_Formula_One_season_cars',
      revs: revs + 'api/search/collection/p17257coll1/searchterm/' +
        encodeURIComponent(car.chassis.replaceAll('/', '-')) + '!' + year + '/field/model!coverab/mode/all!all/conn/and!and/maxRecords/50'
    }
  }
  if (refresh) {
    const errors = []
    const attempt = async fn => {
      try { return await fn() } catch (error) { errors.push(error.message); return [] }
    }
    if (!settledYears.has(year)) settledYears.set(year, await attempt(() => archive(year)))
    const variants = [simple(car.chassis), aliases[chassisId], simple(designation)]
    review.cr = settledYears.get(year).filter(row => {
      const model = row.model.split(' + ')[0]
      return simple(model).startsWith(simple(car.teamRef)) && variants.includes(simple(model.split(' ').pop()))
    })
    review.commons = await attempt(() => wikimedia(car, review.links.commons))
    review.revs = await attempt(async () => {
      const { items } = JSON.parse(await page(review.links.revs))
      return items.filter(row => row.metadataFields.find(f => f.field === 'coverab')?.value.includes(String(year)))
        .map(row => ({ title: row.title, url: revs + 'collection/p17257coll1/id/' + row.itemId }))
    })
    if (errors.length) review.errors = errors
  }
  return review
}

for (const car of cars) {
  const result = await query(car)
  const file = new URL(car.id + (refresh ? '.index.json' : '.queries.json'), output)
  await fs.writeFile(file, JSON.stringify(result, null, 2) + '\n')
  console.log(car.id, result.photoQueries.length, ...(refresh ? [result.cr.length, result.commons.length, result.revs.length] : []))
  for (const error of result.errors || []) console.warn(error)
}
