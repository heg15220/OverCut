"""Real Formula One engineers for the staff catalogue (RF-STF-01, RF-STF-03, RF-STF-06, RF-HIS-00, RNF-05).

Reads what staff_fetch.py left in tools/assets/.cache/staff and writes, always the same bytes for the same cache:
  data/staff/people.json          who, when, where, in which job, and how that team did (public facts only)
  data/staff/people.sources.json  the page and revision behind every job
  data/staff/availability.json    until when a person may be offered; the game never shows it

Confidence of a job: S = the source gives job, team and years; V = worked out from a car's credit or from a sentence; the
hand-checked sample (docs/manager/gestion/personal-muestra.json) wins over anything read by the script. A car's credit does
not prove a contract, so it is never more than V. Nothing else is guessed: what is not known stays null.
"""
import collections
import glob
import html
import json
import os
import re
import unicodedata

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), *[".."] * 5))
CACHE = os.path.join(ROOT, "tools/assets/.cache/staff")
DATA = os.path.join(ROOT, "overcut/frontend/src/modules/overcutManager/data")
SAMPLE = os.path.join(ROOT, "docs/manager/gestion/personal-muestra.json")
FIRST, LAST = 1976, 2026
WIKI = "https://en.wikipedia.org/w/index.php?title={}&oldid={}"

load = lambda path: json.load(open(path, encoding="utf8"))


def field(text, name):
    """The raw value of one infobox field, with its nested templates and links."""
    hit = re.search(r"\|\s*" + name + r"\s*=", text, re.I)
    if not hit:
        return ""
    depth, index = 0, hit.end()
    start = index
    while index < len(text):
        two = text[index:index + 2]
        if two in ("{{", "[["):
            depth += 1
            index += 2
            continue
        if two in ("}}", "]]"):
            if depth == 0:
                break
            depth -= 1
            index += 2
            continue
        if text[index] == "|" and depth == 0:
            break
        index += 1
    return text[start:index].strip()


def plain(text):
    text = unicodedata.normalize("NFD", text)
    return "".join(c for c in text if not unicodedata.combining(c)).replace("ø", "o").replace("Ø", "O").replace("ł", "l").replace("ß", "ss")


slug = lambda text: re.sub(r"[^a-z0-9]+", "-", plain(text).lower()).strip("-")
bare = lambda title: re.sub(r"\s*\([^)]*\)$", "", title).strip()

# ------------------------------------------------------------------ teams

PACKS = {int(os.path.basename(p)[:4]): load(p) for p in sorted(glob.glob(os.path.join(DATA, "seasons", "[12]*.json")))}
TEAM_YEARS = collections.defaultdict(dict)
for _year, _pack in PACKS.items():
    _pace = {row["teamId"]: row.get("paceIndex") for row in _pack["ratings"]["teams"]}
    for _team in _pack["teams"]:
        TEAM_YEARS[_team["id"]][_year] = _pace.get(_team["id"])

# The same factory under another name: a job goes on through a change of owner.
LINES = [["toleman", "benetton", "renault@2002", "lotus-f1", "renault@2016", "alpine"], ["jordan", "midland", "spyker", "force-india", "racing-point", "aston-martin"],
         ["sauber", "bmw-sauber", "sauber@2010", "alfa-romeo@2019", "kick-sauber", "audi"], ["stewart", "jaguar", "red-bull"], ["minardi", "toro-rosso", "alphatauri", "rb", "racing-bulls"],
         ["tyrrell", "bar", "honda", "brawn", "mercedes"], ["ligier", "prost"], ["march", "leyton-house", "march@1992"], ["arrows", "footwork", "arrows@1997"], ["osella", "fondmetal"], ["virgin", "marussia", "manor"],
         ["lotus-racing", "caterham"], ["wolf-williams", "wolf"], ["larrousse"], ["lola@1987", "larrousse@1992"]]
