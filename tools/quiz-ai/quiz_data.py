"""Reproducible splits and prompts shared by the benchmark, SFT and the quiz."""

import hashlib
import json
import random
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LETTERS = "ABCDEFG"
LANGUAGES = ("es", "en")
MODEL_YEARS = {1961, 1976, 1998, 2009, 2020}
DEV_YEARS = {1973, 1993, 2014}
TEST_YEARS = {1958, 1969, 1985, 1997, 2006, 2018, 2024}


def split(row):
    # Both languages and all questions from an event stay together.
    year = row["year"]
    if year in TEST_YEARS:
        return "test"
    if year in MODEL_YEARS:
        return "selection"
    if year in DEV_YEARS:
        return "dev"
    return "train"


def stable(key):
    return int(hashlib.sha256(key.encode()).hexdigest()[:16], 16)


def normalized(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.casefold()) if c.isalnum())


def read(path):
    with open(path, encoding="utf-8-sig") as file:
        for line in file:
            if line.strip():
                yield json.loads(line)


def pool(row, lang):
    local = row[lang]
    return local["options"] + local.get("extras", [])


def choices(row, lang, rotation=0, extras=False):
    options = pool(row, lang) if extras else row[lang]["options"]
    order = list(range(len(options)))
    random.Random(stable(row["id"])).shuffle(order)
    rotation %= len(order)
    order = order[rotation:] + order[:rotation]
    return [options[i] for i in order], LETTERS[order.index(0)], order


def ask(lang, local, options, grounded=False):
    instruction = ("Responde con la letra de la única opción correcta." if lang == "es"
                   else "Answer with the letter of the only correct option.")
    support = (local["explanation"] + "\n") if grounded else ""
    listing = "\n".join(f"{letter}. {text}" for letter, text in zip(LETTERS, options))
    return f"{instruction}\n{support}{local['question']}\n{listing}"


def chat(tokenizer, prompt):
    return tokenizer.apply_chat_template([{"role": "user", "content": prompt}],
                                         tokenize=False, add_generation_prompt=True,
                                         enable_thinking=False)


def sample(rows, count, seed):
    picked = list(rows)
    random.Random(seed).shuffle(picked)
    return picked[:count]


def localized(value, lang):
    if isinstance(value, dict):
        if set(value) == set(LANGUAGES):
            return value[lang]
        return {k:localized(v,lang) for k,v in value.items()}
    if isinstance(value, list):
        return [localized(v,lang) for v in value]
    return value


# Table exercises force the reader to distinguish four true observations.
# These families can be solved from the recorded field shown beside each
# name. Omit questions that would require inferring e.g. a tyre supplier.
RANK_QUESTIONS = {
    "qualifying-second","third-on-grid","winner-from-runner-up","podium-boundary",
    "runner-up-gap","pre-qualifying","qualifying-1","fastest-race-lap",
    "fastest-lap-constructor","warm-up","opening-practice","front-row-shuffle",
    "q2-boundary","driver-of-the-day","sprint-winner","sprint-qualifying",
    "driver-runner-up","constructor-runner-up","driver-standings-gap",
    "constructor-standings-gap"
}
TABLE_FIELDS = {
    "midfield-recovery":("Parrilla y llegada","Grid and finish"),
    "largest-gain":("Puestos ganados","Places gained"),
    "two-car-result":("Posiciones de llegada","Finishing positions"),
    "podium-engine":("Primera posición de cada motor","Highest finish for each engine"),
    "first-stop-early":("Vuelta de la primera parada","Lap of first stop"),
    "first-stop-late":("Vuelta de la primera parada","Lap of first stop"),
    "pit-sequence":("Vueltas de las paradas","Pit stop laps"),
    "q1-leader":("Tiempo en Q1 (ms)","Q1 time (ms)"),
    "q2-leader":("Tiempo en Q2 (ms)","Q2 time (ms)")
}


def table_evidence(row, lang):
    family = row.get("family")
    if "observations" not in row or not (family in RANK_QUESTIONS or family in TABLE_FIELDS):
        return None
    fields = TABLE_FIELDS.get(family,("Posición en la tabla","Table position"))
    pairs = list(zip(row[lang]["options"],row["observations"][:4],strict=True))
    if len(pairs)!=4 or row["observations"][0] in row["observations"][1:4]:
        return None
    # Independently randomise the order of evidence and answers. All rows
    # have the same schema and there is no privileged first or last item.
    random.Random(stable(row["id"]+"/table/"+lang)).shuffle(pairs)
    lines = [fields[LANGUAGES.index(lang)]]
    lines.extend(name+" | "+", ".join(map(str,values)) for name,values in pairs)
    return "\n".join(lines)


