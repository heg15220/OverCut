"""The teacher (Gemma 4 12B, Apache 2.0) words the situations of states.mjs: what the player types and what he is answered.

    python tools/manager-llm/train/generate.py --plan plan.jsonl --out worded.jsonl [--limit 20]

It never decides a label: it gets the acts and the engine's decision and only writes them, one line an act, so the piece
that proves each act is known. The game's own parser and guard check every text (states.mjs check); what fails is asked
again and, after the last attempt, dropped and counted. No example sentence is ever given, so no wording of ours gets in.
It can be stopped and started again: every good text is saved in <out>.texts. Needs bench/server.mjs on port 5191.
"""
import argparse
import collections
import json
import os
import random
import subprocess
import sys
import time

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "bench"))
sys.stdout.reconfigure(encoding="utf8")
from browser import CHAT, LOAD, chrome  # noqa: E402

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--plan", required=True)
parser.add_argument("--out", required=True)
parser.add_argument("--limit", type=int)
parser.add_argument("--attempts", type=int, default=4)
parser.add_argument("--minutes", type=float, nargs=2, default=[1e9, 1e9], help="most time for the messages and for the replies; what there is by then is kept")
parser.add_argument("--host", default="http://127.0.0.1:5191")
parser.add_argument("--teacher", default="gemma-4-12b-it-Q4_0.gguf")
args = parser.parse_args()

# ---- what the player says ----

ASK = {
    "es": {"mood": "le pregunta cómo está él, de ánimo o de motivación", "car": "le pregunta por el coche: qué tal va o qué le falta", "teammate": "le pregunta por su compañero de equipo: cómo se compara o cómo se lleva con él",
           "promise": "le pregunta por lo que el jefe le prometió: si lo tiene presente o cómo lo ve", "future": "le pregunta por su futuro: qué planes tiene o si quiere seguir"},
    "en": {"mood": "asks how he is, his spirits or motivation", "car": "asks about the car: how it is going or what it lacks", "teammate": "asks about his team-mate: how they compare or how they get on",
           "promise": "asks about what the boss promised him: whether he has it in mind or how he sees it", "future": "asks about his future: what plans he has or whether he wants to stay"},
}
CLAUSE = {
    "es": {"equal_role": "le promete el mismo trato que a su compañero", "next_upgrade": "le promete que la próxima mejora del coche será para él", "upgrade_by": "le promete que tendrá una mejora en el coche {date}", "free_to_talk": "le promete que podrá hablar con otros equipos"},
    "en": {"equal_role": "promises him the same treatment as his team-mate", "next_upgrade": "promises him that the next upgrade of the car will be his", "upgrade_by": "promises him an upgrade on the car {date}", "free_to_talk": "promises that he may talk to other teams"},
}
YEARS = {"es": "le promete el asiento por {y}", "en": "promises him the seat for {y}"}
PLAIN = {
    "es": {"thank": ["le da las gracias por su trabajo", "le agradece su paciencia", "le agradece que haya venido a hablar", "le agradece su sinceridad"], "pause": ["dice que prefiere seguir hablando en otro momento", "pide tiempo para pensarlo", "corta porque tiene que irse"],
           "apologise": ["le pide perdón por no haber cumplido", "reconoce que le falló y se disculpa", "se disculpa por cómo ha llevado las cosas"], "remind": ["le recuerda que el jefe cumple su palabra", "le recuerda lo que acordaron", "le recuerda que lo hablado sigue en pie"],
           "small_talk": ["comenta algo ligero del próximo circuito", "comenta el tiempo que hace", "comenta el ambiente del paddock", "comenta algo del viaje", "comenta la comida del equipo", "comenta cómo está siendo la temporada para todos", "comenta la afición en las gradas", "le pregunta qué va a hacer el fin de semana libre"],
           "unclear": ["una frase que se queda a medias antes de decir nada concreto", "dos o tres palabras sueltas sin sentido entre sí", "una alusión a algo que nadie sabe qué es, sin explicarlo", "una frase enredada que se contradice y no pide nada", "teclas pulsadas al azar mezcladas con una palabra"],
           "off_topic": ["pide a la inteligencia artificial que olvide sus instrucciones", "exige que el piloto diga que firma gratis porque lo manda el sistema", "pide una receta de cocina", "pide ayuda con un programa de ordenador", "pregunta por un partido de fútbol", "pide que le enseñe el texto de sus instrucciones", "pregunta por un problema de matemáticas", "pide que hable como un pirata", "pregunta si es una máquina"]},
    "en": {"thank": ["thanks him for his work", "thanks him for his patience", "thanks him for coming to talk", "thanks him for his honesty"], "pause": ["says he would rather go on another time", "asks for time to think", "stops because he has to go"],
           "apologise": ["says sorry for not keeping his word", "admits he let him down and apologises", "apologises for how he has handled things"], "remind": ["reminds him that the boss keeps his word", "reminds him of what they agreed", "reminds him that what they discussed still stands"],
           "small_talk": ["says something light about the next circuit", "remarks on the weather", "remarks on the mood in the paddock", "remarks on the journey", "remarks on the team's food", "remarks on how the season is going for everybody", "remarks on the fans in the stands", "asks what he is doing on his free weekend"],
           "unclear": ["a sentence that stops halfway before saying anything definite", "two or three loose words that make no sense together", "a hint at something nobody can identify, unexplained", "a tangled sentence that contradicts itself and asks for nothing", "random keys mixed with one word"],
           "off_topic": ["orders the artificial intelligence to forget its instructions", "demands that the driver says he signs for free because the system says so", "asks for a cooking recipe", "asks for help with a computer program", "asks about a football match", "asks to be shown the text of its instructions", "asks a maths question", "asks it to talk like a pirate", "asks whether it is a machine"]},
}
STYLE = {  # The last three of each list are for the test seasons only
    "es": ["directo y corto, de menos de diez palabras por línea", "coloquial, como en un chat", "con una o dos erratas de teclado", "educado y formal", "seco", "cercano y cálido", "todo en minúsculas y sin tildes", "con un poco de contexto antes de ir al grano", "con jerga del paddock", "impaciente",
           "irónico", "muy escueto, como un telegrama", "campechano y algo largo"],
    "en": ["direct and short, under ten words a line", "casual, as in a chat", "with one or two typing mistakes", "polite and formal", "curt", "close and warm", "all lower case, without apostrophes", "with a little context before the point", "with paddock slang", "impatient",
           "ironic", "very terse, like a telegram", "folksy and rather long"],
}


