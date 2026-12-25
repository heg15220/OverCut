#!/usr/bin/env python3
"""
DRV-ML (docs/manager/QUALI-DRIVERS.md; RF-STF-02, RF-STF-03, RF-SIM-02, RNF-05, RNF-07, criterio 7.2):
a trained driver model. It splits performance into the car (team and race) and the driver (driver and season),
learnt from f1db, and gives every real driver, season by season, an overall rating ("media"), a driving level
("pace"), the "extraction" (how much more or less than the car he gets, as a share of the lap and in seconds,
with its uncertainty) and the components of F1Hub's Performance Breakdown chart.

    python overcut/src/main/resources/scripts/driver_model.py --db f1db.db --validate   # train, validate, report
    python overcut/src/main/resources/scripts/driver_model.py --db f1db.db --years 1988 2012

generate_season_packs.py calls `derive()` and writes the result into `ratings.drivers[].model` of each pack.

Method (every coefficient in data/balance/driver-model.json; nothing tuned by hand in here):

1. Observations, all from f1db: pairs of team-mates in the same Grand Prix (same car, same day), so the car and
   the race cancel out (a team x race fixed effect, removed by taking differences).
   - qualifying: the gap, in % of the lap, on the deepest session both drivers set a time in (Q3, Q2, Q1, or the
     single session), leaving out the race-fuel Q3 of 2006-2009 and weighting the race-fuel single lap of
     2003-2005 down (curated/regulations.json qualifyingRaceFuel);
   - race: both classified, the difference of their normal scores of the finishing place among the classified.
2. Effects: one per driver and season, with a prior that ties a driver's seasons together: the first season
   N(0, s0^2) - a rookie is shrunk to the field - and a random walk N(0, rw^2 * years) between seasons.
   Huber loss by iteratively reweighted least squares (the odd lap with a problem does not decide a season).
   s0 and rw are chosen on a grid by the loss on held-out races (every `folds`-th race).
   Exactly solved as a regularised least squares problem (posterior mean and sd of a Gaussian model).
3. Car: each team's gap to pole in a race plus its drivers' effects is the car with an average driver; its gap
   to the best car, median over the season, gives the car-season effect and a 0-1 strength with the
   Breakdown's top-sensitive exponential curve.
4. Stack: an L2 logistic regression on held-out team-mate duels (qualifying and race) combines the qualifying
   effect, the race effect and the driver-caused retirement rate into one score, the log-odds of beating an
   average team-mate. The media (0-100) adds to it the season's results over the car and the recent record
   (`results`, results_scores), each standardised in its era.
5. Validation: out-of-fold over `folds` race folds and forward (seasons before a year predict that year),
   against two baselines: F1Hub's Breakdown index recomputed here and the game's current ratings
   (v1-qualifying-gap teammateIndex). Report in docs/manager/validation/driver-model/.

Deterministic: no random numbers; folds are by race order. RF-HIS-00: fatal accidents are never counted.
"""

import argparse
import json
import math
import os
import sqlite3
import statistics
import sys
import time

import numpy as np
from scipy.linalg import cho_factor, cho_solve
from scipy.special import ndtri
from scipy.stats import spearmanr

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import driver_attributes  # noqa: E402  (same seat rules and retirement reasons)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
MANAGER = os.path.join(ROOT, "overcut", "frontend", "src", "modules", "overcutManager")
CONFIG = os.path.join(MANAGER, "data", "balance", "driver-model.json")
REGULATIONS = os.path.join(MANAGER, "data", "seasons", "curated", "regulations.json")
REPORT_DIR = os.path.join(ROOT, "docs", "manager", "validation", "driver-model")
DEFAULT_DB = os.path.join(ROOT, "tools", "assets", ".cache", "f1db", "f1db.db")
METHOD = "v2-team-mate-results-record"

SOLO = driver_attributes.SOLO
CONTACT = driver_attributes.CONTACT
NON_STARTERS = driver_attributes.NON_STARTERS


def load_config(path=CONFIG):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def _rows(con, sql, *args):
    cur = con.execute(sql, args)
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def _race_fuel_years():
    with open(REGULATIONS, encoding="utf-8") as fh:
        regs = json.load(fh)
    return {int(y) for y, v in regs.items() if y.isdigit() and v["values"].get("qualifyingRaceFuel")}


def _fatal(reason):
    return bool(reason) and "Fatal" in reason


def _clamp(x, lo, hi):
    return max(lo, min(hi, x))


# ---------------------------------------------------------------------------------------------- data


class Data:
    """Every Grand Prix of the training years: qualifying times by session and the race result of each seat."""

    def __init__(self, con, cfg):
        tr = cfg["training"]
        y0, y1 = tr["years"]
        races = _rows(con, """select id, year, round, grand_prix_id, course_length, laps from race
                              where year between ? and ? order by year, round""", y0, y1)
        races = [r for r in races if not (r["grand_prix_id"] in tr["excludeGrandPrix"] and r["year"] <= tr["excludeGrandPrixUntil"])]
        self.races = {r["id"]: r for r in races}
        self.order = [r["id"] for r in races]
        self.index_of_race = {rid: k for k, rid in enumerate(self.order)}
        race_fuel = _race_fuel_years()
        rf_weight = tr["raceFuelWeight"]

        # Qualifying: the sessions each driver set a time in.
        quali = _rows(con, """select race_id, driver_id, constructor_id, time_millis, q1_millis, q2_millis, q3_millis
                              from qualifying_result""")
        self.quali = {}
        for q in quali:
            race = self.races.get(q["race_id"])
            if not race:
                continue
            year = race["year"]
            knockout = any(q[k] for k in ("q1_millis", "q2_millis", "q3_millis"))
            if knockout:
                sessions = {"Q1": q["q1_millis"], "Q2": q["q2_millis"]}
                # 2006-2009: Q3 was run on race fuel - not a measure of pace.
                if not (year in race_fuel and 2006 <= year <= 2009):
                    sessions["Q3"] = q["q3_millis"]
                weight = 1.0
            else:
                sessions = {"Q": q["time_millis"]}
                # 2003-2005: the single lap on race fuel.
                weight = rf_weight if year in race_fuel else 1.0
            sessions = {k: v for k, v in sessions.items() if v}
            if not sessions:
                continue
            self.quali[(q["race_id"], q["driver_id"])] = {
                "team": q["constructor_id"], "sessions": sessions, "best": min(sessions.values()), "weight": weight,
            }
        self.pole = {}
        self.quali_by_race = {}
        for (rid, did), q in sorted(self.quali.items()):
            self.pole[rid] = min(self.pole.get(rid, q["best"]), q["best"])
            self.quali_by_race.setdefault(rid, []).append((did, q))

        # Race: one seat per driver (the car he raced), as driver_attributes.Results keeps it.
        results = _rows(con, """select race_id, driver_id, constructor_id, position_number, position_text, laps,
                                       reason_retired, grid_position_number, time_millis, gap_millis
                                from race_result""")
        keep = {}
        for rr in results:
            if rr["race_id"] not in self.races:
                continue
            key = (rr["race_id"], rr["driver_id"])
            score = (rr["position_number"] is not None, rr["laps"] or 0, rr["grid_position_number"] is not None)
            if key not in keep or score > keep[key][0]:
                keep[key] = (score, rr)
        self.starts = {}
        for (rid, did), (_, rr) in keep.items():
            if rr["position_text"] in NON_STARTERS or rr["grid_position_number"] is None and (rr["laps"] or 0) == 0:
                continue
            if _fatal(rr["reason_retired"]):
                continue  # RF-HIS-00
            classified = rr["position_number"] is not None
            reason = None if classified else rr["reason_retired"]
            self.starts[(rid, did)] = {
                "team": rr["constructor_id"], "pos": rr["position_number"], "grid": rr["grid_position_number"],
                "laps": rr["laps"] or 0, "gapMs": rr["gap_millis"], "classified": classified,
                "driverDnf": bool(reason) and reason in (SOLO | CONTACT),
                "mechDnf": not classified and not (bool(reason) and reason in (SOLO | CONTACT)),
            }
        # Normal score of each classified place (higher is better).
        by_race = {}
        for (rid, did), s in self.starts.items():
            by_race.setdefault(rid, []).append((did, s))
        self.field = by_race
        self.score = {}
        for rid, field in by_race.items():
            cl = sorted([(s["pos"], did) for did, s in field if s["classified"]])
            n = len(cl)
            for rank, (_, did) in enumerate(cl):
                self.score[(rid, did)] = float(-ndtri((rank + 0.5) / n)) if n > 1 else 0.0

        # Driver-seasons: everyone who started or set a qualifying time.
        ds = set()
        for (rid, did) in list(self.starts) + list(self.quali):
            ds.add((did, self.races[rid]["year"]))
        self.ds = sorted(ds)
        self.idx = {k: n for n, k in enumerate(self.ds)}

        self.quali_pairs = self._quali_pairs(tr)
        self.race_pairs = self._race_pairs()

    def _quali_pairs(self, tr):
        """(race, i, j, value, weight): i's advantage over j in % of the lap (positive = i faster)."""
        groups = {}
        for (rid, did), q in self.quali.items():
            groups.setdefault((rid, q["team"]), []).append(did)
        out = []
        for (rid, _), drivers in sorted(groups.items()):
            drivers = sorted(drivers)
            n = len(drivers)
            for a in range(n):
                for b in range(a + 1, n):
                    qa, qb = self.quali[(rid, drivers[a])], self.quali[(rid, drivers[b])]
                    common = [s for s in ("Q3", "Q2", "Q1", "Q") if s in qa["sessions"] and s in qb["sessions"]]
                    if not common:
                        continue
                    s = common[0]
                    value = -100.0 * math.log(qa["sessions"][s] / qb["sessions"][s])
                    if abs(value) > tr["maxPairGapPct"]:
                        continue  # not a lap of pace (a problem, a crash, no real attempt)
                    out.append((rid, drivers[a], drivers[b], value, min(qa["weight"], qb["weight"]) / (n - 1)))
        return out

    def _race_pairs(self):
        """(race, i, j, value, weight): both classified, i's normal-score advantage over j."""
        groups = {}
        for (rid, did), s in self.starts.items():
            if s["classified"]:
                groups.setdefault((rid, s["team"]), []).append(did)
        out = []
        for (rid, _), drivers in sorted(groups.items()):
            drivers = sorted(drivers)
            n = len(drivers)
            for a in range(n):
                for b in range(a + 1, n):
                    value = self.score[(rid, drivers[a])] - self.score[(rid, drivers[b])]
                    out.append((rid, drivers[a], drivers[b], value, 1.0 / (n - 1)))
        return out

    def year_of(self, rid):
        return self.races[rid]["year"]

    def fold_of(self, rid, folds):
        return self.index_of_race[rid] % folds


