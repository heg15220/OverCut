"""CPU-only tests for the press split, curriculum and paired evaluation."""
import itertools
import json
from pathlib import Path
import tempfile
import unittest

from evaluation import free_trace, recall_probe, summarize, trace, verify_split
from metrics import answer_key, describe, observation
from prepare import document, eligible, validate
from quiz_data import LANGUAGES, tasks
from review import assess_reviews, fingerprint
from test_quiz_ai import card
from variants import enrich
from quality_report import guess, index_choices, proximity, surface


class PressTest(unittest.TestCase):
    def test_rewrites_are_training_only_and_do_not_change_the_key(self):
        base = card(historical=False)
        addition = dict(id=base["id"],es="¿Quién ocupó el quinto puesto en la carrera?",
                        en="Who came in fifth at the race?",extra_es=["Juno","Terra"],extra_en=["Juno","Terra"])
        probe = dict(id=base["id"],es="¿Quién logró la quinta posición?",en="Who took fifth?")
        with self.assertRaises(ValueError):
            enrich([base],[base],[addition],[probe])
        for year in (1973,1976,1958):
            reserved = card(year,historical=False)
            with self.assertRaises(ValueError):
                enrich([reserved],[reserved],[dict(addition,id=reserved["id"])],[])
        for invalid in [dict(addition,es=base["es"]["question"]), dict(addition,en="Who beat Juno?"),
                        dict(addition,extra_es=["SOL","Terra"]), dict(addition,extra_en=[]),
                        dict(addition,extra_es=["Sol","Venus"]),dict(addition,en="Who beat Marte?")]:
            with self.assertRaises(ValueError):
                enrich([base],[base],[invalid],[])
        with self.assertRaises(ValueError):
            enrich([base],[base],[addition,addition],[])
        self.assertNotIn("rewrite",base["es"])
        report = enrich([base],[base],[addition],[])
        validate([base])
        self.assertEqual(report["additional_wrong_choices"],2)
        for lang in LANGUAGES:
            samples = [s for repeat in range(8) for s in tasks(base,lang,repeat)]
            self.assertEqual(len(samples),26)
            self.assertEqual(len(set(prompt for _,prompt,_ in samples)),26)
            changed = [(k,p,t) for k,p,t in samples if addition[lang] in p]
            self.assertEqual(len(changed),9)
            self.assertEqual(sorted(t for k,p,t in changed if k=="choose"),list("ABCD"))
            for kind,prompt,target in changed:
                if kind=="short":
                    self.assertNotIn("Sol",prompt)
                    self.assertEqual(target,"Sol")
                else:
                    self.assertIn("Terra",prompt)
                    self.assertIn("Juno",prompt)
                    self.assertIn(target+". Sol",prompt)

    def test_an_editorial_dispute_cannot_be_resolved_by_metadata(self):
        item = card(historical=False)
        key = item["id"]
        reviews = {"ed":[dict(id=key,verdict="incorrect",reason="Check the classification.",
                              evidence="https://example.org/news/first")]}
        fixed = dict(id=key,fields=["es.question","en.question"],changed_answer=[],
                     before="previous",after=fingerprint(item))
        for invalid in ([],[dict(fixed,fields=["source"])],[dict(fixed,after="stale")],[fixed,fixed]):
            with self.assertRaises(ValueError):
                assess_reviews({key:item},reviews,invalid)
        self.assertEqual(assess_reviews({key:item},reviews,[fixed])["unresolved"],0)

    def test_isolate_cms_aliases_and_all_secondary_citations(self):
        cid = "2MgJsNRazBTqQdZdoVuWZM"
        urls = ["https://www.formula1.com/en/latest/article/unlucky-for-some."+cid,
                "https://www.formula1.com/en/latest/article/unlucky%20for%20some."+cid,
                "https://formula1.com/en/latest/article.other."+cid+".html",
                "https://formula1.com/en/latest/article/other."+cid+"."+cid]
        self.assertEqual(len(set(map(document,urls))),1)
        self.assertNotEqual(document(urls[0]),document(urls[0].replace(cid,cid.lower())))
        test = dict(card(2024),source=urls[0])
        selection = dict(card(2020),source=urls[1])
        dev = dict(card(1993),corroboration=urls[2])
        train = dict(card(2025),source=urls[3])
        safe = card(2005)
        for ordered in itertools.permutations([test,selection,dev,train]):
            self.assertEqual(eligible(list(ordered)+[safe]),[test,safe])
        with self.assertRaises(ValueError):
            verify_split([train],[test,train])
        with self.assertRaises(ValueError):
            verify_split([dev],[test,dev])
        self.assertEqual(verify_split([safe],[test,safe])["shared_documents"],0)

    def test_full_press_curriculum_balances_every_letter(self):
        row = card(historical=False)
        for lang in LANGUAGES:
            samples = [s for repeat in range(8) for s in tasks(row,lang,repeat)]
            self.assertEqual(len(samples),17)
            self.assertEqual(len(set(prompt for _,prompt,_ in samples)),17)
            for task in ("read","choose","write"):
                keys = [t[-1] for kind,_,t in samples if kind==task]
                self.assertEqual(sorted(keys),list("ABCD"))
            for task,prompt,target in samples:
                if task=="short":
                    self.assertNotIn("Sol",prompt)
                    self.assertNotIn("Marte",prompt)
                    self.assertEqual(target,"Sol")
                if task=="choose":
                    self.assertNotIn("placed",prompt)
                    self.assertIn(target+". Sol",prompt)
                if task=="read":
                    self.assertIn("placed",prompt)
                    self.assertIn(target+". Sol",prompt)
        with self.assertRaises(ValueError):
            list(tasks(row,"es",8))

    def test_probe_must_be_unknown_wording_of_known_fact(self):
        row = card(historical=False)
        test = dict(id=row["id"],es="¿Quién ocupó el puesto número cinco?",en="Who took fifth place?")
        probe = recall_probe([row],[test])[0]
        self.assertEqual(probe["id"],"probe-"+row["id"])
        self.assertEqual(probe["es"]["options"],row["es"]["options"])
        for bad in ([test,test], [dict(test,id="unknown")], [dict(test,en=row["en"]["question"])],
                    [dict(test,es="¿Terminó Sol en quinta posición?")]):
            with self.assertRaises(ValueError):
                recall_probe([row],bad)
        with self.assertRaises(ValueError):
            recall_probe([dict(row,year=2024)],[test])