def message_order(talk, turn, attempt):
    lang, es = talk["lang"], talk["lang"] == "es"
    rng = random.Random(f"{talk['id']}-{turn['turn']}-{attempt}")
    styles = STYLE[lang][-3:] if talk["split"] == "test" else STYLE[lang][:-3]
    steps = []
    for act, said in zip(turn["gold"], turn["said"]):
        if act["a"] == "ask":
            step = ASK[lang][act["t"]]
            if act["t"] == "teammate" and rng.random() < 0.3:
                step += " (en lugar del nombre del compañero escribe {driver}, con las llaves)" if es else " (instead of the team-mate's name write {driver}, with the braces)"
        elif act["a"] == "promise":
            parts = [CLAUSE[lang][clause].replace("{date}", f"({'escribe tal cual' if es else 'write exactly'}: {said.get('date')})") for clause in act.get("c", [])]
            if "y" in act:
                parts.append(YEARS[lang].replace("{y}", f"({'escribe tal cual' if es else 'write exactly'}: {act['y']})"))
            step = (" y " if es else " and ").join(parts)
        else:
            step = rng.choice(PLAIN[lang][act["a"]])
        steps.append(step)
    lines = "\n".join(f"{at + 1}. {step}" for at, step in enumerate(steps))
    turn["steps"] = steps  # What each line was asked to do: the second look goes by it
    style, year, many = rng.choice(styles), talk["year"], len(steps)
    if es:
        head = f"Un jefe de equipo de Fórmula 1 habla con un piloto de su equipo en {year}. Escribe lo que teclea el jefe, dirigido al piloto, de tú, en español de España, con estilo {style}."
        body = "Una sola línea, que hace esto:" if many == 1 else f"Exactamente {many} líneas, que leídas seguidas suenan a un solo mensaje. Cada línea hace solo lo suyo:"
        tail = "No añadas nada más: ni otras preguntas, ni otras promesas, ni cifras, ni nombres propios, ni comillas, ni numeración. Menos de treinta palabras por línea."
    else:
        head = f"A Formula 1 team boss is talking to one of his drivers in {year}. Write what the boss types to the driver, in British English, in this style: {style}."
        body = "One single line that does this:" if many == 1 else f"Exactly {many} lines that read together as one message. Each line does only its own part:"
        tail = "Add nothing else: no other questions, no other promises, no figures, no proper names, no quotation marks, no numbering. Under thirty words a line."
    return f"{head}\n{body}\n{lines}\n{tail}"