def compose(row, lang, options):
    """Only evidence and candidates. Never give the model the target question."""
    header = ("Redacta una pregunta de F1 en español. En la segunda línea escribe la letra correcta."
              if lang == "es" else "Write an F1 question in English. On the second line write the correct letter.")
    if "facts" in row:
        detail = localized(row["facts"],lang)
    else:
        # A journalistic explanation can supply context instead of repeating
        # a name. Give the author the verified fact, never its position.
        detail = {"year":row["year"], "subject":row[lang]["options"][0],
                  "evidence":row[lang]["explanation"]}
    fact = json.dumps(detail, ensure_ascii=False, separators=(",",":"))
    listing = "\n".join(f"{letter}. {text}" for letter,text in zip(LETTERS,options))
    return f"{header}\n{row.get('family',row['category'])} {fact}\n{listing}"


def distances(row):
    observed = row["observations"]
    target = observed[0]
    family = row["family"]
    if family=="two-car-result":
        return [min(abs(a-b) for a in target for b in candidate) for candidate in observed[1:]]
    if any(len(x)!=len(target) for x in observed):
        raise ValueError(f"Inconsistent dimensions for {row['id']}")
    delta = [sum(abs(a-b) for a,b in zip(target,candidate)) for candidate in observed[1:]]
    if family=="midfield-recovery":
        # A driver who gained positions is more plausible than one who fell back.
        return [(candidate[0]<=candidate[1],d) for candidate,d in zip(observed[1:],delta)]
    return delta


def distractors(row, lang, turn=0):
    """Train on wrong choices only. Vary the tie break to avoid positional bias.
    Raw observations, reference and choices are kept separate from labels."""
    local = row[lang]
    others = pool(row,lang)[1:]
    if len(others)<=3 or "observations" not in row:
        return None
    order = list(range(len(others)))
    random.Random(stable(row["id"]+"/near")).shuffle(order)
    if turn:
        shift = len(order)//2
        order = order[shift:]+order[:shift]
    es = lang=="es"
    delta = distances(row)
    if min(delta)==max(delta):
        return None  # All equally close, leave it to the independent confusion task.
    last = bool((stable(row["id"]+"/tie")+turn)%2)
    tie = ("última" if last else "primera") if es else ("last" if last else "first")
    header = (f"Elige la alternativa incorrecta más cercana. En empate, la {tie} de la lista. Responde con una letra."
              if es else f"Pick the closest wrong alternative. In a tie, take the {tie} listed. Reply with one letter.")
    family = row["family"]
    criterion = {
        "pit-sequence": ("Suma de diferencias absolutas entre vueltas por parada.",
                         "Sum of absolute lap differences by stop."),
        "midfield-recovery": ("Prioriza a quien ganó puestos. Suma las diferencias absolutas de salida y llegada.",
                              "Prefer a driver who gained places. Sum absolute grid and finish differences."),
        "largest-gain": ("Ganancia neta de puestos.", "Net places gained."),
        "podium-engine": ("Posición más cercana de un coche con ese motor.",
                          "Closest finishing position for a car with that engine."),
        "two-car-result": ("Distancia mínima entre dos puestos.", "Minimum distance between any two places."),
        "first-stop": ("Vuelta de la primera parada.", "Lap of the first stop."),
        "qualifying-time": ("Tiempo en milisegundos.", "Time in milliseconds."),
        "position": ("Posición en la tabla.", "Table position."),
    }
    key = ("first-stop" if family.startswith("first-stop-") else
           "qualifying-time" if family in ("q1-leader","q2-leader") else family)
    instruction = criterion.get(key,criterion["position"])[0 if es else 1]
    values = row["observations"]
    if len(values)!=len(others)+1:
        raise ValueError(row["id"])
    lines = [header,local["question"],instruction,local["options"][0]+" "+str(values[0])]
    for label,i in zip(LETTERS,order):
        lines.append(f"{label}. {others[i]} {values[i+1]}")
    best = min(reversed(order) if last else order,key=delta.__getitem__)
    return "\n".join(lines), LETTERS[order.index(best)],order


