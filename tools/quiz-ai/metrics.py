"""Position-balanced multiple-choice metrics and strict short-answer scoring."""
from collections import Counter
import math
import unicodedata


def observation(values, correct, rotation):
    """Align predictions to their position at rotation zero, never to the key."""
    if len(values)!=4 or not all(math.isfinite(x) for x in values):
        raise ValueError("Invalid multiple-choice logits")
    if correct not in range(4) or rotation not in range(4):
        raise ValueError("Invalid answer index")
    best = values.index(max(values))
    nll = values[best] - values[correct] + math.log(sum(math.exp(s-values[best]) for s in values))
    unrotated = values[-rotation:] + values[:-rotation]
    return (int(best==correct),nll,(best+rotation)%4,unrotated,(correct+rotation)%4,best)


def describe(items, rotations):
    width = len(rotations)
    if not items or not width or len(items)%width:
        raise ValueError("Incomplete presentations")
    groups = [items[i:i+width] for i in range(0,len(items),width)]
    agreement = consistent = averaged = 0
    histogram = Counter(t[5] for t in items)
    for group in groups:
        targets = {t[4] for t in group}
        if len(targets)!=1:
            raise ValueError("Answer misaligned after rotation")
        consistent += all(t[0] for t in group)
        agreement += len({t[2] for t in group})==1
        # The input's initial order is independently shuffled per item.
        sums = list(map(sum,zip(*(t[3] for t in group))))
        averaged += sums.index(max(sums))==group[0][4]
    return {
        "n":len(items), "questions":len(groups),
        "accuracy":round(sum(r[0] for r in items)/len(items),4),
        "all_correct":round(consistent/len(groups),4),
        "same_choice":round(agreement/len(groups),4),
        "averaged_logits_accuracy":round(averaged/len(groups),4),
        "by_rotation":{str(rot):round(sum(q[i][0] for q in groups)/len(groups),4)
                       for i,rot in enumerate(rotations)},
        "chosen_slots":[histogram[i] for i in range(4)],
        "nll":round(sum(r[1] for r in items)/len(items),4),
    }


def answer_key(text):
    """Ignore outer typography and accent marks only. Keep units, signs and digits."""
    text = " ".join(text.split()).strip(" \t“”\"'‘’«»").removesuffix(".").casefold()
    return "".join(c for c in unicodedata.normalize("NFKD",text) if not unicodedata.combining(c))