class ScoreTest(unittest.TestCase):
    def test_surface_clues_are_measured_against_random_ties(self):
        self.assertEqual(guess([3,3,3,3]),.25)
        self.assertEqual(guess([3,3,1,1]),.5)
        self.assertEqual(guess([3,3,1,1],False),0)
        row = card()
        self.assertEqual(index_choices(row,row),[0,1,2])
        self.assertEqual(proximity(row,[0,1,2])["near_choices"],3)
        with self.assertRaises(ValueError):
            proximity(row,[1,3,4])
        with self.assertRaises(ValueError):
            surface(dict(row["es"],question="¿Venció SOL o Luna?"))
        with self.assertRaises(ValueError):
            index_choices(row,dict(row,en=dict(row["en"],options=["Sol","Venus","Luna","Marte"])))

    def test_consistent_predictions_and_slot_bias_are_different(self):
        rotations = [0,1,2,3]
        biased,perfect = [],[]
        for k in rotations:
            i = (3-k)%4
            biased.append(observation([1,0,0,0],i,k))
            perfect.append(observation([int(pos==i) for pos in rotations],i,k))
        r = describe(perfect,rotations)
        self.assertEqual((r["accuracy"],r["all_correct"],r["same_choice"]),(1,1,1))
        self.assertEqual(r["chosen_slots"],[1]*4)
        r = describe(biased,rotations)
        self.assertEqual((r["accuracy"],r["all_correct"],r["same_choice"]),(0.25,0,0))
        self.assertEqual(r["chosen_slots"],[4,0,0,0])
        self.assertEqual(describe([perfect[0],perfect[2]],[0,2])["questions"],1)
        with self.assertRaises(ValueError):
            describe(perfect[:3],rotations)
        with self.assertRaises(ValueError):
            observation([0,float("nan"),1,0],0,0)
        out = summarize([(1,4),(3,2),(4,4)],4)
        self.assertEqual((out["better"],out["equal"],out["worse"]),(1,1,1))
        self.assertAlmostEqual(out["delta_pp"],16.667)

    def test_detects_missing_or_inconsistent_scores(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"scores.json"
            rotations = [0,1,2,3]
            data = [["uid","closed_es",k,(-k)%4,[0,0,0,1]] for k in rotations]
            scores = [observation(t[-1],t[-2],t[2]) for t in data]
            report = dict(rotations=rotations,ids=["uid"],
                          results=[dict(measures={"closed_es":describe(scores,rotations)})])
            path.write_text(json.dumps(data))
            self.assertEqual(trace(path,report),{("uid","closed_es"):1})
            for bad in (data+data[:1],data[1:],data[:-1]+[["uid","closed_es",3,1,[0,1,0,0]]]):
                path.write_text(json.dumps(bad))
                with self.assertRaises(ValueError):
                    trace(path,report)

    def test_free_answer_preserves_sign_digits_and_units(self):
        self.assertEqual(answer_key("  Räikkönen. "),answer_key("Raikkonen"))
        self.assertNotEqual(answer_key("10 kg"),answer_key("10 g"))
        self.assertNotEqual(answer_key("10.2"),answer_key("102"))
        self.assertNotEqual(answer_key("-2"),answer_key("+2"))
        self.assertNotEqual(answer_key("Pérez"),answer_key("Sergio Pérez"))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"free.json"
            r = card(historical=False)
            d = [[r["id"],lang,"sol","Sol",True] for lang in LANGUAGES]
            scores = {lang:dict(n=1,hits=1,accuracy=1) for lang in LANGUAGES}
            report = dict(results=[dict(free_recall=scores)])
            path.write_text(json.dumps(d))
            self.assertEqual(sum(free_trace(path,[r],report).values()),2)
            d[0][2]="Luna"
            path.write_text(json.dumps(d))
            with self.assertRaises(ValueError):
                free_trace(path,[r],report)


if __name__=="__main__":
    unittest.main()