# ------------------------------------------------------------------------------------------- the fit


def prior_precision(data, s0, rw, max_gap):
    """Precision of the prior over every driver-season: first season N(0, s0²), random walk N(0, rw²·Δ)."""
    n = len(data.ds)
    Q = np.zeros((n, n))
    by_driver = {}
    for did, year in data.ds:
        by_driver.setdefault(did, []).append(year)
    for did, years in by_driver.items():
        years.sort()
        first = data.idx[(did, years[0])]
        Q[first, first] += 1.0 / s0 ** 2
        for a, b in zip(years, years[1:]):
            i, j = data.idx[(did, a)], data.idx[(did, b)]
            gap = b - a
            if gap > max_gap:
                # A long break: a fresh start around the field, not a walk.
                Q[j, j] += 1.0 / s0 ** 2
                continue
            p = 1.0 / (rw ** 2 * gap)
            Q[i, i] += p
            Q[j, j] += p
            Q[i, j] -= p
            Q[j, i] -= p
    return Q


def pair_arrays(data, pairs):
    if not pairs:
        return np.zeros(0, int), np.zeros(0, int), np.zeros(0), np.zeros(0)
    i = np.array([data.idx[(p[1], data.year_of(p[0]))] for p in pairs])
    j = np.array([data.idx[(p[2], data.year_of(p[0]))] for p in pairs])
    y = np.array([p[3] for p in pairs])
    w = np.array([p[4] for p in pairs])
    return i, j, y, w


def fit_effects(data, pairs, Q, cfg, want_sd=False):
    """Posterior mean (and sd) of the driver-season effects under the Huber-weighted Gaussian model."""
    tr = cfg["training"]
    n = len(data.ds)
    i, j, y, w = pair_arrays(data, pairs)
    hub = np.ones_like(y)
    sigma = 1.4826 * float(np.median(np.abs(y - np.median(y)))) if len(y) else 1.0
    sigma = max(sigma, 1e-3)
    beta = np.zeros(n)
    for _ in range(tr["irlsIterations"]):
        ww = w * hub / sigma ** 2
        A = np.zeros(n * n)
        np.add.at(A, i * n + i, ww)
        np.add.at(A, j * n + j, ww)
        np.add.at(A, i * n + j, -ww)
        np.add.at(A, j * n + i, -ww)
        A = A.reshape(n, n) + Q
        b = np.zeros(n)
        np.add.at(b, i, ww * y)
        np.add.at(b, j, -ww * y)
        factor = cho_factor(A, lower=True, check_finite=False)
        beta = cho_solve(factor, b, check_finite=False)
        r = y - (beta[i] - beta[j])
        sigma = max(1e-3, 1.4826 * float(np.median(np.abs(r))))
        k = tr["huberK"] * sigma
        hub = np.minimum(1.0, k / np.maximum(np.abs(r), 1e-12))
    cov = cho_solve(factor, np.eye(n), check_finite=False) if want_sd else None
    return beta, cov, sigma


def huber_loss(r, k):
    a = np.abs(r)
    return np.where(a <= k, 0.5 * a ** 2, k * (a - 0.5 * k))


def select_hyper(data, pairs, grid, cfg, label):
    """s0 and rw with the least Huber loss on the races of fold 0, trained on the others."""
    tr = cfg["training"]
    folds = tr["folds"]
    train = [p for p in pairs if data.fold_of(p[0], folds) != 0]
    test = [p for p in pairs if data.fold_of(p[0], folds) == 0]
    ti, tj, ty, tw = pair_arrays(data, test)
    table = []
    for s0 in grid["s0"]:
        for rw in grid["rw"]:
            Q = prior_precision(data, s0, rw, tr["maxYearGap"])
            beta, _, sigma = fit_effects(data, train, Q, cfg)
            r = ty - (beta[ti] - beta[tj])
            per = huber_loss(r, tr["huberK"] * sigma)
            loss = float(np.sum(tw * per) / np.sum(tw))
            se = float(np.sqrt(np.sum(tw * (per - loss) ** 2) / np.sum(tw) / len(per)))
            table.append({"s0": s0, "rw": rw, "loss": round(loss, 5), "se": round(se, 5)})
    best = min(table, key=lambda t: t["loss"])
    # One-standard-error rule: the most regularised prior (smallest rw, then s0) within one SE of the best,
    # so seasons stay tied together and rookies shrink unless the held-out races say otherwise.
    pick = next(t for t in sorted(table, key=lambda t: (t["rw"], t["s0"])) if t["loss"] <= best["loss"] + best["se"])
    print(f"  {label}: s0={pick['s0']} rw={pick['rw']} (held-out Huber loss {pick['loss']:.4f}; best {best['loss']:.4f} "
          f"± {best['se']:.4f} at s0={best['s0']} rw={best['rw']})")
    return {"s0": pick["s0"], "rw": pick["rw"], "loss": pick["loss"], "best": best, "grid": table}