ALIAS = [
    (r"lotus f1|lotus renault", ["lotus-f1", "renault"]), (r"team lotus \(2010|lotus racing|1malaysia", ["lotus-racing"]), (r"team lotus|^lotus\b", ["lotus", "lotus-f1", "lotus-racing"]),
    (r"bmw sauber", ["bmw-sauber"]), (r"alfa romeo", ["alfa-romeo"]), (r"kick sauber|stake f1", ["kick-sauber"]), (r"sauber", ["sauber", "bmw-sauber", "alfa-romeo", "kick-sauber"]), (r"audi", ["audi"]),
    (r"toro rosso", ["toro-rosso"]), (r"alphatauri", ["alphatauri"]), (r"racing bulls|^rb |visa cash", ["racing-bulls", "rb"]), (r"red bull", ["red-bull"]), (r"hispania", ["hrt"]),
    (r"force india", ["force-india"]), (r"racing point", ["racing-point"]), (r"aston martin", ["aston-martin"]), (r"midland", ["midland"]), (r"spyker", ["spyker"]), (r"jordan", ["jordan"]),
    (r"benetton", ["benetton"]), (r"toleman", ["toleman"]), (r"alpine", ["alpine"]), (r"renault", ["renault"]), (r"ferrari", ["ferrari"]), (r"mclaren", ["mclaren"]),
    (r"wolf.williams", ["wolf-williams"]), (r"williams", ["williams"]), (r"mercedes", ["mercedes"]), (r"brawn", ["brawn"]), (r"british american racing|^bar\b", ["bar"]), (r"honda", ["honda"]),
    (r"super aguri", ["super-aguri"]), (r"jaguar", ["jaguar"]), (r"stewart", ["stewart"]), (r"toyota", ["toyota"]), (r"haas f1|^haas\b", ["haas"]), (r"cadillac", ["cadillac"]), (r"hispania|^hrt", ["hrt"]),
    (r"virgin racing|marussia virgin", ["virgin"]), (r"marussia", ["marussia"]), (r"manor", ["manor"]), (r"caterham", ["caterham"]), (r"minardi", ["minardi"]), (r"arrows", ["arrows", "footwork"]), (r"footwork", ["footwork"]),
    (r"tyrrell", ["tyrrell"]), (r"ligier", ["ligier"]), (r"prost", ["prost"]), (r"brabham", ["brabham"]), (r"leyton house", ["leyton-house"]), (r"march", ["march", "leyton-house"]), (r"larrousse", ["larrousse"]),
    (r"simtek", ["simtek"]), (r"pacific", ["pacific"]), (r"forti", ["forti"]), (r"lola", ["lola"]), (r"osella", ["osella"]), (r"zakspeed", ["zakspeed"]), (r"^ags\b|automobiles gonfaronnaises", ["ags"]),
    (r"coloni", ["coloni"]), (r"dallara", ["dallara"]), (r"eurobrun", ["eurobrun"]), (r"rial", ["rial"]), (r"onyx", ["onyx"]), (r"fondmetal", ["fondmetal"]), (r"modena", ["modena"]), (r"^life\b", ["life"]),
    (r"^ram\b", ["ram"]), (r"spirit", ["spirit"]), (r"theodore", ["theodore"]), (r"ensign", ["ensign"]), (r"shadow", ["shadow"]), (r"fittipaldi", ["fittipaldi"]), (r"hesketh", ["hesketh"]), (r"surtees", ["surtees"]),
    (r"^wolf|walter wolf", ["wolf"]), (r"penske", ["penske"]), (r"parnelli", ["parnelli"]), (r"^ats\b", ["ats-wheels"]), (r"^brm|british racing motors", ["brm"]), (r"martini", ["martini"]), (r"merzario", ["merzario"]), (r"kojima", ["kojima"]),
    (r"andrea moda", ["andrea-moda"]), (r"venturi", ["venturi"]), (r"kauhsen", ["kauhsen"]), (r"rebaque", ["rebaque"]), (r"lec\b", ["lec"]), (r"mcguire", ["mcguire"]), (r"apollon", ["apollon"]), (r"boro", ["boro"]), (r"maki", ["maki"]),
]
NOT_F1 = re.compile(r"indycar|cart\b|formula e\b|formula[ -]?(two|three|2|3|3000|ford|renault|nippon)|lotus cars|gp2|gp3|dtm|le mans|wec|imsa|nascar|rally|endurance|junior|academy|sports ?car|can-am|powertrain|engine|heritage|road car|applied|driver", re.I)


def team_of(text, year):
    """The pack's team behind a name, in a season; None when it was not on the grid or it is not a Formula One team."""
    if NOT_F1.search(text):
        return None
    low = plain(text).lower().replace("scuderia ", "").replace("equipe ", "").strip()
    for pattern, ids in ALIAS:
        if re.search(pattern, low):
            return next((tid for tid in ids if year in TEAM_YEARS[tid]), None)
    return None


# ------------------------------------------------------------------- jobs

