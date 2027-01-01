"""Shared model scoring on the four choices that will actually ship."""
import math
from quiz_data import ask, choices


def presentations(row, lang, rotations=(0, 2)):
    """Each option appears in several positions, with and without evidence."""
    for turn in rotations:
        options, _, order = choices(row,lang,rotation=turn)
        for grounded in (False,True):
            yield ask(lang,row[lang],options,grounded),order.index(0)


def probabilities(values):
    if len(values)!=4 or not all(math.isfinite(v) for v in values):
        raise ValueError("Invalid classification scores")
    top = max(values)
    exp = [math.exp(v-top) for v in values]
    return [v/sum(exp) for v in exp]


def priority(closed, supported, answer):
    """Reward strong support and several credible alternatives. This is a
    selection heuristic, not a human difficulty estimate or a fact checker."""
    p = probabilities(closed)
    reliability = probabilities(supported)[answer]
    negatives = sorted((v for i,v in enumerate(p) if i!=answer),reverse=True)
    ambiguity = min(negatives[0],.4) + min(negatives[1],.25) + min(negatives[2],.15)
    return 2*reliability + ambiguity - .5*max(0,p[answer]-.55)


def assess(scores, keys):
    if not keys or len(keys)%2 or len(scores)!=len(keys):
        raise ValueError("Expected pairs of closed and evidence-backed prompts")
    votes = []
    hits = 0
    for i in range(0,len(keys),2):
        if keys[i]!=keys[i+1] or keys[i] not in range(4):
            raise ValueError("Mismatched answer slots")
        closed, supported = scores[i][:4],scores[i+1][:4]
        votes.append(priority(closed,supported,keys[i]))
        hits += supported.index(max(supported))==keys[i]
    # Penalize sensitivity to the slot occupied by the correct answer.
    return round(sum(votes)/len(votes) - .25*(max(votes)-min(votes)),5), hits==len(votes)