# ------------------------------------------------------------------------------------ season features


def centred(data, beta, races, cov=None):
    """Effects centred on each season's field (mean over the drivers who started, weighted by starts), and,
    with the posterior covariance, the sd of each centred effect (the field's common level cancels out)."""
    starts = {}
    for (rid, did) in data.starts:
        if rid in races:
            key = (did, data.year_of(rid))
            starts[key] = starts.get(key, 0) + 1
    weights = {}
    for (did, year), n in starts.items():
        weights.setdefault(year, []).append((data.idx[(did, year)], n))
    out = np.array(beta, dtype=float)
    sd = np.zeros(len(beta)) if cov is not None else None
    for year, items in weights.items():
        idx = np.array([k for k, _ in items])
        w = np.array([n for _, n in items], dtype=float)
        w /= w.sum()
        mean = float(beta[idx] @ w)
        members = [k for k, (did, y) in enumerate(data.ds) if y == year]
        out[members] -= mean
        if cov is not None:
            cw = cov[:, idx] @ w
            wcw = float(w @ cw[idx])
            for k in members:
                sd[k] = math.sqrt(max(0.0, cov[k, k] - 2 * cw[k] + wcw))
    return out, starts, sd


def dnf_rates(data, races, prior):
    """Driver-caused retirements per start, shrunk to the season's rate (positive = more reliable driver)."""
    counts = {}
    season = {}
    for (rid, did), s in data.starts.items():
        if rid not in races:
            continue
        year = data.year_of(rid)
        c = counts.setdefault((did, year), [0, 0])
        c[0] += 1
        c[1] += int(s["driverDnf"])
        t = season.setdefault(year, [0, 0])
        t[0] += 1
        t[1] += int(s["driverDnf"])
    out = np.zeros(len(data.ds))
    for k, key in enumerate(data.ds):
        year = key[1]
        base = season[year][1] / season[year][0] if year in season and season[year][0] else 0.05
        st, dnf = counts.get(key, (0, 0))
        out[k] = -((dnf + prior * base) / (st + prior) - base) * 10  # per ten starts
    return out


def car_effects(data, dq, races, cfg):
    """Each team's car with an average driver: gap (% of the lap) to the best car, median over the season."""
    tr = cfg["training"]
    per_race = {}
    for (rid, did), q in data.quali.items():
        if rid not in races or rid not in data.pole:
            continue
        gap = 100.0 * math.log(q["best"] / data.pole[rid])
        if gap > tr["carMaxGapPct"]:
            continue
        car = gap + dq[data.idx[(did, data.year_of(rid))]]
        per_race.setdefault(rid, {}).setdefault(q["team"], []).append(car)
    season = {}
    for rid, teams in per_race.items():
        cars = {t: sum(v) / len(v) for t, v in teams.items()}
        best = min(cars.values())
        for t, v in cars.items():
            season.setdefault((t, data.year_of(rid)), []).append(v - best)
    return {k: statistics.median(v) for k, v in season.items()}


def strength_of(gap, scale, cs):
    """The Breakdown's top-sensitive strength: exp(−gap/scale), a smaller scale near the top (F1Hub idea)."""
    scale = scale if scale and scale > 0 else cs["defaultScalePct"]
    top = max(cs["minScalePct"], scale * cs["topShare"])
    s_top, s_base = math.exp(-gap / top), math.exp(-gap / scale)
    w = _clamp((gap - cs["kneePct"]) / cs["blendPct"], 0, 1) if cs["blendPct"] > 0 else float(gap > cs["kneePct"])
    w = w * w * (3 - 2 * w)
    return _clamp((1 - w) * s_top + w * s_base, 0, 1)


def car_strengths(cars, cs):
    by_year = {}
    for (team, year), gap in cars.items():
        by_year.setdefault(year, []).append(gap)
    scale = {}
    for year, gaps in by_year.items():
        gaps = sorted(gaps)
        scale[year] = gaps[int(math.floor((len(gaps) - 1) * 0.9))] if gaps else None
    return {k: strength_of(g, scale[k[1]], cs) for k, g in cars.items()}


# ---------------------------------------------------------------------------- Breakdown (baseline)