"""(kind, post, pattern) in order: the first that fits names the job. post = who he could be on the player's payroll."""
KINDS = [
    ("engine", "technical", r"engine(?!er)|power ?unit|powertrain|\bers\b|kers|cosworth|ilmor|motori|turbo"),
    ("race-strategist", "engineering", r"strateg"),
    ("sporting-director", "operations", r"sporting (director|manager)|direttore sportivo"),
    ("team-principal", "operations", r"team principal|team boss"),
    ("chief-mechanic", "operations", r"chief mechanic|head mechanic|number one mechanic"),
    ("team-manager", "operations", r"team manager|race team|team director|operations|operating|logistic|supply chain|manufactur|production|factory|quality|managing director|general manager"),
    ("deputy-aero", "aero", r"(deputy|assistant|vice).{0,30}aero"),
    ("head-of-aero", "aero", r"(head|chief|director|manager|principal|leader|lead).{0,40}aero|aero.{0,30}(head|chief|director|manager|leader)"),
    ("aerodynamicist", "aero", r"aero|wind tunnel|\bcfd\b|fluid"),
    ("technical-director", "technical", r"^(chassis |executive |joint |acting |group )?technical (director|manager|chief)|chief technical|chief technology|technical head|head of technical|^technical (director|chief)"),
    ("deputy-technical-director", "technical", r"(deputy|assistant|associate).{0,20}technical|technical director"),
    ("race-engineer", "engineering", r"race engineer|track ?side|racing engineer|test engineer|test team"),
    ("performance", "engineering", r"performance|vehicle dynamic|vehicle science|simulat|tyre|analys"),
    ("deputy-designer", "technical", r"(deputy|assistant|senior|joint|principal).{0,20}(design|composite)"),
    ("chief-designer", "technical", r"chief (car )?designer|head of (car |chassis |vehicle )?design|chief design|design director|director of design|car concept|concept"),
    ("structures", "technical", r"composite|structur|mechanical|transmission|gearbox|suspension|chassis|material|hydraulic|monocoque"),
    ("electronics", "engineering", r"electron|software|system|control"),
    ("rnd", "technical", r"r&d|r & d|research|development|innovation|technology|special project|project"),
    ("chief-engineer", "engineering", r"chief.{0,20}engineer|engineering (director|manager|chief)|head of.{0,20}engineering|director of engineering|executive engineer|director.{0,10}engineering|vehicle"),
    ("designer", "technical", r"design|draughts|drafts"),
    ("engineer", "engineering", r"engineer|data"),
    ("adviser", "technical", r"consult|advis|technical"),
]
POSTS = {kind: post for kind, post, _ in KINDS}


def kind_of(role, default="designer"):
    low = role.lower().strip()
    if not low:
        return default
    if re.search(r"chief executive|\bceo\b|chairman|president|marketing|commercial|communicat|press officer|financ|legal", low) and not re.search(r"technical", low):
        return None
    return next((kind for kind, _, pattern in KINDS if re.search(pattern, low)), None)


# ---------------------------------------------------------------- credits

LINK = re.compile(r"\[\[([^\]|]+)(?:\|([^\]]*))?\]\]")
NOISE = re.compile(r"^(various|unknown|tba|n/?a|and|the|team|others?|et al\.?)$|\d|formula|university|gmbh|limited|ltd|department", re.I)


def clean_markup(text):
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<ref[^>/]*/>|<ref[^>]*>.*?</ref>", "", text, flags=re.S | re.I)
    text = html.unescape(text)
    text = LINK.sub(lambda m: "\x01" + m.group(1).strip() + "\x02" + (m.group(2) or bare(m.group(1))).strip() + "\x03", text)
    for _ in range(8):
        before = text
        text = re.sub(r"\{\{\s*(?:efn|refn|sfn|cn|citation needed|flagicon|flag icon|clarify)[^{}]*\}\}", "", text, flags=re.I)
        text = re.sub(r"\{\{\s*(?:small|smaller|nowrap|nobr|abbr|resize)\s*\|([^{}]*?)\}\}", r"\1", text, flags=re.I)
        text = re.sub(r"\{\{\s*(?:ill|interlanguage link)\s*\|([^{}|]*)[^{}]*\}\}", r"\1", text, flags=re.I)
        text = re.sub(r"\{\{\s*f1\s*\|\s*(\d{4})[^{}]*\}\}", r"\1", text, flags=re.I)
        text = re.sub(r"\{\{\s*(?:collapsible list|ubl|unbulleted list|plain ?list|hlist|flatlist|tree list|bulleted list)\s*\|?([^{}]*)\}\}", lambda m: "\n" + m.group(1).replace("|", "\n") + "\n", text, flags=re.I)
        if text == before:
            break
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    return re.sub(r"</?(small|b|i|span|div|big|center)\b[^>]*>|'''?", "", text)