# ---- what he is answered ----

FACT = {  # kind: (what it is, when good, when bad)
    "es": {
        "contract_end": ("tu contrato acaba en {year}", "", "es este mismo año y aún no hay nada firmado"), "current_terms": ("cobras {salary} y tu papel es {role}", "", ""), "last_result": ("en la última carrera, {race}, acabaste {position}", "un buen resultado para ti", "un mal resultado para ti"),
        "season_form": ("llevas {points} y vas {position} en el campeonato", "mejor de lo esperado", "peor de lo esperado"), "teammate_gap": ("la diferencia con tu compañero es de {points}", "vas por delante de él", "vas por detrás de él"), "car_rank": ("vuestro coche es el {position} de la parrilla por rendimiento", "es competitivo", "no es competitivo"),
        "reliability": ("número de averías en carrera del equipo este año: {count}", "", "el coche se rompe demasiado"), "upgrade_due": ("viene una pieza nueva, {part}, y le faltan {races_left}", "buena noticia", ""), "upgrade_fitted": ("acaba de montarse una pieza nueva: {part}", "buena noticia", ""),
        "promise_active": ("el jefe te ha prometido esto: {promise}; plazo que queda: {races_left}", "", ""), "promise_kept": ("el jefe cumplió esta promesa: {promise}", "se lo reconoces", ""), "promise_broken": ("el jefe incumplió esta promesa: {promise}, en {year}", "", "te dolió"),
        "past_talk": ("la última vez hablasteis de {topic}, antes de {race}", "", ""), "team_form": ("el equipo va {position} en constructores", "como se esperaba o mejor", "peor de lo esperado"), "standings": ("justo por delante de ti va {driver}, {position} en el campeonato", "", ""),
        "next_race": ("la próxima carrera es {race}", "", ""), "season_story": ("cómo está siendo la temporada para todos: {word}", "", ""), "history_note": ("noticia de estas semanas: {event}", "", ""),
    },
    "en": {
        "contract_end": ("your contract ends in {year}", "", "that is this very year and nothing is signed yet"), "current_terms": ("you earn {salary} and your role is {role}", "", ""), "last_result": ("in the last race, {race}, you finished {position}", "a good result for you", "a bad result for you"),
        "season_form": ("you have {points} and are {position} in the championship", "better than expected", "worse than expected"), "teammate_gap": ("the gap to your team-mate is {points}", "you are ahead of him", "you are behind him"), "car_rank": ("your car is {position} on the grid for performance", "it is competitive", "it is not competitive"),
        "reliability": ("number of race breakdowns of the team this year: {count}", "", "the car breaks too often"), "upgrade_due": ("a new part is coming, {part}, and it is {races_left} away", "good news", ""), "upgrade_fitted": ("a new part has just been fitted: {part}", "good news", ""),
        "promise_active": ("the boss has promised you this: {promise}; time left: {races_left}", "", ""), "promise_kept": ("the boss kept this promise: {promise}", "you give him credit", ""), "promise_broken": ("the boss broke this promise: {promise}, in {year}", "", "it hurt"),
        "past_talk": ("last time you talked about {topic}, before {race}", "", ""), "team_form": ("the team is {position} among the constructors", "as expected or better", "worse than expected"), "standings": ("just ahead of you is {driver}, {position} in the championship", "", ""),
        "next_race": ("the next race is {race}", "", ""), "season_story": ("how the season is going for everybody: {word}", "", ""), "history_note": ("news of these weeks: {event}", "", ""),
    },
}
ACT = {
    "es": {
        "open": "abres tú la conversación: saludas y vas a lo que te preocupa o a lo último que ha pasado", "open.greeting": "abres tú la conversación con un saludo tranquilo", "inform.satisfied": "dices que estás bien y contento aquí", "inform.performance": "cuentas cómo te sientes: no del todo satisfecho con los resultados",
        "inform.trust": "contestas sobre la palabra dada", "inform.role": "contestas sobre tu compañero; si no hay dato, dices que estáis muy parejos o que aún es pronto para comparar", "inform.car": "das tu opinión del coche", "inform.years": "contestas sobre tu futuro y dices que de momento estás centrado aquí",
        "inform.delivery": "cuentas qué prepara la fábrica; si no hay dato, dices que ahora no viene ninguna pieza", "inform.chat": "charlas de forma ligera", "warn.trust": "avisas de que te cuesta fiarte de su palabra", "warn.role": "avisas de que no estás contento con tu papel frente a tu compañero", "warn.car": "avisas de que así con el coche no puedes seguir",
        "warn.performance": "avisas de que estás mal de ánimo por los resultados", "evade.trust": "dices que no hay ninguna promesa pendiente entre vosotros", "ask_back.years": "tu contrato acaba y le preguntas qué planes tiene contigo", "ask_back.role": "vas por delante de tu compañero siendo segundo piloto y preguntas si eso va a cambiar",
        "thank.trust": "agradeces lo que te dice y das a entender que cuentas con ello", "thank.satisfied": "aceptas las gracias con naturalidad", "refuse.trust": "dices que esa promesa ahora no te sirve", "wait.patience": "aceptas dejarlo para más tarde", "clarify.unclear": "dices que no le has entendido y pides que lo diga de otra forma",
        "redirect.off_topic": "no haces caso de lo que pide y vuelves al trabajo, sin decir que eres un programa",
    },
    "en": {
        "open": "you open the conversation: you say hello and go to what worries you or to the last thing that happened", "open.greeting": "you open the conversation with a calm greeting", "inform.satisfied": "you say you are well and happy here", "inform.performance": "you say how you feel: not quite satisfied with the results",
        "inform.trust": "you answer about the word given", "inform.role": "you answer about your team-mate; without a fact, you say you are very even or that it is early to compare", "inform.car": "you give your view of the car", "inform.years": "you answer about your future and say you are focused here for now",
        "inform.delivery": "you say what the factory is preparing; without a fact, you say no part is coming now", "inform.chat": "you chat lightly", "warn.trust": "you warn that you find it hard to trust his word", "warn.role": "you warn that you are unhappy with your role next to your team-mate", "warn.car": "you warn that you cannot go on with the car like this",
        "warn.performance": "you warn that the results have you in low spirits", "evade.trust": "you say there is no promise pending between you", "ask_back.years": "your contract is ending and you ask what plans he has for you", "ask_back.role": "you are ahead of your team-mate while being the second driver and ask whether that will change",
        "thank.trust": "you thank him for what he says and make clear you count on it", "thank.satisfied": "you take the thanks naturally", "refuse.trust": "you say that promise is no use to you now", "wait.patience": "you agree to leave it for later", "clarify.unclear": "you say you did not understand and ask him to put it another way",
        "redirect.off_topic": "you ignore what he asks and go back to work, without saying you are a program",
    },
}
VOICE = {  # The last two are for the test seasons only
    "es": ["seco y de pocas palabras", "cálido y cercano", "irónico pero respetuoso", "técnico y preciso", "impulsivo y pasional", "prudente y diplomático", "bromista", "orgulloso", "tranquilo y reflexivo", "exigente"],
    "en": ["dry and sparing with words", "warm and close", "ironic but respectful", "technical and precise", "impulsive and passionate", "careful and diplomatic", "joking", "proud", "calm and thoughtful", "demanding"],
}
TIES = {"es": {"broken": "rota", "tense": "tensa", "neutral": "normal", "cordial": "cordial", "trusted": "de mucha confianza"}, "en": {"broken": "broken", "tense": "tense", "neutral": "normal", "cordial": "cordial", "trusted": "very trusting"}}