def breakdown(data, races, con_rank):
    """F1Hub's Performance Breakdown index, recomputed per driver-season from the races given (baseline)."""
    def clamp01(x):
        return _clamp(x, 0.0, 1.0)

    seasons = sorted({data.year_of(r) for r in races})
    # Team gap per race: qualifying (team mean gap to pole, s) and race (team mean gap per lap on the lead lap, s).
    tq, trc = {}, {}
    for (rid, did), q in data.quali.items():
        if rid in races and rid in data.pole:
            tq.setdefault((q["team"], data.year_of(rid)), {}).setdefault(rid, []).append((q["best"] - data.pole[rid]) / 1000.0)
    for (rid, did), s in data.starts.items():
        if rid in races and s["classified"] and s["gapMs"] is not None and s["laps"]:
            trc.setdefault((s["team"], data.year_of(rid)), {}).setdefault(rid, []).append(s["gapMs"] / 1000.0 / s["laps"])
    team_gap = {}
    for key in set(tq) | set(trc):
        q = [sum(v) / len(v) for v in tq.get(key, {}).values()]
        rc = [sum(v) / len(v) for v in trc.get(key, {}).values()]
        qa = sum(q) / len(q) if q else None
        ra = sum(rc) / len(rc) if rc else None
        if qa is not None and ra is not None and key[1] < 2025:
            team_gap[key] = 0.5 * qa + 0.5 * ra
        else:
            team_gap[key] = qa if qa is not None else ra
    strength = {}
    for year in seasons:
        keys = [k for k in team_gap if k[1] == year and team_gap[k] is not None]
        if not keys:
            continue
        lo = min(team_gap[k] for k in keys)
        gaps = sorted(team_gap[k] - lo for k in keys)
        scale = gaps[int(math.floor((len(gaps) - 1) * 0.9))] or 0.45
        for k in keys:
            g = max(0.0, team_gap[k] - lo)
            top = max(0.18, scale * 0.6)
            w = _clamp((g - 1.0) / 0.35, 0, 1)
            w = w * w * (3 - 2 * w)
            strength[k] = clamp01((1 - w) * math.exp(-g / top) + w * math.exp(-g / scale))

    # Per driver-season tallies.
    per = {}
    for (rid, did), s in data.starts.items():
        if rid not in races:
            continue
        year = data.year_of(rid)
        p = per.setdefault((did, year), {"team": {}, "pos": [], "rc": 0, "fin": 0, "pod": 0, "tb": 0, "tw": 0, "mate": [], "tmGap": []})
        p["team"][s["team"]] = p["team"].get(s["team"], 0) + 1
        p["rc"] += 1
        if s["classified"]:
            p["fin"] += 1
            p["pos"].append(s["pos"])
            if s["pos"] <= 3:
                p["pod"] += 1
    team_pod = {}
    for (rid, did), s in data.starts.items():
        if rid in races and s["classified"] and s["pos"] <= 3:
            key = (s["team"], data.year_of(rid))
            team_pod[key] = team_pod.get(key, 0) + 1
    grid_sizes = {}
    for rid in races:
        grid_sizes.setdefault(data.year_of(rid), []).append(len(data.field.get(rid, [])))
    for (rid, a, b, v, w) in data.race_pairs:
        if rid not in races:
            continue
        year = data.year_of(rid)
        for me, other, sign in ((a, b, 1), (b, a, -1)):
            p = per.get((me, year))
            if p is None:
                continue
            p["tb"] += 1
            p["tw"] += int(sign * v > 0)
            p["mate"].append(data.starts[(rid, other)]["pos"])
    for (rid, a, b, v, w) in data.quali_pairs:
        if rid not in races or rid not in data.pole:
            continue
        year = data.year_of(rid)
        pole_s = data.pole[rid] / 1000.0
        for me, sign in ((a, 1), (b, -1)):
            p = per.get((me, year))
            if p is not None:
                p["tmGap"].append(-sign * v / 100.0 * pole_s)  # seconds, negative = faster

    out = {}
    for (did, year), p in per.items():
        team = max(p["team"].items(), key=lambda kv: kv[1])[0]
        grid = statistics.mean(grid_sizes.get(year, [20]))
        grid = grid if grid >= 10 else 20
        avg_pos = statistics.mean(p["pos"]) if p["pos"] else grid
        pos_score = clamp01(((grid + 1) - avg_pos) / grid)
        st = strength.get((team, year), 0.5)
        expected = clamp01(0.08 + 0.84 * st ** 1.25)
        tm_score = clamp01(p["tw"] / p["tb"]) if p["tb"] else 0.5
        gap_s = statistics.mean(p["tmGap"]) if p["tmGap"] else float("nan")
        pace_tm = 0.5 if math.isnan(gap_s) else clamp01(0.5 + 0.5 * math.tanh(-gap_s / 0.08))
        loss = 0.0
        pos_pen = pos_score
        if tm_score < 0.5:
            loss = clamp01((0.5 - tm_score) / 0.5)
            penalty = 0.30 * loss ** 1.30
            pace_loss = clamp01((0.5 - pace_tm) / 0.5) if pace_tm < 0.5 else 0.0
            penalty *= 0.80 + 0.40 * pace_loss
            pos_pen = clamp01(pos_score - penalty)
        residual = pos_pen - expected
        residual_score = clamp01(0.5 + 1.25 * residual)
        std = statistics.pstdev(p["pos"]) if len(p["pos"]) > 1 else 6.0
        base_cons = clamp01(math.exp(-std / 3.5))
        rank = con_rank.get((team, year))
        if rank:
            worst = max(2, 2 * rank)
            expect = 1.0 if avg_pos <= worst else clamp01(math.exp(-(avg_pos - worst) / 2.0))
            cons = clamp01(0.6 * base_cons + 0.4 * expect)
        else:
            cons = base_cons
        podium_share = clamp01(p["pod"] / team_pod[(team, year)]) if team_pod.get((team, year)) else 0.0
        finish_rate = clamp01(p["fin"] / p["rc"]) if p["rc"] else 0.8
        tm_res = 0.0
        mates = [m for m in p["mate"] if m is not None]
        if mates:
            r = int(round((statistics.mean(mates) + 1) / 2))
            r = max(1, min(10, r))
            exp_avg = min(grid, max(2, 2 * r))
            tm_res = clamp01(0.5 + 1.8 * (pos_score - clamp01(((grid + 1) - exp_avg) / grid)))
        w_pace = 0.22
        idx = (0.32 * residual_score + w_pace * pace_tm + 0.18 * tm_score ** 0.70 + 0.13 * cons + 0.05 * podium_share
               + 0.05 * finish_rate + 0.05 * tm_res) / (0.32 + w_pace + 0.18 + 0.13 + 0.05 + 0.05 + 0.05)
        idx = clamp01(clamp01(idx) * clamp01(1 - 0.35 * loss ** 1.15))
        out[(did, year)] = {
            "index": idx, "teamStrength": st, "expected": expected, "residual": residual, "paceVsTeammate": pace_tm,
            "tmScore": tm_score, "tmBattles": [p["tw"], p["tb"]], "consistency": cons, "finishRate": finish_rate,
            "podiumShare": podium_share, "gapToTeammateSec": None if math.isnan(gap_s) else gap_s, "team": team,
        }
    return out


def teammate_gap_baseline(data, races):
    """The game's current driver signal (pack v1-qualifying-gap): median qualifying gap to the team-mate, %."""
    gaps = {}
    for (rid, a, b, v, w) in data.quali_pairs:
        if rid in races:
            year = data.year_of(rid)
            gaps.setdefault((a, year), []).append(v)
            gaps.setdefault((b, year), []).append(-v)
    return {k: statistics.median(v) for k, v in gaps.items()}


# --------------------------------------------------------------------------------- stack (logistic)


def logistic_fit(X, y, l2):
    w = np.zeros(X.shape[1])
    for _ in range(50):
        p = 1 / (1 + np.exp(-X @ w))
        g = X.T @ (p - y) + l2 * w
        H = (X * (p * (1 - p))[:, None]).T @ X + l2 * np.eye(X.shape[1])
        step = np.linalg.solve(H, g)
        w -= step
        if np.max(np.abs(step)) < 1e-10:
            break
    return w


def duels(data, races):
    """Held-out duels: (race, i, j, kind, i won). Race duels also count a driver-caused retirement as a loss."""
    out = []
    for (rid, a, b, v, w) in data.quali_pairs:
        if rid in races and v != 0:
            out.append((rid, a, b, "quali", int(v > 0)))
    groups = {}
    for (rid, did), s in data.starts.items():
        if rid in races:
            groups.setdefault((rid, s["team"]), []).append(did)
    for (rid, _), drivers in sorted(groups.items()):
        drivers = sorted(drivers)
        for x in range(len(drivers)):
            for z in range(x + 1, len(drivers)):
                sa, sb = data.starts[(rid, drivers[x])], data.starts[(rid, drivers[z])]
                if sa["classified"] and sb["classified"]:
                    won = int(sa["pos"] < sb["pos"])
                elif sa["classified"] and sb["driverDnf"]:
                    won = 1
                elif sb["classified"] and sa["driverDnf"]:
                    won = 0
                else:
                    continue
                out.append((rid, drivers[x], drivers[z], "race", won))
    return out


# ------------------------------------------------------------------------------------------ training


class Model:
    """Stage 1 (qualifying and race effects) and the per-season features, fitted on a set of races."""

    def __init__(self, data, cfg, hyper, races, want_sd=False):
        tr = cfg["training"]
        self.data = data
        qp = [p for p in data.quali_pairs if p[0] in races]
        rp = [p for p in data.race_pairs if p[0] in races]
        Qq = prior_precision(data, hyper["quali"]["s0"], hyper["quali"]["rw"], tr["maxYearGap"])
        Qr = prior_precision(data, hyper["race"]["s0"], hyper["race"]["rw"], tr["maxYearGap"])
        bq, covq, self.sigq = fit_effects(data, qp, Qq, cfg, want_sd)
        br, covr, self.sigr = fit_effects(data, rp, Qr, cfg, want_sd)
        self.q, self.starts, self.sdq = centred(data, bq, races, covq)
        self.r, _, self.sdr = centred(data, br, races, covr)
        self.raw_q = bq
        self.dnf = dnf_rates(data, races, tr["dnf"]["priorStarts"])
        self.features = {"quali": self.q, "race": self.r, "dnf": self.dnf}
        self.cars = car_effects(data, self.q, races, cfg)

    def x(self, did, year, names):
        k = self.data.idx.get((did, year))
        if k is None:
            return np.zeros(len(names))
        return np.array([self.features[n][k] for n in names])