def people_in(credit):
    """[(page or None, name, role)] of a car's `designer` field."""
    found = []
    text = re.sub(r"\n\s*(title|titlestyle|framestyle|liststyle|expand|bullets?)\s*=[^\n]*", "\n", "\n" + clean_markup(credit))
    for line in re.split(r"<br[^>]*>|\n|;|•", text):
        line = line.strip(" *,:")
        if not line:
            continue
        roles = [re.sub(r"[\x01\x03]", "", re.sub(r"\x01[^\x02]*\x02", "", inner)) for inner in re.findall(r"\(([^()]*(?:\([^()]*\))?[^()]*)\)?", re.sub(r"\x01([^\x02]*)\x02", lambda m: "\x01" + m.group(1).replace("(", "<").replace(")", ">") + "\x02", line))]
        role = " ".join(roles).strip()
        head = re.split(r"\((?![^\x01\x02]*\x02)", line)[0]
        for part in re.split(r",|/|\s+and\s+|\s*&\s*|\s+with\s+", head):
            hit = re.search(r"\x01([^\x02]*)\x02([^\x03]*)\x03", part)
            page, name = (hit.group(1), hit.group(2)) if hit else (None, part)
            name = re.sub(r"\s+", " ", re.sub(r"[\x01\x02\x03\[\]{}]", "", name)).strip(" .:-–")
            if not role and kind_of(name, None) and " " in name and found and not hit:
                found[-1] = (found[-1][0], found[-1][1], name)
                continue
            if not 2 <= len(name.split()) <= 5 or NOISE.search(name) or len(name) > 40 or not re.match(r"^[^\W\d_]", name) or (kind_of(name, None) and not hit):
                continue
            found.append((page, name, role))
    return found


# ---------------------------------------------------------------- persons

PAGES = {title: page for title, page in load(os.path.join(CACHE, "people-pages.json")).items() if page}
ENTITIES = load(os.path.join(CACHE, "entities.json"))
CATEGORIES = load(os.path.join(CACHE, "people-categories.json"))
OWNERS = set(CATEGORIES.get("Formula One team owners", []))
COUNTRY = {"Q145": "gb", "Q21": "gb", "Q22": "gb", "Q25": "gb", "Q26": "gb", "Q38": "it", "Q142": "fr", "Q183": "de", "Q30": "us", "Q17": "jp", "Q39": "ch", "Q29": "es", "Q40": "at", "Q408": "au", "Q258": "za", "Q155": "br", "Q31": "be", "Q55": "nl",
           "Q29999": "nl", "Q34": "se", "Q33": "fi", "Q16": "ca", "Q664": "nz", "Q27": "ie", "Q414": "ar", "Q96": "mx", "Q45": "pt", "Q41": "gr", "Q43": "tr", "Q28": "hu", "Q36": "pl", "Q213": "cz", "Q159": "ru", "Q668": "in", "Q833": "my",
           "Q794": "ir", "Q229": "cy", "Q35": "dk", "Q20": "no", "Q148": "cn", "Q884": "kr", "Q79": "eg", "Q766": "jm", "Q347": "li", "Q238": "sm", "Q235": "mc", "Q218": "ro", "Q224": "hr", "Q215": "si", "Q298": "cl", "Q77": "uy", "Q739": "co", "Q717": "ve"}
NATION = {"british": "gb", "english": "gb", "scottish": "gb", "welsh": "gb", "northern irish": "gb", "italian": "it", "french": "fr", "german": "de", "american": "us", "japanese": "jp", "swiss": "ch", "spanish": "es", "austrian": "at", "australian": "au",
          "south african": "za", "brazilian": "br", "belgian": "be", "dutch": "nl", "swedish": "se", "finnish": "fi", "canadian": "ca", "new zealand": "nz", "irish": "ie", "argentine": "ar", "mexican": "mx", "portuguese": "pt", "greek": "gr", "hungarian": "hu",
          "polish": "pl", "russian": "ru", "indian": "in", "malaysian": "my", "iranian": "ir", "cypriot": "cy", "danish": "dk", "norwegian": "no", "chinese": "cn", "venezuelan": "ve", "colombian": "co", "monegasque": "mc", "romanian": "ro", "croatian": "hr"}


def claims(entity, prop):
    for claim in (entity or {}).get("claims", {}).get(prop, []):
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
        if value is not None:
            yield value


def year_claim(entity, prop):
    for value in claims(entity, prop):
        hit = re.match(r"\+(\d{4})", value.get("time", "")) if isinstance(value, dict) else None
        if hit and value.get("precision", 9) >= 9:
            return int(hit.group(1))
    return None


def biography(page):
    text = re.sub(r"<ref[^>/]*/>|<ref[^>]*>.*?</ref>", "", page["text"], flags=re.S | re.I)
    entity = ENTITIES.get(page.get("title")) or {}
    desc = (re.search(r"\{\{\s*short description\s*\|([^}|]*)", text, re.I) or [None, ""])[1]
    born = year_claim(entity, "P569")
    if not born:
        hit = re.search(r"\|\s*birth_date\s*=[^\n]*?(1[89]\d\d|20\d\d)", text)
        born = int(hit.group(1)) if hit else None
    dead = year_claim(entity, "P570")
    if not dead:
        hit = re.search(r"\|\s*death_date\s*=\s*\{\{[^\n]*?(1[89]\d\d|20\d\d)", text)
        dead = int(hit.group(1)) if hit and "<!--" not in hit.group(0) else None
    country = next((COUNTRY[value["id"]] for value in claims(entity, "P27") if value.get("id") in COUNTRY), None)
    if not country:
        words = (desc + " " + text[:0]).lower()
        country = next((code for word, code in NATION.items() if re.search(r"\b" + word + r"\b", words)), None)
    if not country:
        lead = re.search(r"'''.{0,400}?\b(?:is|was)\b (?:a|an)\b(.{0,120})", text, re.S)
        country = next((code for word, code in NATION.items() if lead and re.search(r"\b" + word + r"\b", lead.group(1).lower())), None)
    return {"born": born, "dead": dead, "country": country, "desc": desc, "wikidata": entity.get("id") or page.get("wikidata")}


