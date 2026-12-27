# Training the dialogue model (GESTION-VIVA 8.4, 8.8 and 11)

| Step | Script | Output (all on `E:/OverCut-ai/data/<name>/`) |
| --- | --- | --- |
| 1. Situations | `states.mjs plan` | Acts and reactions from careers the engine really plays. No text |
| 2. Wording | `generate.py` | Gemma 4 12B writes each message and reply. Parser, guard and a yes/no second look filter them |
| 3. Requests | `states.mjs fill` | The game's own prompts (`prompt.js`), with the label as the answer |
| 4. Tuning | `train.py` | LoRA of Qwen3.5-2B |
| 5. Export | `convert_lora_to_gguf.py` (llama.cpp) | `gguf/<name>-lora.gguf` |
| 6. Measure | `evaluate.py run`, `score` | Base against adapter, quantized, in Chrome |

Nothing written by Claude is an answer to learn, and `data/bench` is never training data.

## Trial of 2026-12-27: driver conversations only

It answers one question: does a small set teach enough to be worth the full one? It does not produce the model of the game.

- About 530 conversations: 400 to train, 24 to watch the loss, 110 to test.
- Seasons 1984, 1993, 2006, 2019 and 2026 are only in the test, with writing styles and characters that the training never sees.
- One in five combinations of two or three acts is only in the test (`family: new`).

Written before training, not to be lowered afterwards. The full training goes ahead if, on the test seasons:

| Measure | Go ahead |
| --- | --- |
| F1 of the acts | >= 0.85, and 10 points above the base model |
| F1 of the acts, new combinations | >= 0.80 |
| Promise the player did not make | <= 3 % |
| Reply good at the first try (guard) | >= 80 % |

The gates of the published model are the ones of GESTION-VIVA 8.8 and stay as they are.

### What was run, and the result

The user asked for an answer within the hour, so the set was cut before any result was seen: 378 examples to train (283 messages, 95 replies), 26 to validate, 133 to test (67 messages, 66 replies), three epochs. The thresholds did not move.

| Measure | Base | Trained | Go ahead | |
| --- | --- | --- | --- | --- |
| F1 of the acts (95 % interval) | 0.24 | 0.74 (0.62-0.83) | >= 0.85 and +10 points | **no** |
| F1, new combinations (7 messages: a hint, no more) | 0.35 | 0.92 | >= 0.80 | yes |
| Promise the player did not make | 0/67 | 1/67 = 1.5 % | <= 3 % | yes |
| Reply good at the first try | 24/66 = 36 % | 51/66 = 77 % | >= 80 % | **no** |
| Pieces copied word for word | 37 % | 98.5 % | - | |

- Understanding still mixes up small talk, unclear and off-topic messages, the ones with fewest examples. Some test messages are arguable even for a person.
- The guard checks marks and words, not sense: replies that pass it can still say something odd ("Con {year} por delante"). 95 replies are too few, and a person has to read them.
- On the 30 driver messages of the bench, F1 goes from 0.42 to 0.79. Eleven of them hold `propose`, an act a driver conversation does not have in the game, so that figure is not a clean one.

### In the local game

`npm start` offers this adapter in Settings: `devAdapter` of `dialogue-model.json`, served from `overcut/frontend/public/manager-llm/<hash>/` (ignored by git). A published page still offers nothing: `dialogue-release.json` stays `off` until the gates pass. Files in the private release `dialogue-20261227-trial` of `heg15220/overcut-manager-assets`.

### Next, to make it better

1. Run the whole plan: `generate.py --plan plan.jsonl --out worded.jsonl` (534 conversations, about 3.5 h). `fast.jsonl.texts` holds what is already worded.
2. More examples where it fails: `small_talk`, `unclear`, `off_topic`, `pause` and `apologise`, and messages that are close to two of them.
3. At least a thousand replies, most with two or three marks: `slot_missing` is the main error, `{promise}` and `{part}` above all.
4. Check sense, not only marks: paint the line with its values and reject the ones that do not hold together. Read 50 by hand each time.
5. Clean the test by hand, with at least 200 messages: some labels are arguable. Do not touch the thresholds.
6. Add promises that are denied, conditional or impossible, and off-topic orders inside a normal message.
7. Only when driver conversations pass, the other nine types (GESTION-VIVA 8.4).