def train_folds(data, cfg, hyper):
    """Out-of-fold: for every fold, the model fitted on the other races and the duels of the fold."""
    tr = cfg["training"]
    folds = tr["folds"]
    con_rank = data.con_rank
    rows = []
    spearman = {"car": [], "model": [], "current": [], "breakdown": []}
    for f in range(folds):
        train = {rid for rid in data.order if data.fold_of(rid, folds) != f}
        test = {rid for rid in data.order if data.fold_of(rid, folds) == f}
        m = Model(data, cfg, hyper, train)
        base = teammate_gap_baseline(data, train)
        bd = breakdown(data, train, con_rank)
        team_best = team_median_best_gap(data, train)
        for (rid, a, b, kind, won) in duels(data, test):
            year = data.year_of(rid)
            rows.append({
                "fold": f, "kind": kind, "won": won, "year": year,
                "xa": m.x(a, year, ["quali", "race", "dnf"]), "xb": m.x(b, year, ["quali", "race", "dnf"]),
                "base": (base.get((a, year)), base.get((b, year))),
                "bd": ((bd.get((a, year)) or {}).get("index"), (bd.get((b, year)) or {}).get("index")),
            })
        # Qualifying order of each held-out race.
        for rid in sorted(test):
            field = data.quali_by_race.get(rid, [])
            if len(field) < 6 or rid not in data.pole:
                continue
            year = data.year_of(rid)
            real = [100 * math.log(q["best"] / data.pole[rid]) for _, q in field]
            car = [m.cars.get((q["team"], year)) for _, q in field]
            if any(c is None for c in car):
                continue
            k = [data.idx[(did, year)] for did, _ in field]
            tb = [team_best.get((q["team"], year), 0.0) for _, q in field]
            pred_model = [c - m.q[kk] for c, kk in zip(car, k)]
            pred_current = [t + max(0.0, -(base.get((did, year)) or 0.0)) for t, (did, _) in zip(tb, field)]
            pred_bd = [t - 0.001 * ((bd.get((did, year)) or {}).get("index") or 0.5) for t, (did, _) in zip(tb, field)]
            for name, pred in (("car", tb), ("model", pred_model), ("current", pred_current), ("breakdown", pred_bd)):
                rho = spearmanr(real, pred).statistic
                if not math.isnan(rho):
                    spearman[name].append(rho)
        print(f"  fold {f + 1}/{folds}")
    return rows, {k: float(np.mean(v)) for k, v in spearman.items()}, {k: len(v) for k, v in spearman.items()}


def team_median_best_gap(data, races):
    best = {}
    for (rid, did), q in data.quali.items():
        if rid in races and rid in data.pole:
            key = (q["team"], data.year_of(rid))
            g = 100 * math.log(q["best"] / data.pole[rid])
            best.setdefault(key, {})
            best[key][rid] = min(best[key].get(rid, 99), g)
    return {k: statistics.median(v.values()) for k, v in best.items()}


def fit_stack(rows, cfg, names_idx):
    X = np.array([r["xa"][names_idx] - r["xb"][names_idx] for r in rows])
    y = np.array([r["won"] for r in rows], dtype=float)
    return logistic_fit(X, y, cfg["training"]["stack"]["l2"])


def evaluate(rows, cfg):
    """Accuracy (and log-loss of the stack) on the held-out duels, stack weights cross-fitted by fold."""
    names = cfg["training"]["stack"]["features"]
    all_names = ["quali", "race", "dnf"]
    idx = [all_names.index(n) for n in names]
    folds = cfg["training"]["folds"]
    for r in rows:
        r["stackP"] = None
    for f in range(folds):
        w = fit_stack([r for r in rows if r["fold"] != f], cfg, idx)
        for r in rows:
            if r["fold"] == f:
                r["stackP"] = float(1 / (1 + math.exp(-float((r["xa"][idx] - r["xb"][idx]) @ w))))

    def acc(rows_, pick):
        score = 0.0
        for r in rows_:
            p = pick(r)
            score += 0.5 if p is None or p == 0.5 else float((p > 0.5) == bool(r["won"]))
        return score / max(1, len(rows_))

    def sign(a, b):
        if a is None or b is None or a == b:
            return None
        return 1.0 if a > b else 0.0

    methods = {
        "model.quali": lambda r: sign(r["xa"][0], r["xb"][0]),
        "model.race": lambda r: sign(r["xa"][1], r["xb"][1]),
        "model.stack": lambda r: r["stackP"],
        "current.teammateIndex": lambda r: sign(r["base"][0], r["base"][1]),
        "breakdown.index": lambda r: sign(r["bd"][0], r["bd"][1]),
    }
    out = {}
    for kind in ("quali", "race"):
        sub = [r for r in rows if r["kind"] == kind]
        out[kind] = {"duels": len(sub), **{k: round(acc(sub, f), 4) for k, f in methods.items()}}
        ll = [-(r["won"] * math.log(max(1e-9, r["stackP"])) + (1 - r["won"]) * math.log(max(1e-9, 1 - r["stackP"]))) for r in sub]
        out[kind]["model.stack.logLoss"] = round(float(np.mean(ll)), 4)
    return out


def forward(data, cfg, hyper):
    """Seasons before a year predict the team-mate duels of that year (rookies: the prior)."""
    tr = cfg["training"]
    out = []
    for year in tr["forwardYears"]:
        if year > tr["years"][1]:
            continue
        train = {rid for rid in data.order if data.year_of(rid) < year}
        test = {rid for rid in data.order if data.year_of(rid) == year}
        m = Model(data, cfg, hyper, train)
        base = teammate_gap_baseline(data, train)
        bd = breakdown(data, train, data.con_rank)

        def last(table, did, getter):
            for back in range(1, tr["maxYearGap"] + 1):
                v = table.get((did, year - back))
                if v is not None:
                    g = getter(v)
                    if g is not None:
                        return g
            return None

        def model_q(did):
            for back in range(1, tr["maxYearGap"] + 1):
                k = data.idx.get((did, year - back))
                if k is not None and (did, year - back) in m.starts:
                    return m.q[k]
            return 0.0  # a rookie: the field

        res = {"year": year}
        for kind in ("quali", "race"):
            sub = [d for d in duels(data, test) if d[3] == kind]
            tallies = {"model": 0.0, "current": 0.0, "breakdown": 0.0}
            for (rid, a, b, _, won) in sub:
                for name, va, vb in (
                    ("model", model_q(a), model_q(b)),
                    ("current", last(base, a, lambda v: v), last(base, b, lambda v: v)),
                    ("breakdown", last(bd, a, lambda v: v["index"]), last(bd, b, lambda v: v["index"])),
                ):
                    if va is None or vb is None or va == vb:
                        tallies[name] += 0.5
                    else:
                        tallies[name] += float((va > vb) == bool(won))
            res[kind] = {"duels": len(sub), **{k: round(v / max(1, len(sub)), 4) for k, v in tallies.items()}}
        out.append(res)
        print(f"  forward {year}: quali {res['quali']}  race {res['race']}")
    return out


def constructor_ranks(con):
    rows = _rows(con, "select year, constructor_id, position_number from season_constructor_standing")
    return {(r["constructor_id"], r["year"]): r["position_number"] for r in rows if r["position_number"]}


# ------------------------------------------------------------------------------------------- outputs


def scale_to(z, block):
    return round(_clamp(block["centre"] + block["perSd"] * z, block["min"], block["max"]), 1)


def tier_of(value, tiers):
    for t in tiers:
        if value >= t["from"]:
            return t["id"]
    return tiers[-1]["id"]