ROLE_WORDS = re.compile(
    r"((?:(?:deputy|assistant|chief|head|senior|joint|executive|lead|principal|technical|sporting|race|racing|performance|team|engineering|design|operations|chassis|track ?side|test|number one)[ -]){0,4}"
    r"(?:technical director|technical manager|chief designer|chief aerodynamicist|aerodynamicist|sporting director|team manager|team principal|chief mechanic|race engineer|chief engineer|performance engineer|chief technical officer|design engineer|"
    r"engineering director|operations director|data engineer|vehicle dynamicist|racing director|strategist|designer|"
    r"(?:head|director) of (?:race |vehicle |car |track ?side |chassis )?(?:aerodynamics?|design|engineering|strategy|operations|performance|vehicle dynamics|vehicle performance|r&d|research and development|race operations|electronics|composites)(?: (?:operations|engineering|development))?))\b", re.I)
JOINED = re.compile(r"\b(joined|moved to|became|appointed|promoted|hired|recruited|returned to|signed|worked (?:for|at|with|as)|working (?:for|at|as)|served as|role of|position of|took (?:over|up|on)|named)\b", re.I)
REJECT = re.compile(r"\b(replaced by|succeeded by|succeeding|father|brother|left|departed|resigned|sacked|fired|dismissed|would|turned down|rejected|declined|rumou?red|linked with|alongside|under|reporting to|won the|test driver|until his death|killed|died)\b", re.I)


def employers(text, desc):
    """Dated teams of the infobox: [(team, from, to)]."""
    raw = "\n".join(clean_markup(field(text, name)) for name in ("employer", "team", "years"))
    rows = []
    for line in re.split(r"\n|<br[^>]*>", raw):
        hit = re.search(r"(19\d\d|20\d\d)\s*(?:[-–—−]|to|/)?\s*(19\d\d|20\d\d|present|\d\d(?!\d))?", line)
        if not hit:
            continue
        start = int(hit.group(1))
        end = hit.group(2)
        end = LAST if end == "present" else start if not end else int(end) if len(end) == 4 else start // 100 * 100 + int(end)
        name = re.sub(r"[\x01\x03]", "", re.sub(r"\x01[^\x02]*\x02", "", line[:hit.start()])).strip(" *(–-")
        if name and end >= start:
            rows.append((name, start, end))
    return rows


def sentences(text):
    body = re.sub(r"\{\|.*?\|\}", "", clean_markup(re.sub(r"^\{\{Infobox.*?\n\}\}", "", text, count=1, flags=re.S | re.M)), flags=re.S)
    for paragraph in body.split("\n"):
        if paragraph.startswith(("=", "*", "|", "[", "#", "!")) or len(paragraph) < 40:
            continue
        yield from re.split(r"(?<=[a-z0-9)\x03\"”])\.\s+(?=[A-Z\x01\"“])", paragraph)


