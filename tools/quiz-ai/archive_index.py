"""Build a research index from public, news-only sitemap links.

Collects URLs and topic hints, not article text. A slug or a last-modified
timestamp is NOT evidence for a question. Only the fact-checked cards under
curated/ can turn reporting into examples. Run at most once per snapshot.
"""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import re
import time
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

SITES = {
    "www.the-race.com": (r"/sitemap-posts\.xml", "/formula-1/"),
    "www.formula1.com": (r"/en/latest/articles/sitemap-[0-9]+\.xml", "/en/latest/article/"),
    "www.motorsport.com": (r"/sm_articles_[0-9]+\.gz", "/f1/news/"),
}
TOPICS = {
    "people": "joins|appointed|replaces|departs|exit|signs|signed|contract|seat|deal|sacked|fired|retires|confirms|extends|line-up|recruit|leaves|resigns|move",
    "technical": "engine|design|upgrade|power-unit|aero|floor|downforce|tyres|wind-tunnel|suspension|diffuser|rear-wing|front-wing|cooling|chassis|electronics|technical",
    "sporting": "rules|regulations|stewards|banned|ban|appeal|penalty|disqualified|disqualification|protest|fia|fine|reprimand|infringement",
    "business": "sponsor|partnership|ownership|acquisition|budget|stake|investor|shareholder|cost-cap|takeover|funding|financial",
    "racecraft": "strategy|undercut|pitstop|pit-stop|strategic|tyre|overtake|safety-car|collision|traffic",
    "history": "remembering|years-ago|anniversary|legend|retro|forgotten|untold|obituary|classic|history|memories|tribute",
    "sessions": "practice|qualifying|fastest|wins|sprint|victory|podium|pole|race-report|champion",
}
PATTERNS = {k: re.compile(r"(?:^|-)(?:" + v + r")(?:-|$)") for k, v in TOPICS.items()}
AGENT = "OverCutQuizIndex/1.0"


def download(url):
    request = Request(url, headers={"User-Agent": AGENT})
    with urlopen(request, timeout=40) as response:
        if urlparse(response.url).hostname != urlparse(url).hostname:
            raise ValueError("Unexpected sitemap host")
        return response.read(32*1024*1024)


def links(raw):
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    for entry in ElementTree.fromstring(raw):
        url = entry.findtext("{*}loc")
        if url:
            yield url.strip()


def collect(host, cache, online):
    mask, prefix = SITES[host]
    root = "https://" + host
    robot = RobotFileParser()
    if online:
        robot.parse(download(root + "/robots.txt").decode().splitlines())
    index = cache / (host + "-sitemap.xml")
    if online and not index.exists() and robot.can_fetch(AGENT, root + "/sitemap.xml"):
        index.write_bytes(download(root + "/sitemap.xml"))
    if not index.exists():
        raise FileNotFoundError(index)
    targets = list(links(index.read_bytes()))
    if host == "www.formula1.com":
        child = root + "/en/latest/article/sitemap.xml"
        if child not in targets:
            raise ValueError("Missing formula1.com English index")
        path = cache / "sitemap.xml"
        if online and not path.exists() and robot.can_fetch(AGENT, child):
            path.write_bytes(download(child))
        targets = list(links(path.read_bytes()))
    urls = set()
    ok = 0
    missing = []
    blocked = None
    for target in targets:
        p = urlparse(target)
        if p.hostname != host or p.scheme != "https" or not re.fullmatch(mask, p.path):
            continue
        file = cache / p.path.split("/")[-1]
        if online and not blocked and not file.exists() and robot.can_fetch(AGENT, target):
            time.sleep(max(1.5, robot.crawl_delay(AGENT) or 0))
            try:
                raw = download(target)
                list(links(raw))  # cache only well-formed sitemaps
                file.write_bytes(raw)
            except Exception as exc:
                print(target, exc, flush=True)
                if getattr(exc, "code", 0) in (401, 403, 429):
                    # Preserve the partial inventory. Never retry through a
                    # mirror or move on to other requests to this host.
                    blocked = {"url": target, "status": exc.code}
        if not file.exists():
            missing.append(target)
            continue
        for url in links(file.read_bytes()):
            article = urlparse(url)
            if article.hostname == host and article.scheme == "https" and article.path.startswith(prefix):
                urls.add(url)
        ok += 1
        if ok % 30 == 0:
            print(host, ok, len(urls), flush=True)
    stats = Counter()
    with (cache / (host + ".tsv")).open("w", encoding="utf-8") as file:
        for url in sorted(urls):
            slug = urlparse(url).path[len(prefix):].split("/")[0].lower()
            topics = [name for name, regex in PATTERNS.items() if regex.search(slug)]
            stats.update(topics or ["other"])
            print(url, ",".join(topics), file=file, sep="\t")
    return {"sitemaps":ok, "missing":len(missing), "urls":len(urls),
            "topicHints":dict(stats), "blocked":blocked}


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--online", action="store_true")
    p.add_argument("--cache", type=Path, default=Path("outputs/quiz-ai/cache"))
    args = p.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    for site in SITES:
        report = collect(site, args.cache, args.online)
        print(site, report, flush=True)
        (args.cache / (site + ".json")).write_text(json.dumps(report,indent=2), encoding="utf-8")