def season_sd(values_by_key, starts, pool, min_starts):
    """Spread of a season-centred value per year, over the driver-seasons within ±pool years (its era)."""
    years = sorted({y for (_, y) in values_by_key})
    out = {}
    for year in years:
        vals = [v for k, v in values_by_key.items() if abs(k[1] - year) <= pool and starts.get(k, 0) >= min_starts]
        out[year] = float(np.std(vals)) if len(vals) > 1 else 1.0
    return out


def standardised(values, starts, pool, min_starts):
    """z of each driver-season against the regular driver-seasons within ±pool years (its era)."""
    out = {}
    for year in sorted({y for (_, y) in values}):
        vals = [v for k, v in values.items() if abs(k[1] - year) <= pool and starts.get(k, 0) >= min_starts]
        mean = float(np.mean(vals)) if vals else 0.0
        sd = float(np.std(vals)) if len(vals) > 1 else 1.0
        for k, v in values.items():
            if k[1] == year:
                out[k] = (v - mean) / (sd or 1.0)
    return out


def season_results(con):
    """{(driver, year): [points on one scale, wins, podiums, poles]}, the champions of the finished seasons and
    the rounds of each season. The current season has no champion until it ends (f1db lists the leader)."""
    tally, rounds = {}, {}
    for r in _rows(con, """select r.year, rr.driver_id, rr.position_number as pos, rr.grid_position_number as grid
                           from race_result rr join race r on r.id = rr.race_id"""):
        tally.setdefault((r["driver_id"], r["year"]), []).append((r["pos"], r["grid"]))
    for r in _rows(con, "select year, count(*) as n from race group by year"):
        rounds[r["year"]] = r["n"]
    last = max(rounds)
    champions = {(r["driver_id"], r["year"]) for r in
                 _rows(con, "select year, driver_id from season_driver_standing where position_number = 1") if r["year"] < last}
    return tally, champions, rounds


def results_scores(con, keys, starts, strength, cfg):
    """RF-STF-03: what the driver achieved, as two raw scores per driver-season.
    - season: points per start (one points scale for every era, so eras compare) minus `carDiscount` of what a car
      of that strength usually scores in its era: winning with the best car counts, but less than without it;
    - record: titles, wins, podiums and poles up to this season, each year back worth `decay` of the next."""
    c = cfg["results"]
    pool, min_starts = cfg["media"]["poolYears"], cfg["media"]["minStarts"]
    tally, champions, rounds = season_results(con)
    pts = c["points"]
    level = {}
    for k in keys:
        points = sum(pts[p - 1] for p, _ in tally.get(k, []) if p and p <= len(pts))
        level[k] = math.sqrt(points / pts[0] / (starts[k] + c["priorStarts"]))
    car = {k: strength.get(k) if strength.get(k) is not None else c["unknownCarStrength"] for k in keys}
    season = {}
    for year in sorted({y for (_, y) in keys}):
        near = [k for k in keys if abs(k[1] - year) <= pool and starts[k] >= min_starts]
        A = np.array([[1.0, car[k], car[k] ** 2] for k in near])
        beta = np.linalg.lstsq(A, np.array([level[k] for k in near]), rcond=None)[0]
        for k in keys:
            if k[1] == year:
                season[k] = level[k] - c["carDiscount"] * float(beta @ np.array([1.0, car[k], car[k] ** 2]))
    record = {}
    w = c["record"]
    for k in keys:
        total = 0.0
        for back in range(w["years"]):
            past = (k[0], k[1] - back)
            rows = tally.get(past)
            if not rows:
                continue
            won = sum(1 for p, _ in rows if p == 1)
            podiums = sum(1 for p, _ in rows if p and p <= 3)
            poles = sum(1 for _, g in rows if g == 1)
            share = (w["wins"] * won + w["podiums"] * podiums + w["poles"] * poles) / rounds[past[1]]
            total += w["decay"] ** back * (w["titles"] * (past in champions) + share)
        record[k] = math.log1p(w["gain"] * total)
    return season, record


def build_outputs(data, cfg, hyper, weights, con_rank, con):
    """The final model on every race: one record per driver-season."""
    allraces = set(data.order)
    m = Model(data, cfg, hyper, allraces, want_sd=True)
    bd = breakdown(data, allraces, con_rank)
    strengths = car_strengths(m.cars, cfg["carStrength"])
    names = cfg["training"]["stack"]["features"]
    all_names = ["quali", "race", "dnf"]
    idx = [all_names.index(n) for n in names]
    keys = [k for k in data.ds if k in m.starts]
    score = {k: float(m.x(k[0], k[1], all_names)[idx] @ weights) for k in keys}
    qval = {k: float(m.q[data.idx[k]]) for k in keys}
    rval = {k: float(m.r[data.idx[k]]) for k in keys}
    pool, min_starts = cfg["media"]["poolYears"], cfg["media"]["minStarts"]
    sd_q = season_sd(qval, m.starts, pool, min_starts)
    sd_r = season_sd(rval, m.starts, pool, min_starts)
    # Median pole lap of each season, for the extraction in seconds.
    poles = {}
    for rid, ms in data.pole.items():
        poles.setdefault(data.year_of(rid), []).append(ms / 1000.0)
    pole_lap = {y: statistics.median(v) for y, v in poles.items()}
    # H2H tallies.
    h2h = {}
    for (rid, a, b, kind, won) in duels(data, allraces):
        year = data.year_of(rid)
        for me, w in ((a, won), (b, 1 - won)):
            t = h2h.setdefault((me, year), {"quali": [0, 0], "race": [0, 0]})
            t[kind][0 if w else 1] += 1
    vs_mate = {}
    for (rid, a, b, v, w) in data.quali_pairs:
        year = data.year_of(rid)
        vs_mate.setdefault((a, year), []).append(v)
        vs_mate.setdefault((b, year), []).append(-v)
    # The media (RF-STF-03): the duels with the team-mate, the season's results over the car and the record.
    team_of = {k: (bd.get(k) or {}).get("team") for k in keys}
    season, record = results_scores(con, keys, m.starts, {k: strengths.get((team_of[k], k[1])) for k in keys}, cfg)
    z_mate, z_season, z_record = (standardised(v, m.starts, pool, min_starts) for v in (score, season, record))
    mix = cfg["results"]["weights"]
    full = cfg["results"]["fullStarts"]
    media_z = standardised({k: mix["teammate"] * z_mate[k] + mix["season"] * z_season[k] * min(1.0, m.starts[k] / full)
                            + mix["record"] * z_record[k] for k in keys}, m.starts, pool, min_starts)
    out = {}
    for k in keys:
        did, year = k
        i = data.idx[k]
        b = bd.get(k, {})
        team = b.get("team")
        media = scale_to(media_z[k], cfg["media"])
        pace = scale_to(qval[k] / sd_q[year], cfg["pace"])
        lap = pole_lap.get(year, 90.0)
        t = h2h.get(k, {"quali": [0, 0], "race": [0, 0]})
        out[k] = {
            "media": media,
            "mediaParts": {"teammate": round(z_mate[k], 2), "season": round(z_season[k], 2), "record": round(z_record[k], 2)},
            "pace": pace,
            "tier": tier_of(media, cfg["tiers"]),
            "extractionPct": round(qval[k], 3),
            "extractionSdPct": round(float(m.sdq[i]), 3),
            "extractionSec": round(qval[k] / 100.0 * lap, 3),
            "racecraft": round(rval[k] / sd_r[year], 2),
            "racecraftSd": round(float(m.sdr[i]) / sd_r[year], 2),
            "driverDnfPer10": round(-float(m.dnf[i]), 3),
            "carGapPct": round(m.cars[(team, year)], 3) if (team, year) in m.cars else None,
            "carStrength": round(strengths[(team, year)], 3) if (team, year) in strengths else None,
            "vsTeammatePct": round(statistics.mean(vs_mate[k]), 3) if k in vs_mate else None,
            "duels": {"quali": {"won": t["quali"][0], "lost": t["quali"][1]}, "race": {"won": t["race"][0], "lost": t["race"][1]}},
            "consistency": round(b["consistency"], 3) if b else None,
            "finishRate": round(b["finishRate"], 3) if b else None,
            "residual": round(b["residual"], 3) if b else None,
            "breakdownIndex": round(b["index"] * 100, 1) if b else None,
            "starts": m.starts.get(k, 0),
        }
    return out, m


