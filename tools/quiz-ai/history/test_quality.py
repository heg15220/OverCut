"""Regression tests for the editorial pass. Run after fetching the pinned DB."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from build import DEFAULT_DB, build, database
from quality import BIRA, PALMER, Reviewer, pool
from quality_audit import NUMERIC, RAW_SHA256, review_rows

REVIEWED_SHA256 = "7f90f1fc89a4635aa72f81b08c4bcb55ad3ee9075243432bb252f76c1a2925a4"


@unittest.skipUnless(DEFAULT_DB.is_file(), "Generate a corpus once to cache the pinned SQLite database")
class ReviewedHistory(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.db = database(DEFAULT_DB)
        cls.addClassCleanup(cls.db.close)
        cls.raw = Path(directory.name) / "raw.jsonl"
        build(cls.db, cls.raw, 42)
        reviewed = Path(directory.name) / "reviewed.jsonl"
        with reviewed.open("wb") as stream:
            cls.report = review_rows(cls.db, cls.raw, stream)
        cls.reviewed_hash = hashlib.sha256(reviewed.read_bytes()).hexdigest()
        with reviewed.open(encoding="utf-8") as stream:
            cls.rows = {r["id"][3:]: r for r in map(json.loads, stream)}

    def test_hashes_and_audit(self):
        self.assertEqual(hashlib.sha256(self.raw.read_bytes()).hexdigest(), RAW_SHA256)
        self.assertEqual(self.reviewed_hash, REVIEWED_SHA256)
        self.assertEqual(self.report["reviewedSha256"], REVIEWED_SHA256)
        self.assertEqual(len(self.rows), 30234)
        self.assertEqual(self.report["excluded"], 184)
        self.assertEqual(self.report["corrected"], 4524)
        self.assertEqual(len(self.report["byId"]), 4708)
        self.assertEqual(len(self.report["families"]), 69)
        for family, summary in self.report["families"].items():
            self.assertEqual(summary["questions"], summary["firstThreeIncludeNearest"], family)
            if family not in NUMERIC:
                self.assertEqual(summary["questions"], summary["firstNearest"], family)
        self.assertEqual(sum(n * count for n, count in self.report["negatives"].items()), 174613)

    def test_grid_evidence_and_exclusions(self):
        self.assertNotIn("1961-belgium-largest-gain", self.rows)
        for family, key in (("largest-gain", "largestNetGain"), ("midfield-recovery", "gain")):
            row = self.rows["1984-brazil-" + family]
            self.assertEqual(row["source"], PALMER + "starting-grid")
            self.assertEqual((row["facts"]["grid"], row["facts"]["finish"], row["facts"][key]), (26, 8, 18))
            self.assertEqual(pool(row)[0], "Jonathan Palmer")
        self.assertNotIn("Sergio Pérez", pool(self.rows["2023-qatar-midfield-recovery"]))
        self.assertIn("classified", self.rows["1982-monaco-podium-grid"]["en"]["question"])
        self.assertNotIn("1963-season-chassis-supplier-alfa-special", self.rows)
        self.assertNotIn("2006-season-chassis-code-ferrari", self.rows)

    def test_season_specific_circuit_data(self):
        for id_, direction in (("1950-indianapolis", "ANTI_CLOCKWISE"), ("2000-united-states", "CLOCKWISE"),
                               ("1967-south-africa", "CLOCKWISE"), ("1992-south-africa", "ANTI_CLOCKWISE")):
            self.assertEqual(self.rows[id_ + "-layout-profile"]["facts"]["direction"], direction)
        for year, label in ((1963, "Magdalena Mixhuca"), (1986, "Hermanos Rodríguez")):
            item = self.rows[f"{year}-mexico-layout-profile"]
            self.assertEqual(item["facts"]["circuit"], label)
            self.assertEqual(pool(item)[0], label)
            self.assertIn(label, item["en"]["explanation"])

    def test_profiles_and_cohorts(self):
        bira = self.rows["1950-season-birthplace-birabongse-bhanudej"]
        self.assertEqual(bira["facts"]["birthplace"], "Bangkok")
        self.assertEqual(bira["corroboration"], BIRA)
        modena = self.rows["1987-season-birthplace-stefano-modena"]
        self.assertEqual(modena["facts"]["identifyBy"], "birthDateAndFirstStartYear")
        self.assertNotIn("Modena", modena["en"]["question"])
        self.assertNotIn("1950-indianapolis-maiden-win-johnnie-parsons", self.rows)
        self.assertNotIn("1958-season-chassis-supplier-dunn", self.rows)
        self.assertEqual(self.rows["1954-great-britain-maiden-fastest-jean-behra"]["facts"]["tiedDrivers"], 7)

    def test_mixed_fields_and_rebadging(self):
        for year, name, place in ((1967, "Guy Ligier", 8), (1969, "Jean-Pierre Beltoise", 12)):
            row = self.rows[f"{year}-germany-last-scorer"]
            self.assertEqual(pool(row)[0], name)
            self.assertEqual(row["facts"]["lowestScoringPosition"], place)
            self.assertIn("Formula 2", row["en"]["explanation"])
        badge = self.rows["2016-spain-podium-engine"]
        self.assertEqual(badge["facts"]["engineLabel"], "registered")
        self.assertEqual(pool(badge)[0], "TAG Heuer")
        self.assertIn("Renault", badge["es"]["explanation"])

    def test_qualifying_is_not_the_grid(self):
        self.assertTrue(self.rows["1997-europe-qualifying-second"]["facts"]["tiedTimes"])
        self.assertEqual(self.rows["2005-monaco-qualifying-second"]["facts"]["qualifyingFormat"], "AGGREGATE")
        self.assertIn("del viernes", self.rows["2021-sao-paulo-qualifying-second"]["es"]["question"])
        self.assertNotIn("2016-australia-q2-boundary", self.rows)
        self.assertNotIn("2016-bahrain-q2-boundary", self.rows)
        self.assertFalse(self.rows["2026-china-q2-boundary"]["facts"]["enteredQ3"])

    def test_raw_items_are_not_mutated(self):
        reviewer = Reviewer(self.db)
        with self.raw.open(encoding="utf-8") as stream:
            raw = next(item for item in map(json.loads, stream) if item["id"] == "db-1984-brazil-largest-gain")
        before = json.dumps(raw, ensure_ascii=False)
        self.assertEqual(reviewer.review(raw), reviewer.review(raw))
        self.assertEqual(json.dumps(raw, ensure_ascii=False), before)


if __name__ == "__main__":
    unittest.main()
