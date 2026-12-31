"""Download the Wikipedia/Wikidata pages the staff catalogue is made from (RF-STF-01, RF-STF-03).

Every request goes in series, 50 titles at a time, with a generic user agent and a disk cache: running it again only asks for what is
missing. The pages stay in tools/assets/.cache/staff/ (ignored by git); generate_staff.py reads them and never the network.
"""
import json, os, re, sys, time, urllib.parse, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
CACHE = ROOT / "tools/assets/.cache/staff"
AGENT = "staff-catalogue/1.0 (python-urllib)"
WIKI = "https://en.wikipedia.org/w/api.php"
DATA = "https://www.wikidata.org/w/api.php"
PEOPLE = ["Formula One designers", "Formula One engineers", "Formula One team principals", "Formula One team owners", "Formula One people", "Formula One mechanics", "Formula One managers",
          "Aerodynamicists", "Racing car designers", "Automotive engineers", "Formula One chief technical officers", "Formula One race engineers", "Motorsport people", "Williams people", "Ferrari people", "McLaren people",
          "Mercedes-Benz in Formula One people", "Red Bull Racing people", "Motorsport engineers", "British motorsport people", "Italian motorsport people", "German motorsport people", "French motorsport people", "Japanese motorsport people"]


def call(api, **params):
    params.update(format="json", formatversion=2)
    # GET answers come from the cache of the site; POST ones are rationed.
    address = f"{api}?{urllib.parse.urlencode(params)}"
    for attempt in range(12):
        try:
            with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": AGENT}), timeout=60) as answer:
                out = json.load(answer)
            time.sleep(1)
            return out
        except urllib.error.HTTPError as error:
            if error.code not in (429, 503):
                raise
            print("wait", error.headers.get("Retry-After"), flush=True)
            time.sleep(int(error.headers.get("Retry-After") or 20) + 1)
    raise SystemExit("the service keeps refusing")


def members(category, namespace="0"):
    out, more = [], {}
    while True:
        answer = call(WIKI, action="query", list="categorymembers", cmtitle=f"Category:{category}", cmnamespace=namespace, cmlimit=500, **more)
        out += [entry["title"] for entry in answer.get("query", {}).get("categorymembers", [])]
        more = answer.get("continue", {})
        if not more:
            return out


def store(name, make):
    path = CACHE / name
    if path.exists():
        return json.loads(path.read_text(encoding="utf8"))
    value = make()
    path.write_text(json.dumps(value, ensure_ascii=False, indent=0), encoding="utf8")
    return value


def pages(titles, name):
    """{title: {title, revid, text, qid, redirects}} of every page, by batches of 50."""
    path = CACHE / name
    have = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
    missing = [title for title in dict.fromkeys(titles) if title not in have]
    for start in range(0, len(missing), 50):
        batch = missing[start:start + 50]
        answer = call(WIKI, action="query", titles="|".join(batch), redirects=1, prop="revisions|pageprops", rvprop="ids|content", rvslots="main", ppprop="wikibase_item")["query"]
        alias = {title: title for title in batch}
        for step in ("normalized", "redirects"):
            jump = {entry["from"]: entry["to"] for entry in answer.get(step, [])}
            alias = {key: jump.get(value, value) for key, value in alias.items()}
        found = {page["title"]: page for page in answer["pages"]}
        for title in batch:
            page = found.get(alias[title], {})
            revision = (page.get("revisions") or [None])[0]
            have[title] = {"title": page.get("title"), "revid": revision["revid"], "text": revision["slots"]["main"]["content"], "qid": page.get("pageprops", {}).get("wikibase_item")} if revision else None
        path.write_text(json.dumps(have, ensure_ascii=False), encoding="utf8")
        print(name, min(start + 50, len(missing)), "/", len(missing), flush=True)
    return have


def entities(ids, name="entities.json"):
    path = CACHE / name
    have = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
    missing = [qid for qid in dict.fromkeys(ids) if qid and qid not in have]
    for start in range(0, len(missing), 50):
        answer = call(DATA, action="wbgetentities", ids="|".join(missing[start:start + 50]), props="labels|claims", languages="en|mul")
        for qid, entity in answer.get("entities", {}).items():
            claims = entity.get("claims", {})
            keep = {key: claims[key] for key in ("P31", "P21", "P27", "P106", "P108", "P297", "P569", "P570", "P19") if key in claims}
            have[qid] = {"label": (entity.get("labels", {}).get("en") or entity.get("labels", {}).get("mul") or {}).get("value"), "claims": keep}
        path.write_text(json.dumps(have, ensure_ascii=False), encoding="utf8")
        print(name, min(start + 50, len(missing)), "/", len(missing), flush=True)
    return have


LINK = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]")


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    cars = store("cars.json", lambda: {str(year): members(f"{year} Formula One season cars") for year in range(1974, 2027)})
    print("car pages", sum(map(len, cars.values())))
    text = pages([title for year in cars.values() for title in year], "car-pages.json")
    people = store("people-categories.json", lambda: {category: members(category) for category in PEOPLE})
    subcategories = store("people-subcategories.json", lambda: {category: members(category, "14") for category in PEOPLE})
    print({key: len(value) for key, value in people.items()})
    print({key: value for key, value in subcategories.items() if value and len(value) < 30})
    from generate_staff import field
    named = {link.strip() for page in text.values() if page for link in LINK.findall(field(page["text"], "designer") + field(page["text"], "designers"))}
    print("linked from the cars", len(named))
    bios = pages(sorted(named | {title for group in people.values() for title in group if len(group) < 700}), "people-pages.json")
    entities([page["qid"] for page in bios.values() if page])


if __name__ == "__main__":
    main()