def jobs_in(text):
    """Jobs a biography states in one sentence with one team, one job and one year or span: [(kind, team, from, to, sure)]."""
    for sentence in sentences(text):
        if not JOINED.search(sentence) or REJECT.search(sentence) or NOT_F1.search(re.sub(r"formula (one|1)|driver", "", re.sub(r"\x01[^\x02]*\x02", "", sentence), flags=re.I)):
            continue
        words = re.sub(r"[\x01\x03]", "", re.sub(r"\x01[^\x02]*\x02", "", sentence))
        roles = {kind_of(role) for role in ROLE_WORDS.findall(words)}
        years = [int(year) for year in re.findall(r"\b(19[5-9]\d|20[0-2]\d)\b", re.sub(r"\b(19|20)\d\d (?=[A-Z][a-z]+ (?:Grand Prix|season|car))", "", words))]
        if len(roles) != 1 or None in roles or not years or len(set(years)) > 2:
            continue
        span = re.search(r"\b(19\d\d|20\d\d)\s*(?:to|until|till|and|[-–])\s*(?:the end of )?(19\d\d|20\d\d)\b", words)
        if len(set(years)) == 2 and not span:
            continue
        start, end = (int(span.group(1)), int(span.group(2))) if span else (years[0], years[0])
        if re.search(r"\b(the end of|late|december|november|october) (19|20)\d\d", words, re.I) and not span:
            start = end = start + 1
        teams = {team_of(name, max(start, FIRST)) for name in re.findall(r"\x02([^\x03]*)\x03", sentence)} | {team_of(name, max(start, FIRST)) for name in re.findall(r"\b(?:at|for|to|by|of|with) (?:the )?([A-Z][\w.-]+(?: [A-Z][\w.-]+)?)", words)}
        teams.discard(None)
        if len(teams) == 1 and end >= start:
            yield roles.pop(), teams.pop(), start, end, bool(span)
    # What the lead says of today.
    lead = next((s for s in sentences(text) if re.search(r"\b(currently|is the|currently serves|works as)\b", s)), "")
    if lead and not re.search(r"\b(was|former|formerly|previously|retired)\b", lead[:200]):
        words = re.sub(r"[\x01\x03]", "", re.sub(r"\x01[^\x02]*\x02", "", lead))
        roles = [kind_of(role) for role in ROLE_WORDS.findall(words)]
        teams = {team_of(name, LAST) for name in re.findall(r"\x02([^\x03]*)\x03", lead)} - {None}
        if roles and roles[0] and len(teams) == 1 and not NOT_F1.search(re.sub(r"formula (one|1)|driver", "", words, flags=re.I)):
            yield roles[0], teams.pop(), LAST, LAST, False


# ----------------------------------------------------------------- merge

# One person spelt in two ways by two pages.
SAME = {"Brian O'Roake": "Brian O'Rourke", "Brian O'Roarke": "Brian O'Rourke", "Dan Carpenter": "Daniel Carpenter", "Giocomo Caliri": "Giacomo Caliri", "Heinz Zollner": "Heinz Zoellner", "Ian Grieg": "Ian Greig",
        "Maurzio Bocchi": "Maurizio Bocchi", "Steven Booth": "Steve Booth"}

def collect():
    people = {}
    last_seen, turn = {}, collections.Counter()
    page_of = {page["title"]: page for page in PAGES.values()}
    redirects = {}
    for asked, page in PAGES.items():
        redirects[asked] = page["title"]
    index = {plain(bare(page["title"])).lower(): page["title"] for page in PAGES.values()}

    def person(page, name, year=None):
        name = SAME.get(name, name)
        title = redirects.get(page) if page else None
        namesake = None if title else index.get(plain(name).lower())
        # A name without a link may be somebody else's: nobody starts a new job at 73.
        if namesake and not (year and (biography(PAGES[namesake] if namesake in PAGES else page_of[namesake])["born"] or 9999) < year - 72):
            title = namesake
        base = plain(name).lower()
        # Without a page to tell them apart, two spells more than fifteen years apart are two people.
        if not title and year and base in last_seen and year - last_seen[base] > 15:
            turn[base] += 1
        if not title and year:
            last_seen[base] = year
        key = title or "~" + slug(name) + ("" if not turn[base] else "-%d" % (turn[base] + 1))
        if key not in people:
            people[key] = {"name": bare(title) if title else name, "title": title, "years": collections.defaultdict(list)}
        return people[key]

    cars, pages = load(os.path.join(CACHE, "cars.json")), load(os.path.join(CACHE, "car-pages.json"))
    for season, titles in sorted(cars.items()):
        year = int(season)
        if year not in PACKS:
            continue
        for title in titles:
            page = pages.get(title)
            team = {"Wolf WR7": "fittipaldi", "Virgin VR-01": "virgin", "Virgin MVR-02": "virgin", "Lambo 291": "modena"}.get(title) or team_of(title, year)
            if not page or not team:
                print("not matched", year, title)
                continue
            for who, name, role in people_in(field(page["text"], r"designers?(?:\(s\))?")):
                kind = kind_of(role)
                if kind:
                    person(who, name, year)["years"][year].append((kind, team, "chassis", "V", (page["title"], page["revid"])))
    for title, page in sorted(PAGES.items()):
        if title != page["title"]:
            continue
        desc = (re.search(r"\{\{\s*short description\s*\|([^}|]*)", page["text"], re.I) or [None, ""])[1]
        racer = re.search(r"driver|racer|journalist|footballer|motorcycl|politician|rider|co-driver|businessman", desc, re.I) and not re.search(r"engineer|designer|manager|principal|mechanic", desc, re.I)
        source = (page["title"], page["revid"])
        found = list(jobs_in(page["text"]))
        rows = [] if racer else employers(page["text"], desc)
        stated = kind_of(re.sub(r"[\x01\x03]", "", re.sub(r"\x01[^\x02]*\x02", "", clean_markup(field(page["text"], "title") or field(page["text"], "position") or field(page["text"], "occupation")))) or desc, None) if rows else None
        for kind, team, start, end, sure in found:
            for year in range(max(start, FIRST), min(end, LAST) + 1):
                if year in TEAM_YEARS[team]:
                    person(title, page["title"])["years"][year].append((kind, team, "text", "S" if sure else "V", source))
        for name, start, end in rows:
            for year in range(max(start, FIRST), min(end, LAST) + 1):
                team = team_of(name, year)
                if not team:
                    continue
                # The job is the last one stated for that team; without any, the one that describes the person.
                known = [k for k, t, s, _, _ in found if t == team and s <= year]
                mine = person(title, page["title"])["years"]
                near = [k for y in sorted(mine) if y <= year for k, t, *_ in mine[y] if t == team]
                kind = known[-1] if known else near[-1] if near else (stated if stated in ("aerodynamicist", "designer", "engineer", "race-engineer", "chief-mechanic", "race-strategist", "team-manager", "engine") else "designer" if stated in ("chief-designer",) else "aerodynamicist" if stated and "aero" in stated else "engineer" if re.search("engineer|technical|aero|design", desc, re.I) else None)
                if kind:
                    mine[year].append((kind, team, "text", "V", source))
    return people, person


