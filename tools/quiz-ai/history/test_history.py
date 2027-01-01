"""Run with python tools/quiz-ai/history/test_history.py after fetching the pinned DB."""
import io
import json
import tempfile
import unittest
from pathlib import Path

from audit import Evidence, audit
from build import DEFAULT_DB, Corpus, build, database, has_answer, normalized
from standings import gap

DIGEST = "52aa5f8768f75a2ede37fdd45b67073bb339bd7ef9f93345d383c76d494dcad4"


class Quality(unittest.TestCase):
    def test_normalization_and_boundaries(self):
        self.assertEqual(normalized("José-Froilán"), normalized("JOSE Froilan"))
        self.assertTrue(has_answer("¿Terminó en P2, P3 o P4?", "P2"))
        self.assertFalse(has_answer("¿Quién salía en P12?", "P1"))

    def test_margin_absorbs_no_float_error(self):
        self.assertEqual(gap({"points":72}, {"points":71.5}), ("0,5 puntos", "0.5 points"))
        self.assertEqual(gap({"points":98}, {"points":97}), ("1 punto", "1 point"))
        self.assertEqual(gap({"points":12.3}, {"points":11.9}), ("0,4 puntos", "0.4 points"))

    def test_bilingual_candidates_eliminate_duplicates_and_clues(self):
        stream = io.StringIO()
        c = Corpus(stream, 42)
        c.put("1984-season", 1984, "championships", "test", "seasons/1984/driver-standings.yml",
              "Alain Prost", [(0, "Niki Lauda"), (1, "Alain-Prost"), (2, "Elio de Angelis"),
                             (3, "Michele Alboreto"), (4, "Nelson Piquet"), (5, "René Arnoux")],
              ("¿Quién fue segundo?", "Alain Prost, a medio punto."), ("Who trailed Niki Lauda?", "Alain Prost."), {})
        row = json.loads(stream.getvalue())
        self.assertEqual(row["es"]["options"], ["Alain Prost","Elio de Angelis","Michele Alboreto","Nelson Piquet"])
        self.assertEqual(row["en"]["extras"], ["René Arnoux"])


@unittest.skipUnless(DEFAULT_DB.is_file(), "Generate a corpus once to cache the pinned SQLite database")
class PinnedHistory(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.db = database(DEFAULT_DB)
        cls.addClassCleanup(cls.db.close)
        cls.file = Path(directory.name) / "questions.jsonl"
        cls.summary = build(cls.db, cls.file, 42)
        with cls.file.open(encoding="utf-8") as stream:
            cls.rows = {r["id"]:r for r in map(json.loads, stream)}

    def test_end_to_end_and_sources(self):
        manifest = DEFAULT_DB.with_name("f1db-files.json")
        report = audit(self.db, self.file, manifest if manifest.is_file() else None)
        self.assertEqual(report["count"], 30418)
        self.assertEqual(report["sha256"], DIGEST)
        self.assertEqual(report["families"], 69)
        self.assertEqual(report["years"], 77)
        self.assertEqual(self.summary["count"], len(self.rows))

    def test_calendar_and_titles(self):
        cases = {
            "1984-season-driver-runner-up":"Alain Prost",
            "2008-season-driver-runner-up":"Felipe Massa",
            "1985-portugal-maiden-win-ayrton-senna":"Estoril",
            "2003-hungary-maiden-win-fernando-alonso":"Hungaroring",
            "2007-canada-maiden-win-lewis-hamilton":"Montréal",
            "2016-spain-maiden-win-max-verstappen":"Montmeló",
            "2026-bahrain-rotating-host":"Sepang",
        }
        for key, value in cases.items():
            self.assertEqual(self.rows["db-"+key]["es"]["options"][0], value)
        self.assertIn("0,5 puntos",self.rows["db-1984-season-driver-runner-up"]["es"]["question"])

    def test_exceptions(self):
        for key in ["1954-great-britain-fastest-race-lap", "2007-season-constructors-decider",
                    "2016-australia-q2-boundary", "2016-bahrain-q2-boundary", "2021-belgium-last-scorer",
                    "2021-belgium-fastest-race-lap", "2021-great-britain-q2-boundary"]:
            self.assertNotIn("db-" + key, self.rows)
        self.assertEqual(self.summary["families"]["sprint-winner"],30)
        self.assertIn("db-2026-china-q2-boundary",self.rows)

    def test_audit_rejects_relabelled_answer(self):
        item = self.rows["db-2026-china-q2-boundary"]
        copy = json.loads(json.dumps(item))
        for lang in ("es","en"):
            choices = copy[lang]["options"]
            choices[0], choices[1] = choices[1], choices[0]
        with self.assertRaises(ValueError):
            Evidence(self.db).audit(copy)


if __name__ == "__main__":
    unittest.main()