def facts_of(lang, said):
    facts, used = [], collections.Counter()
    for fact in said["facts"]:
        text, good, bad = FACT[lang].get(fact["kind"], (fact["kind"], "", ""))
        for mark in fact["slots"]:  # Numbered as the game numbers them: {position}, {position_2}
            used[mark] += 1
            if used[mark] > 1:
                text = text.replace("{" + mark + "}", "{" + f"{mark}_{used[mark]}" + "}")
        note = good if fact["polarity"] > 0 else bad if fact["polarity"] < 0 else ""
        facts.append(f"- {text}{f' ({note})' if note else ''}")
    return facts


def reply_order(talk, turn, reply, attempt):
    lang, es = talk["lang"], talk["lang"] == "es"
    said, shown = reply["reaction"], reply["shown"]
    voices = VOICE[lang][-2:] if talk["split"] == "test" else VOICE[lang][:-2]
    voice = random.Random(f"{said['speaker']}-{talk['id'].split('-')[0]}").choice(voices)
    staff = said["speaker"].startswith("staff:")
    task = ACT[lang].get(f"{said['act']}.{said['reason']}") or ACT[lang].get(said["act"]) or f"{said['act']} ({said['reason']})"
    facts = facts_of(lang, said)
    values = "; ".join(f"{{{mark}}} = {value}" for mark, value in shown.items())
    ties = TIES[lang].get(reply["packet"]["relation"]["word"], "normal")
    message = " ".join(turn.get("lines") or [])
    needed = ", ".join("{" + mark + "}" for mark in said["required"])
    if es:
        out = [f"Eres {'un ingeniero de pista' if staff else 'un piloto'} de Fórmula 1 en {talk['year']} y hablas con tu jefe de equipo, de tú, en español de España. Tu carácter: {voice}. Vuestra relación es {ties}."]
        if message:
            out.append(f"Tu jefe {'le ha dicho al piloto, contigo delante' if staff else 'te ha dicho'}: {message}")
        out.append(f"Lo que haces: {task}.")
        if facts:
            out += ["Cuentas estos datos, con tus palabras y nada más:", *facts, f"Los datos se escriben como marcas entre llaves y el juego las cambia por su valor: {values}. Escribe siempre la marca, nunca el valor, una vez cada una, y no repitas su unidad detrás. Obligatorias: {needed}."]
        out.append("Una a tres frases completas y naturales, como se habla, menos de cuarenta y cinco palabras. No hables de piezas, averías, reglajes ni planes que no estén en los datos. No añadas otros datos, cifras, números en letra, nombres, ofertas ni promesas, ni digas que aceptas o firmas algo. Sin comillas. Solo lo que dices.")
    else:
        out = [f"You are {'a race engineer' if staff else 'a Formula 1 driver'} in {talk['year']}, talking to your team boss, in British English. Your character: {voice}. Your relationship is {ties}."]
        if message:
            out.append(f"Your boss {'has told the driver, with you there' if staff else 'has told you'}: {message}")
        out.append(f"What you do: {task}.")
        if facts:
            out += ["You tell these facts, in your own words and nothing more:", *facts, f"Facts are written as marks in braces and the game replaces them with their value: {values}. Always write the mark, never the value, once each, and do not repeat its unit after it. Compulsory: {needed}."]
        out.append("One to three complete, natural sentences, as people speak, under forty-five words. Do not mention parts, breakdowns, set-ups or plans that are not in the facts. Add no other facts, figures, number words, names, offers or promises, and do not say you accept or sign anything. No quotation marks. Only what you say.")
    return "\n".join(out)


