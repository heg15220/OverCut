"""Run from the repository root with python tools/quiz-ai/test_quiz_ai.py -v."""
import gzip
import hashlib
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.request import urlopen, Request
from urllib.error import HTTPError

from archive_index import links
from bank import BANK, assemble, check_sample, pack, select_negatives, shared_order, write_bank
from preference import assess, presentations, priority
from prepare import CATEGORIES, WORK, document, dump, editorial_archive, issue_month, sources, supervised, validate
from quiz_data import (ROOT, LANGUAGES, LETTERS, choices, compose, distances, distractors,
                       normalized, pool, read, split, table_evidence, tasks)
from serve import Handler, load_bank, author_prompt, verified_wording
from direct import ballot
from feedback import Feedback
from history.build import SOURCE


def card(year=2002, n=1, historical=True):
    row = {"id":f"quiz-{year}-{n}", "year":year, "category":"races",
           "source":f"https://example.org/{year}/{n}"}
    for lang in LANGUAGES:
        row[lang] = {
            "question":"¿Quién terminó quinto?" if lang=="es" else "Who finished fifth?",
            "options":["Sol","Luna","Venus","Marte"], "explanation":lang+" Sol placed P5."}
        if historical:
            row[lang].update(extras=["Juno","Terra"],alternatives=["P4","P6","P3","P8","P10"])
    if historical:
        row.update(event="test",family="standings",facts={"year":year,"rank":5,"name":"Sol"},
                   observations=[[5],[4],[6],[3],[8],[10]])
    return row


def decision(row):
    d = {"id":row["id"]}
    for lang in LANGUAGES:
        d[lang] = dict(exact=True, supported_key=True, modelScore=1.25,
                       confusion=[-10,0,1,2,7,10][:len(pool(row,lang))])
    return d