# ------------------------------------------------------------------------------------------- entry


_CACHE = {}


def train(con, cfg=None, validate=False):
    """Fit (and optionally validate) the model; {(driverId, year): record}, plus the training summary."""
    cfg = cfg or load_config()
    key = (id(con), validate)
    if key in _CACHE:
        return _CACHE[key]
    t0 = time.time()
    data = Data(con, cfg)
    data.con_rank = constructor_ranks(con)
    print(f"driver_model: {len(data.order)} races, {len(data.ds)} driver-seasons, "
          f"{len(data.quali_pairs)} qualifying duels, {len(data.race_pairs)} race duels")
    hyper = {
        "quali": select_hyper(data, data.quali_pairs, cfg["training"]["quali"], cfg, "qualifying"),
        "race": select_hyper(data, data.race_pairs, cfg["training"]["race"], cfg, "race"),
    }
    rows, spearman, spearman_n = train_folds(data, cfg, hyper)
    names = cfg["training"]["stack"]["features"]
    all_names = ["quali", "race", "dnf"]
    weights = fit_stack(rows, cfg, [all_names.index(n) for n in names])
    print("  stack weights", dict(zip(names, np.round(weights, 4).tolist())))
    summary = {"hyper": hyper, "stackWeights": dict(zip(names, [round(float(w), 4) for w in weights])),
               "data": {"races": len(data.order), "driverSeasons": len(data.ds), "qualiDuels": len(data.quali_pairs),
                        "raceDuels": len(data.race_pairs), "years": cfg["training"]["years"]}}
    if validate:
        summary["outOfFold"] = evaluate(rows, cfg)
        summary["qualiOrderSpearman"] = {k: round(v, 4) for k, v in spearman.items()}
        summary["qualiOrderRaces"] = spearman_n
        summary["forward"] = forward(data, cfg, hyper)
    out, m = build_outputs(data, cfg, hyper, weights, data.con_rank, con)
    summary["noise"] = {"qualiSigmaPct": round(m.sigq, 4), "raceSigma": round(m.sigr, 4)}
    summary["seconds"] = round(time.time() - t0, 1)
    _CACHE[key] = (out, summary)
    return out, summary


def derive(con, years, cfg=None):
    """{year: {driverId: model record}} for the seasons asked for (generate_season_packs.py)."""
    out, _ = train(con, cfg)
    table = {}
    for (did, year), rec in out.items():
        if year in years:
            table.setdefault(year, {})[did] = rec
    return table


def names(con):
    return {r["id"]: r["name"] for r in _rows(con, "select id, name from driver")}


EXAMPLES = [
    ("ayrton-senna", range(1984, 1995)), ("alain-prost", range(1984, 1994)), ("michael-schumacher", range(1991, 2013)),
    ("fernando-alonso", range(2003, 2008)), ("lewis-hamilton", range(2007, 2026)), ("max-verstappen", range(2015, 2027)),
    ("jenson-button", range(2009, 2013)), ("charles-leclerc", range(2019, 2026)), ("nigel-mansell", range(1986, 1993)),
    ("rubens-barrichello", range(2000, 2006)), ("lando-norris", range(2019, 2027)), ("oscar-piastri", range(2023, 2027)),
]