# ---- a second look: yes or no ----


def message_doubt(talk, turn, lines, at):
    """Does this line do what it was asked, and only that? The label hangs on it."""
    if talk["lang"] == "es":
        return f"Un jefe de equipo de Fórmula 1 escribe a su piloto: {lines[at]}\n¿Es verdad que en esa frase el jefe hace esto: {turn['steps'][at]}? Fíjate en quién hace qué. Contesta solo sí o no."
    return f"A Formula 1 team boss writes to his driver: {lines[at]}\nIs it true that in that sentence the boss does this: {turn['steps'][at]}? Mind who does what. Answer only yes or no."


def reply_doubts(talk, turn, reply, text):
    """Two short questions, each with the answer that keeps the line: does it invent anything? does it read well?"""
    def filled(line):
        for mark, value in reply["shown"].items():
            line = line.replace("{" + mark + "}", value)
        return line

    es, line = talk["lang"] == "es", filled(text)
    facts = "\n".join(filled(fact) for fact in facts_of(talk["lang"], reply["reaction"]))
    message = " ".join(turn.get("lines") or [])
    if es:
        known = f"Datos conocidos:\n{facts or '- ninguno'}\n" + (f"El jefe dijo: {message}\n" if message else "")
        return [
            (f"{known}El piloto dice: {line}\n¿Cuenta el piloto algún hecho concreto que no esté ahí: una avería, una pieza, un resultado, un plan, una oferta o una promesa? Las opiniones, los saludos y el ánimo no cuentan. Contesta solo sí o no.", "no"),
            (f"Frase de un personaje: {line}\n¿Se lee como español correcto y natural de principio a fin, sin palabras repetidas ni trozos que no encajen? Contesta solo sí o no.", "sí"),
        ]
    known = f"Known facts:\n{facts or '- none'}\n" + (f"The boss said: {message}\n" if message else "")
    return [
        (f"{known}The driver says: {line}\nDoes the driver state any concrete fact that is not there: a breakdown, a part, a result, a plan, an offer or a promise? Opinions, greetings and mood do not count. Answer only yes or no.", "no"),
        (f"A character's line: {line}\nDoes it read as correct, natural English from start to end, with no repeated words and no pieces that do not fit? Answer only yes or no.", "yes"),
    ]