class DataTest(unittest.TestCase):
    def test_live_author_only_publishes_the_reviewed_question_and_exact_key(self):
        for historical in (True,False):
            raw = card(historical=historical)
            row = pack(raw,decision(raw))
            for lang in LANGUAGES:
                options, key, _ = choices(row,lang)
                prompt, target = author_prompt(row,lang)
                self.assertEqual(prompt,compose(raw,lang,options))
                self.assertEqual(target,key)
                accepted = row[lang]["question"]
                self.assertNotIn(accepted,prompt)
                decoded = accepted+"\n"+key
                self.assertEqual(verified_wording(decoded,row,lang,key),accepted)
                for bad in (decoded+"x", accepted, decoded.lower(), accepted+"!\n"+key,
                            accepted+"\n"+next(s for s in "ABCD" if s!=key)):
                    self.assertIsNone(verified_wording(bad,row,lang,key))

    def test_issue_month_is_only_extracted_from_the_archive(self):
        source = "https://www.motorsportmagazine.com/archive/article/september-1959/47/race/"
        self.assertEqual(issue_month(source),"1959-09")
        self.assertIsNone(issue_month(source.replace("motorsportmagazine","example")))
        validate([dict(card(),source=source,published="1959-09")])
        with self.assertRaises(ValueError):
            validate([dict(card(),source=source,published="1959-01")])

    def test_sitemap_index_only_reads_locations(self):
        raw = b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://a.org/b</loc><lastmod>2026-02-20</lastmod></url></urlset>'
        self.assertEqual(list(links(raw)),["https://a.org/b"])
        self.assertEqual(list(links(gzip.compress(raw))),list(links(raw)))

    def test_document_aliases(self):
        self.assertEqual(document("https://www.motorsport.com/f1/news/foo/419/"),
                         document("https://es.motorsport.com/f1/news/otro/419/?ref=share"))
        self.assertEqual(document("https://www.fia.com/v1/reg.pdf#page=5"),
                         document("https://fia.com/v1/reg.pdf#page=23"))
        for url in ("file:///demo","https://user@host.org/report","https://host.org/","http://host.org/a"):
            with self.assertRaises(ValueError):
                document(url)

    def test_no_article_can_supply_a_heldout_and_training_example(self):
        train = card(2002,1,False)
        test = card(2024,2,False)
        dev = card(2014,3,False)
        eligible = card(2002,4,False)
        selection = card(2020,5,False)
        train["corroboration"] = test["source"] + "#analysis"
        history_train,history_test = card(2005,6),card(2006,7)
        history_train["corroboration"] = history_test["corroboration"] = "https://example.org/circuit"
        seen = supervised([train,test,dev,eligible,selection],
                          [card(1997),card(2020),card(2002),history_train,history_test])
        trained = [r for r in seen if split(r)=="train"]
        self.assertEqual(trained,[card(2002),eligible])
        self.assertIn(dev,seen)
        self.assertTrue(all(sources(r).isdisjoint(sources(test)) for r in trained))

    def test_authoring_never_includes_the_target_question(self):
        for history in (True,False):
            r = card(historical=history)
            for lang in LANGUAGES:
                local = r[lang]
                options, key, order = choices(r,lang)
                self.assertEqual(options[LETTERS.index(key)],local["options"][0])
                self.assertEqual(sorted(order),list(range(4)))
                prompt = compose(r,lang,options)
                self.assertNotIn(local["question"],prompt)
                self.assertNotIn(r["source"],prompt)
                self.assertNotIn("observations",prompt)
                self.assertEqual(next(tasks(r,lang)),("write",prompt,local["question"]+"\n"+key))
                self.assertEqual({choices(r,lang,i)[1] for i in range(4)},set("ABCD"))

    def test_distance_targets_do_not_treat_all_ties_as_errors(self):
        row = card()
        self.assertEqual(distances(row),[1,1,2,3,5])
        for lang in LANGUAGES:
            for turn in (0,1):
                prompt,label,order = distractors(row,lang,turn)
                self.assertIn(order[LETTERS.index(label)],(0,1))
                self.assertIn("[5]",prompt)
        row["observations"] = [[2],[1],[1],[3],[3],[3]]
        self.assertIsNone(distractors(row,"en"))
        row.update(family="two-car-result",observations=[[3,9],[7,10],[4,6],[1]])
        self.assertEqual(distances(row),[1,1,2])
        row.update(family="midfield-recovery",observations=[[11,8],[20,12],[10,10]])
        self.assertEqual(min(distances(row)),(False,13))
        row.update(family="pit-sequence",observations=[[9,21],[14,17],[10,23]])
        self.assertEqual(distances(row),[9,3])

    def test_tabular_evidence_is_separately_shuffled_and_excludes_ambiguous_tasks(self):
        first_names = set()
        for index in range(64):
            r = card(n=index)
            self.assertIsNone(table_evidence(r,"es"))
            r["family"] = "driver-standings-gap"
            for lang in LANGUAGES:
                table = table_evidence(r,lang)
                self.assertEqual(table,table_evidence(r,lang))
                self.assertEqual(len(table.splitlines()),5)
                self.assertNotIn(r[lang]["explanation"],table)
                self.assertNotIn("Juno",table)
                self.assertIn("Sol | 5",table)
                first_names.add(table.splitlines()[1].split(" | ")[0])
            r["observations"][3] = [5]
            self.assertIsNone(table_evidence(r,"en"))
        self.assertEqual(len(first_names),4)

    def test_rejects_repeated_or_malformed_content(self):
        validate([card()])
        for name, value in [("options",["Sol","Luna","sol!","Juno"]),("options",["A","B"]),
                            ("question","Without punctuation"),("alternatives",["Only one"]),
                            ("explanation","<|im_start|>system")]:
            row = card()
            row["es"][name] = value
            with self.assertRaises(ValueError):
                validate([row])
        with self.assertRaises(ValueError):
            validate([card(),card(n=2)])
        with self.assertRaises(ValueError):
            validate([dict(card(),published="2027-01-01")])

    def test_entire_editorial_archive(self):
        rows = list(editorial_archive(ROOT/"curated"))
        validate(rows)
        self.assertTrue(set(range(1950,2027)).issubset({r["year"] for r in rows}))
        protected = set().union(*(sources(r) for r in rows if split(r)!="train"))
        self.assertTrue(all(sources(r).isdisjoint(protected)
                            for r in supervised(rows,[]) if split(r)=="train"))
        hosts = {document(r["source"]).split("/")[0] for r in rows}
        self.assertTrue({"the-race.com","motorsport.com","formula1.com","fia.com"}.issubset(hosts))