RANK = {"S": 2, "V": 1}
SENIOR = {kind: n for n, kind in enumerate(["technical-director", "head-of-aero", "sporting-director", "chief-designer", "team-principal", "chief-engineer", "deputy-technical-director", "team-manager", "race-engineer", "deputy-aero", "rnd", "performance", "race-strategist", "structures", "electronics", "deputy-designer", "aerodynamicist", "chief-mechanic", "designer", "engine", "adviser", "engineer"])}


def tenures(years):
    """One job a year becomes spans; a year without news between two in the same team is filled."""
    best = {}
    for year, rows in years.items():
        teams = collections.Counter()
        for kind, team, basis, conf, _ in rows:
            teams[team] += 3 if basis == "text" and conf == "S" else 2 if basis == "text" else 1
        team = min(teams, key=lambda t: (-teams[t], t))
        mine = [row for row in rows if row[1] == team]
        kind, _, basis, conf, _ = min(mine, key=lambda row: (row[0] == "engineer" or row[0] == "adviser", SENIOR[row[0]]))
        best[year] = (kind, team, basis, conf, sorted({row[4] for row in mine}))
    # A car keeps the name of who drew it after he has gone: the last year of a credit gives way to the next team.
    ordered = sorted(best)
    for year in ordered:
        nxt = best.get(year + 1)
        if nxt and nxt[1] != best[year][1] and best[year][2] == "chassis" and best.get(year - 1, (0, 0))[1] == best[year][1] and False:
            del best[year]
    for year in sorted(best):
        later = next((y for y in (year + 2, year + 3) if y in best and year + 1 not in best), None)
        if later and best[later][1] == best[year][1]:
            for gap in range(year + 1, later):
                if gap in TEAM_YEARS[best[year][1]]:
                    best[gap] = (best[year][0], best[year][1], best[year][2], "V", best[year][4])
    spans = []
    for year in sorted(best):
        kind, team, basis, conf, sources = best[year]
        last = spans[-1] if spans else None
        if last and last["k"] == kind and last["t"] == team and last["to"] == year - 1:
            last["to"] = year
            last["conf"] = min(last["conf"], conf, key=RANK.get)
            last["sources"] |= set(sources)
        else:
            spans.append({"k": kind, "t": team, "from": year, "to": year, "conf": conf, "basis": basis, "sources": set(sources)})
    return spans


SAMPLE_KIND = {"technical-director": "technical-director", "chief-designer": "chief-designer", "head-of-aero": "head-of-aero", "race-engineer": "race-engineer", "sporting-director": "sporting-director"}