SHORT_INSTRUCTIONS = {
    "es": (
        "Responde solo con el dato de Fórmula 1, sin explicación.",
        "Escribe únicamente la respuesta breve.",
        "Archivo de Fórmula 1. Contesta en una línea con el nombre o dato solicitado.",
        "Devuelve el dato exacto que falta. Omite cualquier comentario adicional.",
    ),
    "en": (
        "Answer with the Formula 1 fact only, without an explanation.",
        "Give only the short answer.",
        "Formula 1 archive. Reply in one line with the requested name or fact.",
        "Return the exact missing fact. Omit any additional commentary.",
    ),
}


def short_answer(lang, question, turn=0):
    return SHORT_INSTRUCTIONS[lang][turn] + "\n" + question


def editorial_tasks(row, lang, repetition, validation=False):
    """Four balanced rotations of each skill, plus an explanation.

    Cover all four answer slots both with and without evidence. Grounding and
    memorisation are different skills. No hints, options, bylines, identifiers
    or URLs enter the direct retrieval exercises. Keep the independent human
    paraphrases in audits/recall.jsonl out of this module entirely.
    """
    if not 0 <= repetition < 8:
        raise ValueError("Editorial curriculum has eight passes")
    local = row[lang]
    answer = local["options"][0]
    turn, stage = divmod(repetition, 2)
    if stage == 0 or validation:
        options, key, _ = choices(row,lang,rotation=turn)
        yield "write", compose(row,lang,options), local["question"] + "\n" + key
        yield "read", ask(lang,local,options,grounded=True), key
    if stage == 1 or validation:
        # A separate permutation of the wrong alternatives, and a balanced
        # target letter across the four rotations for this very same question.
        options, key, _ = choices(dict(row,id=row["id"]+"/closed/"+lang),lang,rotation=turn)
        yield "choose", ask(lang,local,options), key
        yield "short", short_answer(lang,local["question"],turn), answer
        if turn == 0:
            instruction = ("Responde y explica el dato de Fórmula 1." if lang=="es"
                           else "Answer and explain the Formula 1 fact.")
            yield "recall", instruction + "\n" + local["question"], answer + "\n" + local["explanation"]
    if "rewrite" in local and not validation:
        # A second formulation of the same fact, never a second authoring
        # target for an identical prompt. Hard negatives occupy genuine quiz
        # slots. Their position cannot predict whether they are right.
        alt = dict(local,question=local["rewrite"])
        if stage == 0:
            yield "short", short_answer(lang,alt["question"],turn), answer
            if turn == 0:
                options, key, _ = choices(dict(row,id=row["id"]+"/extra/"+lang),lang,extras=True)
                yield "read", ask(lang,alt,options,grounded=True), key
        else:
            alt["options"] = [answer] + pool(row,lang)[-3:]
            options, key, _ = choices({lang:alt,"id":row["id"]+"/reword/"+lang},lang,rotation=turn)
            yield "choose", ask(lang,alt,options), key


def tasks(row, lang, repetition=0, validation=False):
    if "facts" not in row:
        yield from editorial_tasks(row,lang,repetition,validation)
        return
    # One example generating a question from facts. Another has to retrieve the
    # fact from memory or interpret a clue. Don't leak the answer via its index.
    local = row[lang]
    options, key, _ = choices(row,lang,rotation=repetition)
    yield "write", compose(row,lang,options), local["question"] + "\n" + key
    variant = (stable(row["id"]+"task") + (2 if lang=="es" else 0) + repetition) % 4
    options, key, _ = choices(row,lang,rotation=1+repetition,extras=variant in (0,2))
    if variant in (0,1):
        yield "read", ask(lang,local,options,grounded=True), key
    elif variant == 2:
        yield "choose", ask(lang,local,options), key
    else:
        instruction = ("Responde y explica el dato de Fórmula 1." if lang=="es"
                       else "Answer and explain the Formula 1 fact.")
        yield "recall", instruction + "\n" + local["question"], local["options"][0] + "\n" + local["explanation"]
    if lang == LANGUAGES[stable(row["id"]+"/lang") % 2]:
        ranked = distractors(row,lang)
        if ranked:
            yield "nearest",ranked[0],ranked[1]
    if lang == LANGUAGES[stable(row["id"]+"/sheet-language") % 2]:
        table = table_evidence(row,lang)
        if table:
            options, key, _ = choices(row,lang,rotation=stable(row["id"]+"/sheet-slot")%4)
            yield "table", ask(lang,dict(local,explanation=table),options,grounded=True), key