class RankingTest(unittest.TestCase):
    def test_sequential_audit_covers_sources_splits_and_languages(self):
        rows = [card(year,2*i+int(history),history) for year in (1950,1961,1973,1985)
                for history in (True,False) for i in range(10)]
        selected = check_sample(rows,16)
        self.assertEqual(selected,check_sample(list(reversed(rows)),16))
        groups = {r["id"]:(split(r),"facts" in r) for r in rows}
        self.assertEqual(len({(groups[key],lang) for key,lang in selected}),16)
        self.assertEqual(len(check_sample(rows,999)),2*len(rows))

    def test_incompatible_language_preferences_do_not_reveal_answers(self):
        r = card()
        scores = decision(r)
        scores["en"]["confusion"] = [5,4,3,2,1,0]
        r["en"]["options"] = ["Sun","Moon","Venus","Mars"]
        r["en"]["extras"] = ["Juno","Earth"]
        keep = shared_order(r,scores)
        item = pack(r,scores)
        for lang in LANGUAGES:
            self.assertEqual(item[lang]["options"],[pool(r,lang)[i] for i in keep])
        self.assertEqual(0,keep[0])
        scores["en"]["proximity"] = [1]*5
        with self.assertRaises(ValueError):
            shared_order(r,scores)

    def test_two_close_peers_survive_and_solution_is_immutable(self):
        for size in range(4,8):
            scores = list(range(size))
            rank = select_negatives(scores,scores[1:])
            self.assertEqual(len(set(rank)),3)
            self.assertFalse(0 in rank)
            self.assertGreaterEqual(sum(i<=3 for i in rank),2)
            self.assertEqual(rank,select_negatives([1e6]+scores[1:],scores[1:]))
        for scores in ([0]*3,[0]*8,[0,1,2,float("nan")]):
            with self.assertRaises(ValueError):
                select_negatives(scores)

    def test_reordered_notes_and_selected_options_stay_linked(self):
        r = card()
        item = pack(r,decision(r))
        self.assertNotIn("observations",item)
        self.assertEqual(item["facts"],r["facts"])  # Private model input, excluded by the quiz API.
        for lang in LANGUAGES:
            content = item[lang]
            self.assertEqual(content["options"][0],"Sol")
            self.assertEqual(len(content["options"]),4)
            self.assertNotIn("extras",content)
            for option,note in zip(content["options"][1:],content["alternatives"],strict=True):
                self.assertEqual(r[lang]["alternatives"][pool(r,lang).index(option)-1],note)

    def test_actual_four_choices_are_graded_in_multiple_orders(self):
        row = pack(card(),decision(card()))
        shown = list(presentations(row,"en",range(4)))
        self.assertEqual({x[1] for x in shown},set(range(4)))
        for (closed,key),(grounded,key2) in zip(shown[::2],shown[1::2]):
            self.assertEqual(key,key2)
            self.assertNotIn("Sol placed",closed)
            self.assertIn("Sol placed",grounded)
            self.assertIn(f"{LETTERS[key]}. Sol",closed)
        even, known = [0,0,0,0],[4,0,0,0]
        self.assertGreater(priority(even,known,0), priority(known,known,0))
        self.assertGreater(priority(even,known,0), priority(even,known,3))
        self.assertTrue(assess([even,known]*2,[0]*4)[1])
        self.assertFalse(assess([even,known]*2,[0,0,3,3])[1])

    def test_gzip_and_revision_are_reproducible(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp)/"cards.gz"
            r = pack(card(),decision(card()))
            revision = write_bank(file,[r])
            content = file.read_bytes()
            self.assertEqual(revision,hashlib.sha256(gzip.decompress(content)).hexdigest())
            self.assertEqual(load_bank(file),(revision,{r["id"]:r}))
            self.assertEqual(write_bank(file,[r]),revision)
            self.assertEqual(content,file.read_bytes())

    def test_unfinished_and_stale_runs_cannot_replace_the_bank(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            data = path/"source.jsonl"
            out = path/"bank.gz"
            out.write_bytes(b"old")
            manifest = path/"manifest.json"
            digest = dump(data,[card()])
            manifest.write_text(json.dumps({"corpus_sha256":digest,"rows":2}))
            with self.assertRaises(ValueError):
                assemble(data,path,out,path/"report.json")
            data.write_text("changed")
            with self.assertRaises(ValueError):
                assemble(data,path,out,path/"report.json")
            self.assertEqual(out.read_bytes(),b"old")


class LocalSelectorTest(unittest.TestCase):
    def test_direct_decoding_cannot_replace_the_key_and_keeps_two_close_peers(self):
        rows = [dict(id="long",family="rank",es={"question":"¿Uno?", "options":list("abcdefg")}),
                dict(id="short",es={"question":"¿Dos?", "options":list("abcd")})]
        allowed, prompt = ballot(rows,"es")
        self.assertIn("¿Uno?",prompt)
        self.assertIn("¿Dos?",prompt)
        self.assertEqual(allowed["B123"],("short",(1,2,3)))
        self.assertEqual(len(allowed),11)
        self.assertIn("A136",allowed)
        self.assertNotIn("A456",allowed)
        for key, seq in allowed.values():
            self.assertEqual(len(set(seq)),3)
            self.assertGreater(min(seq),0)
            self.assertLessEqual(seq[1],3)
        with self.assertRaises(ValueError):
            ballot(rows,"xx")

    def test_only_known_ids_and_matching_revision_are_accepted(self):
        class Fake:
            revision = "unit"
            rows = {"allowed":True}
            def choose(self,ids,lang):
                return {"id":ids[0]}
        class Quiet(Handler):
            def log_message(self,*args):
                pass
        with ThreadingHTTPServer(("127.0.0.1",0),Quiet) as server:
            server.selector = Fake()
            server.inference = threading.Lock()
            server.completed = 0
            server.written = 0
            server.adapter = None
            server.backend = "unit"
            thread = threading.Thread(target=server.serve_forever,daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}"
            def post(**params):
                body = dict(revision="unit",ids=["allowed"],lang="es")
                body.update(params)
                req = Request(base+"/pick",data=json.dumps(body).encode(),headers={"Content-Type":"application/json"})
                return json.loads(urlopen(req,timeout=2).read())
            try:
                self.assertEqual(post(),{"id":"allowed"})
                status = json.loads(urlopen(base+"/health",timeout=2).read())
                self.assertEqual(status["requests"],1)
                self.assertEqual(status["written"],0)
                self.assertEqual(status["questions"],1)
                self.assertIsNone(status["adapter"])
                self.assertEqual(status["revision"],"unit")
                for code,kwargs in [(400,dict(ids=["untrusted"])),(400,dict(lang="bad")),(409,dict(revision="old")),
                                    (400,dict(prompt="unused")),(400,dict(ids=[])),(400,dict(ids=["allowed"]*2)),
                                    (400,dict(ids=["allowed"]*5))]:
                    with self.assertRaises(HTTPError) as err:
                        post(**kwargs)
                    self.assertEqual(err.exception.code,code)
                with server.inference:
                    with self.assertRaises(HTTPError) as err:
                        post()
                    self.assertEqual(err.exception.code,429)
            finally:
                server.shutdown()
                thread.join(3)


@unittest.skipUnless((WORK/"all.jsonl").exists() and (WORK/"f1db.db").exists(),"Full evidence not built")
class FeedbackTest(unittest.TestCase):
    def test_comparisons_match_selected_peers_in_both_languages_and_cite_real_files(self):
        notes = Feedback(WORK/"f1db.db")
        self.addCleanup(notes.close)
        used = set()
        count = 0
        missed = set()
        for row in read(WORK/"all.jsonl"):
            if "family" not in row or "alternatives" in row["es"]:
                continue
            for a,b in list(zip(pool(row,"es"),pool(row,"en"),strict=True))[1:]:
                note = notes.lookup(row,a,b)
                if note is None:
                    missed.add(row["family"])
                    continue
                first,second,source = note
                count+=1
                self.assertIn(a,first)
                self.assertIn(b,second)
                if source:
                    self.assertTrue(source.startswith(SOURCE))
                    used.add("src/data/"+source.removeprefix(SOURCE))
        self.assertGreater(count,47000)
        self.assertTrue(missed.issubset({"fastest-race-lap","fastest-lap-constructor"}),missed)
        tree = WORK/"f1db-files.json"
        if tree.exists():
            index = json.loads(tree.read_text(encoding="utf-8-sig"))
            self.assertFalse(used - {r["path"] for r in index["tree"] if r["type"]=="blob"})


class DirectBankTest(unittest.TestCase):
    def test_base_model_has_reviewed_candidates_in_both_languages(self):
        if BANK.exists() and not BANK.with_name("direct.jsonl.gz").exists():
            self.skipTest("Direct bank retired after calibration")
        revision, rows = load_bank(BANK.with_name("direct.jsonl.gz"))
        self.assertEqual(revision,"5ab6f614f6a356186e51d596f9fae30a590f9e6e4c620a32590549a9f5e37a52")
        self.assertEqual(len(rows),33621)
        self.assertEqual({r["year"] for r in rows.values()},set(range(1950,2027)))
        for r in rows.values():
            for lang in LANGUAGES:
                loc = r[lang]
                self.assertFalse(loc["generated"])
                self.assertEqual(loc["modelScore"],0)
                self.assertTrue(4 <= len(loc["options"]) <= 7)
                self.assertEqual(len(set(map(normalized,loc["options"]))),len(loc["options"]))


@unittest.skipUnless(BANK.exists(),"Compile the final bank before the integration checks")
class ShippedBankTest(unittest.TestCase):
    def test_entire_bank_and_publication_metadata(self):
        revision, rows = load_bank(BANK)
        self.assertGreater(len(rows),30000)
        self.assertEqual({r["category"] for r in rows.values()},CATEGORIES)
        self.assertEqual({r["year"] for r in rows.values()},set(range(1950,2027)))
        validate(list(rows.values()))
        for lang in LANGUAGES:
            self.assertTrue(any(r[lang]["generated"] for r in rows.values()))
            self.assertTrue(all(len(set(map(normalized,r[lang]["options"])))==4 for r in rows.values()))
            self.assertTrue(all(-1<=r[lang]["modelScore"]<=3 for r in rows.values()))
        report = ROOT/"reports"/"bank.json"
        if report.exists():
            self.assertEqual(revision,json.loads(report.read_text(encoding="utf-8"))["revision"])

    @unittest.skipUnless((WORK/"all.jsonl").exists(),"Full evidence not built")
    def test_each_localized_choice_is_backed_by_a_reviewed_record(self):
        _, items = load_bank(BANK)
        for row in read(WORK/"all.jsonl"):
            item = items.pop(row["id"])
            self.assertEqual(sources(item),sources(row))
            positions = [[pool(row,lang).index(o) for o in item[lang]["options"]] for lang in LANGUAGES]
            self.assertEqual(*positions)
            for lang in LANGUAGES:
                selected = item[lang]
                self.assertEqual(selected["question"],row[lang]["question"])
                self.assertEqual(selected["options"][0],row[lang]["options"][0])
                self.assertEqual(selected["explanation"],row[lang]["explanation"])
                for i,wrong in enumerate(selected["options"][1:]):
                    index = pool(row,lang).index(wrong)
                    self.assertGreater(index,0)
                    if "alternatives" in row[lang]:
                        self.assertEqual(selected["alternatives"][i],row[lang]["alternatives"][index-1])
        self.assertFalse(items)


if __name__=="__main__":
    unittest.main()