def main():
    people, person = collect()
    for entry in load(SAMPLE)["people"]:
        target = person(None, entry["name"])
        target.setdefault("extra", entry)
        for role in entry["roles"]:
            if role["basis"] != "text":
                continue
            for year in range(role["from"], role["to"] + 1):
                if year not in TEAM_YEARS.get(role["teamId"], {}):
                    continue
                url = role["evidence"][0]["url"]
                target["years"][year] = [row for row in target["years"].get(year, []) if row[1] == role["teamId"] and row[0] in ("technical-director", "head-of-aero")]
                target["years"][year].insert(0, (SAMPLE_KIND[role["role"]], role["teamId"], "text", "S", ("@", url)))

    # How good a team's car was against its season: the only thing the rating is made of (RF-STF-03).
    score = {}
    for year, pack in PACKS.items():
        rows = [(row["teamId"], row["paceIndex"]) for row in pack["ratings"]["teams"] if row.get("paceIndex") is not None]
        mean = sum(v for _, v in rows) / len(rows)
        spread = (sum((v - mean) ** 2 for _, v in rows) / len(rows)) ** 0.5 or 1
        score[year] = {team: round(max(-2.2, min(2.2, (value - mean) / spread)), 1) for team, value in rows}

    out, sources, until, dropped = [], {}, {}, collections.Counter()
    ids = set()
    for key in sorted(people, key=lambda k: (slug(people[k]["name"]), k)):
        entry = people[key]
        spans = tenures(entry["years"])
        if not spans:
            print("no years", entry["name"])
            dropped["no years"] += 1
            continue
        bio = biography(PAGES[entry["title"]]) if entry["title"] else {}
        extra = entry.get("extra") or {}
        born = bio.get("born") or (extra.get("birth") or {}).get("year")
        if born and spans[0]["from"] - born < 5:
            born = None
        if born and spans[0]["from"] - born < 17:
            print("too young", entry["name"], born, spans[0]["from"])
            dropped["too young"] += 1
            continue
        pid = "p-" + slug(entry["name"])
        if pid in ids:
            pid += "-2"
        ids.add(pid)
        last = spans[-1]["to"]
        stop = min(last + 5, born + 70 if born else last + 5)
        if last >= LAST:
            stop = 9999
        stop = max(stop, last)
        limit = (extra.get("availability") or {}).get("until")
        if bio.get("dead"):
            limit = min(limit or 9999, bio["dead"] - 1)
        if limit:
            until[pid] = limit
        row = {"id": pid, "name": entry["name"], "nat": bio.get("country") or extra.get("country"), "born": born,
               "jobs": [[s["k"], s["t"], s["from"], s["to"], s["conf"], [score[y].get(s["t"]) for y in range(s["from"], s["to"] + 1)]] for s in spans]}
        if stop != 9999:
            row["stop"] = stop
        if entry["title"] in OWNERS:
            row["owner"] = True
        out.append(row)
        links = []
        for s in spans:
            for title, rev in sorted(s["sources"], key=str):
                url = rev if title == "@" else WIKI.format(title.replace(" ", "_").replace("&", "%26"), rev)
                if url not in links:
                    links.append(url)
        sources[pid] = links
    names = {team["id"]: team["name"] for year in sorted(PACKS) for team in PACKS[year]["teams"]}
    comment = "RF-STF-01, RF-STF-03, RF-STF-06. Generado por generate_staff.py. No editar a mano. jobs: [cargo, equipo, desde, hasta, confianza, nivel del coche cada temporada en desviaciones]. El crédito de un coche no prueba un contrato: nunca pasa de V."
    lines = ",\n".join("  " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in out)
    os.makedirs(os.path.join(DATA, "staff"), exist_ok=True)
    posts = json.dumps(POSTS, separators=(",", ":"))
    with open(os.path.join(DATA, "staff/people.json"), "w", encoding="utf8", newline="\n") as f:
        f.write('{\n "$comment": %s,\n "schemaVersion": 1,\n "posts": %s,\n "teams": %s,\n "people": [\n%s\n ]\n}\n' % (json.dumps(comment, ensure_ascii=False), posts, json.dumps(names, ensure_ascii=False, separators=(",", ":")), lines))
    credit = "Wikipedia (en), CC BY-SA 4.0, revisiones fijadas; Wikidata, CC0 1.0; f1db v2026.20.0, CC BY 4.0"
    dump = lambda path, data: open(os.path.join(DATA, path), "w", encoding="utf8", newline="\n").write(json.dumps(data, ensure_ascii=False, indent=0, sort_keys=False) + "\n")
    dump("staff/people.sources.json", {"$comment": "RF-STF-01. Páginas de las que sale cada cargo. Generado por generate_staff.py.", "credit": credit, "sources": sources})
    dump("staff/availability.json", {"$comment": "RF-HIS-00, RF-STF-06. Última temporada en que el mercado puede ofrecer a cada persona. El juego no la muestra. Generado por generate_staff.py.", "source": credit, "until": dict(sorted(until.items()))})
    print(len(out), "people;", sum(len(r["jobs"]) for r in out), "jobs; dropped", dict(dropped), "; until", len(until))
    kinds = collections.Counter(job[0] for row in out for job in row["jobs"])
    print(kinds)
    print("no country", sum(not r["nat"] for r in out), "no birth", sum(not r["born"] for r in out), "with page", sum(bool(people[k]["title"]) for k in people))
    for year in (1977, 1985, 1994, 2005, 2015, 2024, 2026):
        live = [r for r in out if any(j[2] <= year <= j[3] for j in r["jobs"])]
        print(year, "at work", len(live), collections.Counter(POSTS[next(j[0] for j in r["jobs"] if j[2] <= year <= j[3])] for r in live))


if __name__ == "__main__":
    main()