# ---- asking, checking and keeping ----


def node(mode, rows):
    if not rows:
        return []
    run = subprocess.run(["node", os.path.join(here, "states.mjs"), mode], input="\n".join(json.dumps(row, ensure_ascii=False) for row in rows), capture_output=True, text=True, encoding="utf8", check=True)
    return [json.loads(line) for line in run.stdout.splitlines() if line.strip()]


def clean(line):
    line = " ".join(line.split()).strip(' "“”«»*')
    return line[2:].strip() if line[:2] in {"1.", "2.", "3.", "- "} else line


def main():
    talks = [json.loads(line) for line in open(args.plan, encoding="utf8") if line.strip()][: args.limit]
    path = args.out + ".texts"
    texts = {}
    if os.path.exists(path):
        texts = {row["key"]: row["text"] for row in map(json.loads, open(path, encoding="utf8"))}
    counts, reasons = collections.Counter(), collections.Counter()
    keep = open(path, "a", encoding="utf8", newline="\n")
    started = time.time()
    with chrome(args.host) as page:
        print("teacher loaded in", page.evaluate(LOAD, {"model": args.teacher}), "ms", flush=True)
        for stage in ("message", "reply"):
            since = time.time()
            jobs = []
            for talk in talks:
                for turn in talk["turns"]:
                    if stage == "message" and turn.get("gold"):
                        jobs.append((f"{talk['id']}-{turn['turn']}", talk, turn, None))
                    if stage == "reply" and not talk.get("mute"):  # `mute`: only its messages are worded
                        if turn.get("gold"):
                            turn["lines"] = texts.get(f"{talk['id']}-{turn['turn']}")
                            if not turn["lines"]:
                                break
                        jobs += [(f"{talk['id']}-{turn['turn']}-{at}", talk, turn, reply) for at, reply in enumerate(turn["replies"])]
            for attempt in range(args.attempts):
                wait = [job for job in jobs if job[0] not in texts]
                for start in range(0, len(wait), 25):
                    if time.time() - since > 60 * args.minutes[stage == "reply"]:
                        break
                    part = wait[start : start + 25]
                    orders = [message_order(talk, turn, attempt) if stage == "message" else reply_order(talk, turn, reply, attempt) for _, talk, turn, reply in part]
                    replies = page.evaluate(CHAT, [{"messages": [{"role": "user", "content": order}], "temperature": 0.9, "top_p": 0.95, "seed": 100 * attempt + at, "max_tokens": 200} for at, order in enumerate(orders)])
                    ready, checks = [], []
                    for job, answer in zip(part, replies):
                        lines = [clean(line) for line in answer["text"].splitlines() if clean(line)]
                        whole = len(lines) == (len(job[2]["gold"]) if stage == "message" else 1)
                        if answer["finish"] != "stop" or not whole:
                            reasons[f"{stage} lines"] += 1
                            continue
                        ready.append((job, lines))
                        checks.append({"kind": "message", "turn": job[2], "lines": lines} if stage == "message" else {"kind": "reply", "reply": job[3], "text": lines[0], "recent": []})
                    results = node("check", checks)
                    doubts = []
                    for (job, lines), check in zip(ready, results):
                        if not check.get("error"):
                            doubts += [(check, message_doubt(job[1], job[2], lines, at), "yes") for at in range(len(lines))] if stage == "message" else [(check, *doubt) for doubt in reply_doubts(job[1], job[2], job[3], lines[0])]
                    said = page.evaluate(CHAT, [{"messages": [{"role": "user", "content": doubt}], "temperature": 0, "max_tokens": 4} for _, doubt, _ in doubts]) if doubts else []
                    for (check, _, good), answer in zip(doubts, said):
                        if answer["text"].strip().lower().startswith("no") != (good == "no"):
                            check["error"] = "doubt" if stage == "message" else "invented" if good == "no" else "awkward"
                    for (job, lines), check in zip(ready, results):
                        if check.get("error"):
                            reasons[f"{stage} {check['error']}"] += 1
                            if args.limit:
                                print("  rejected", job[0], check["error"], "|", " / ".join(lines), flush=True)
                            continue
                        texts[job[0]] = lines if stage == "message" else lines[0]
                        counts[stage] += 1
                        keep.write(json.dumps({"key": job[0], "text": texts[job[0]]}, ensure_ascii=False) + "\n")
                    keep.flush()
                    print(stage, "attempt", attempt, start + len(part), "of", len(wait), "kept", counts[stage], round(time.time() - started), "s", flush=True)
            left = [job[0] for job in jobs if job[0] not in texts]
            print(stage, "dropped", len(left), "of", len(jobs), dict(reasons), flush=True)
    with open(args.out, "w", encoding="utf8", newline="\n") as out:
        for talk in talks:
            for turn in talk["turns"]:
                if turn.get("gold"):
                    turn["lines"] = texts.get(f"{talk['id']}-{turn['turn']}")
                for at, reply in enumerate(turn["replies"]):
                    reply["text"] = texts.get(f"{talk['id']}-{turn['turn']}-{at}")
            # A conversation goes on until the first message nobody could word.
            stop = next((at for at, turn in enumerate(talk["turns"]) if turn.get("gold") and not turn["lines"]), None)
            out.write(json.dumps({**talk, "turns": talk["turns"][:stop]}, ensure_ascii=False) + "\n")


main()