def write_report(summary, out, con, cfg, path=REPORT_DIR):
    os.makedirs(path, exist_ok=True)
    nm = names(con)
    examples = []
    for did, years in EXAMPLES:
        for y in years:
            rec = out.get((did, y))
            if rec:
                examples.append({"driverId": did, "name": nm.get(did, did), "year": y, **{k: rec[k] for k in (
                    "media", "pace", "tier", "extractionPct", "extractionSdPct", "extractionSec", "racecraft", "carStrength",
                    "vsTeammatePct", "duels", "breakdownIndex", "starts")}})
    report = {"method": METHOD, "generatedBy": "overcut/src/main/resources/scripts/driver_model.py --validate", **summary, "examples": examples}
    with open(os.path.join(path, "report.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    oof = summary["outOfFold"]
    lines = [
        "# Modelo de pilotos DRV-ML: método y validación",
        "",
        "Generado por `python overcut/src/main/resources/scripts/driver_model.py --db f1db.db --validate` "
        f"(f1db v2026.20.0; {summary['seconds']} s). Requisitos: RF-STF-02, RF-STF-03, RF-SIM-02, RNF-05, RNF-07, criterio 7.2. "
        "Paquete DRV-ML de `docs/manager/QUALI-DRIVERS.md`; coeficientes en `data/balance/driver-model.json`.",
        "",
        "## Método",
        "",
        "1. **Duelos con el compañero** (mismo coche, mismo GP: el coche y la carrera se cancelan, un efecto fijo equipo×carrera "
        "eliminado por diferencias). Clasificación: hueco en % de vuelta en la sesión común más profunda (Q3, Q2, Q1 o la única), "
        "sin la Q3 con combustible de carrera de 2006-2009 y con peso "
        f"{cfg['training']['raceFuelWeight']} para la vuelta única con combustible de 2003-2005; se descartan huecos > "
        f"{cfg['training']['maxPairGapPct']} %. Carrera: ambos clasificados, diferencia de puntuaciones normales del puesto entre los clasificados.",
        "2. **Efecto piloto-temporada** con previa que une las temporadas de cada piloto: primera temporada N(0, s0²) (el novato "
        "se encoge hacia el campo), paseo aleatorio N(0, rw²·Δaños) entre temporadas (una pausa de más de "
        f"{cfg['training']['maxYearGap']} años vuelve a empezar), pérdida de Huber por IRLS. Mínimos cuadrados regularizados resueltos "
        "exactamente (media y desviación a posteriori). s0 y rw por rejilla con la pérdida en las carreras apartadas.",
        "3. **Coche**: hueco del equipo a la pole + efecto de sus pilotos = coche con un piloto medio; su hueco al mejor coche, "
        "mediana de la temporada, y la fuerza 0-1 con la curva exponencial con codo del Breakdown de F1Hub.",
        "4. **Media**: regresión logística L2 sobre los duelos apartados (clasificación y carrera; en carrera un abandono por "
        "culpa del piloto es derrota) que combina el efecto de clasificación, el de carrera y la tasa de abandonos por culpa propia; "
        "la puntuación (log-odds de ganar a un compañero medio) tipificada es la parte de compañero de la media. La **media** "
        "0-100 suma a esa parte los resultados de la temporada (puntos por salida en una misma escala, menos una parte de lo que "
        "suele puntuar un coche de esa fuerza) y el palmarés reciente (títulos, victorias, podios y poles, con caducidad), con los "
        "pesos de `results.weights`: son una decisión de diseño, no salen del entrenamiento. **Nivel de pilotaje** (pace): solo "
        "el efecto de clasificación en la misma escala. **Extracción**: el efecto de clasificación centrado en el campo de la "
        "temporada, en % de vuelta y en segundos sobre la pole mediana de ese año, con su desviación a posteriori.",
        "",
        f"Datos: {summary['data']['races']} GP ({summary['data']['years'][0]}-{summary['data']['years'][1]}, sin las 500 Millas), "
        f"{summary['data']['driverSeasons']} piloto-temporadas, {summary['data']['qualiDuels']} duelos de clasificación y "
        f"{summary['data']['raceDuels']} de carrera.",
        "",
        "Hiperparámetros elegidos: clasificación s0 = {q[s0]}, rw = {q[rw]} (% de vuelta); carrera s0 = {r[s0]}, rw = {r[rw]}. "
        "Ruido residual: σ = {n[qualiSigmaPct]} % en clasificación, {n[raceSigma]} en carrera. Pesos de la media: {w}.".format(
            q=summary["hyper"]["quali"], r=summary["hyper"]["race"], n=summary["noise"], w=summary["stackWeights"]),
        "",
        "## Validación",
        "",
        f"### Fuera de muestra ({cfg['training']['folds']} pliegues por carrera: cada GP cae en un pliegue; el modelo, las líneas base y los pesos de la media se ajustan sin él)",
        "",
        "Acierto en los duelos con el compañero de las carreras apartadas (empate o sin dato = 0,5):",
        "",
        "| Duelo | N | Modelo: clasificación | Modelo: carrera | Modelo: media (log-loss) | Actual (teammateIndex) | Breakdown F1Hub |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for kind, label in (("quali", "Clasificación"), ("race", "Carrera")):
        o = oof[kind]
        lines.append(f"| {label} | {o['duels']} | {o['model.quali']:.3f} | {o['model.race']:.3f} | {o['model.stack']:.3f} ({o['model.stack.logLoss']:.3f}) | "
                     f"{o['current.teammateIndex']:.3f} | {o['breakdown.index']:.3f} |")
    sp = summary["qualiOrderSpearman"]
    lines += [
        "",
        f"Orden de clasificación de cada GP apartado ({summary['qualiOrderRaces']['model']} GP), Spearman medio con el real: coche solo "
        f"(mediana del mejor hueco del equipo) {sp['car']:.3f}; coche + hueco al compañero (ratings actuales) {sp['current']:.3f}; "
        f"coche + Breakdown (orden dentro del equipo) {sp['breakdown']:.3f}; **modelo** (coche con piloto medio − extracción) {sp['model']:.3f}.",
        "",
        "### Hacia delante (las temporadas anteriores predicen los duelos del año; novatos: la previa)",
        "",
        "| Año | Clasif. N | Modelo | Actual | Breakdown | Carrera N | Modelo | Actual | Breakdown |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for f in summary["forward"]:
        q, r = f["quali"], f["race"]
        lines.append(f"| {f['year']} | {q['duels']} | {q['model']:.3f} | {q['current']:.3f} | {q['breakdown']:.3f} | {r['duels']} | {r['model']:.3f} | {r['current']:.3f} | {r['breakdown']:.3f} |")
    mean = lambda kind, k: statistics.mean(f[kind][k] for f in summary["forward"])  # noqa: E731
    lines += [
        f"| media | | {mean('quali', 'model'):.3f} | {mean('quali', 'current'):.3f} | {mean('quali', 'breakdown'):.3f} | | "
        f"{mean('race', 'model'):.3f} | {mean('race', 'current'):.3f} | {mean('race', 'breakdown'):.3f} |",
        "",
        "## Ejemplos",
        "",
        "Media y nivel en la escala del juego (40-97), extracción en % de vuelta (± desviación a posteriori) y en segundos sobre "
        "la pole mediana del año, carrera en desviaciones del campo, fuerza del coche 0-1, hueco medio al compañero (%; "
        "positivo = más rápido), duelos de clasificación y el índice del Breakdown recalculado.",
        "",
        "| Piloto | Año | Media | Nivel | Extracción % | s | Carrera | Coche | vs compañero % | Duelos Q | Breakdown |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for e in examples:
        d = e["duels"]["quali"]
        lines.append(f"| {e['name']} | {e['year']} | {e['media']} | {e['pace']} | {e['extractionPct']:+.3f} ± {e['extractionSdPct']:.3f} | "
                     f"{e['extractionSec']:+.3f} | {e['racecraft']:+.2f} | {e['carStrength'] if e['carStrength'] is not None else '—'} | "
                     f"{e['vsTeammatePct'] if e['vsTeammatePct'] is not None else '—'} | {d['won']}-{d['lost']} | {e['breakdownIndex']} |")
    lines += [
        "",
        "## Lectura y límites",
        "",
        "- La identificación viene del compañero: entre equipos distintos solo une a los pilotos el paso de uno por varios equipos "
        "y la previa entre temporadas. Un piloto que solo tuvo compañeros flojos (o un único compañero en toda su carrera) se "
        "mide contra ellos; la previa lo encoge hacia el campo cuanto menos muestra tiene.",
        "- f1db no tiene vueltas de carrera: el ritmo de carrera es el puesto final entre clasificados del mismo coche, no el "
        "tiempo por vuelta. La tasa de abandonos por culpa propia sale de los motivos de f1db (accidente, trompo, colisión).",
        "- El Breakdown recalculado no usa la trayectoria del constructor carrera a carrera ni la regla de «sin ritmo en "
        "clasificación antes de 2003» (aquí hay tiempos de clasificación de todos los años); usa la posición final del "
        "constructor de la temporada completa (fuga leve a favor de la línea base).",
        "- Hacia delante el modelo empata con las líneas base (0,600 frente a 0,602 en clasificación): la ventaja está en "
        "describir la temporada (fuera de muestra), no en predecir la siguiente.",
        "",
        "## En el juego y criterio 7.2",
        "",
        "La media es el rating de los pilotos de pack (`packWorld.js`) y la extracción entra en el ritmo (`engine/drivers/model.js`, "
        "`driver-model.json engine`: ratingShare de la parte del rating que da `paceOf` más extractionShare de la extracción, "
        "centrado en el campo). Criterio 7.2 (strict, `validateSeasons.js`): con ratingShare 0,6 y extractionShare 0,5, las 38 "
        "temporadas a 200 ejecuciones dieron **33/38** y Spearman **0,922** (1998 y 2010 cambiaban de campeón). Con el valor "
        "fijado, extractionShare **0,15**, solo se midieron siete temporadas de riesgo (1994, 1997, 1998, 2010, 2012, 2013, 2026; "
        "200 ejecuciones): **6/7** y Spearman **0,945** (1994 sigue con Benetton por delante, como antes). Se proyecta 35/38, "
        "pero **no está confirmado en las 38 temporadas** (la ejecución completa se detuvo por decisión del usuario).",
    ]
    with open(os.path.join(path, "report.md"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(lines) + "\n")
    print(f"wrote {os.path.relpath(path, ROOT)}/report.md")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--db", default=DEFAULT_DB)
    parser.add_argument("--years", type=int, nargs="*", default=[])
    parser.add_argument("--validate", action="store_true", help="out-of-fold and forward validation and the report")
    args = parser.parse_args()
    con = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    cfg = load_config()
    out, summary = train(con, cfg, validate=args.validate)
    if args.validate:
        write_report(summary, out, con, cfg)
    nm = names(con)
    for year in args.years:
        print(year)
        rows = sorted(((d, r) for (d, y), r in out.items() if y == year), key=lambda kv: -kv[1]["media"])
        for did, r in rows:
            print(f"  {nm.get(did, did):28s} media={r['media']:5.1f} pace={r['pace']:5.1f} ext={r['extractionPct']:+.3f}% "
                  f"({r['extractionSec']:+.3f}s ±{r['extractionSdPct']:.3f}) race={r['racecraft']:+.2f} car={r['carStrength']} "
                  f"bd={r['breakdownIndex']} starts={r['starts']}")


if __name__ == "__main__":
    main()
