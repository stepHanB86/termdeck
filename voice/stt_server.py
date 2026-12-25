"""termdeck – lokale Spracherkennung (faster-whisper).

Läuft als Hintergrundprozess von termdeck. Protokoll: JSON-Zeilen über stdin/stdout.
  Eingabe:  {"id": 1, "audio": "<base64: float32 mono 16 kHz>", "language": "de"}
  Ausgabe:  {"id": 1, "text": "...", "ms": 1234}   bzw.  {"id": 1, "error": "..."}
Beim Start: {"ready": true, "model": "small"} sobald das Modell geladen ist.
"""
import base64
import json
import os
import re
import sys
import time
from difflib import SequenceMatcher

import numpy as np
from faster_whisper import WhisperModel

MODEL = os.environ.get("TERMDECK_STT_MODEL", "small")
THREADS = int(os.environ.get("TERMDECK_STT_THREADS", "0")) or max(1, (os.cpu_count() or 4) // 2)
# Fachbegriffe, die beim Diktieren an Agents oft vorkommen – verbessert die Schreibweise
PROMPT = os.environ.get(
    "TERMDECK_STT_PROMPT",
    "Terminal, Claude, Codex, Git, Commit, Push, Branch, npm, README, JavaScript, Python, Datei, Ordner.",
)


def send(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


class Unclear(Exception):
    """Es wurde gesprochen, aber nichts Verlässliches verstanden."""


SMALL = set("der die das den dem des ein eine einen und oder ist sind war in im an am auf aus von vom zu zum zur mit für es er sie ich du wir ihr mal bitte namen".split())


def tokens(text):
    return re.findall(r"[a-zäöüß0-9]+", (text or "").lower())


def looped(text):
    """Dieselben ein bis sechs Wörter mehrmals direkt hintereinander: So redet niemand, so hängt Whisper."""
    w = tokens(text)
    for n in range(1, 7):
        run = 0
        for i in range(n, len(w)):
            run = run + 1 if w[i] == w[i - n] else 0
            # „nein, nein, nein“ sagt man; ab vier Mal ein Wort oder drei Mal eine Wortgruppe ist es eine Schleife
            if run >= n * (3 if n == 1 else 2):
                return True
    return False


def parroted(text, words):
    """Besteht das Ergebnis fast nur aus der mitgegebenen Namensliste?"""
    known, w = set(tokens(words)), [x for x in tokens(text) if x not in SMALL]
    return bool(w) and sum(x in known for x in w) >= 0.75 * len(w)


def alike(a, b):
    return SequenceMatcher(None, " ".join(tokens(a)), " ".join(tokens(b))).ratio()


def recognize(model, audio, req):
    """Erst mit Namensliste (bessere Schreibweise). Klingt das Ergebnis nach vorgesagter Liste, Schleife oder Raten,
    entscheidet ein zweiter Anlauf ohne Liste. Ist auch der unbrauchbar, wird das gemeldet, statt etwas zu erfinden"""
    lang = req.get("language") or None
    words = " ".join(x for x in (PROMPT, req.get("words")) if x)

    def run(**kw):
        segments, _info = model.transcribe(audio, language=lang, condition_on_previous_text=False, vad_filter=True, **kw)
        segments = [(s.text.strip(), s.avg_logprob) for s in segments if s.text.strip()]
        if os.environ.get("TERMDECK_STT_DEBUG"):
            print(segments, file=sys.stderr, flush=True)
        return segments

    def solid(seg, least=-0.8):
        return seg[1] > least and not looped(seg[0]) and not parroted(seg[0], words)

    join = lambda segments: " ".join(t for t, _ in segments).strip()

    # Whisper fasst 448 Zeichenstücke, bis zu 227 davon belegt die Namensliste. Mehr zusammen ist ein Fehler, keine Kürzung.
    # Die Begrenzung verhindert, dass es sich bei undeutlicher Sprache in Wiederholungen verrennt und minutenlang rechnet
    limit = min(216, int(min(30, len(audio) / 16000) * 9 + 24))
    named = []
    try:
        named = run(beam_size=int(req.get("beam", 5)), initial_prompt=words, temperature=[0.0, 0.4], max_new_tokens=limit)
        if not audio.size or (named and all(solid(x) for x in named) and not looped(join(named))):
            return join(named)
    except Exception as e:
        print("Erster Anlauf gescheitert:", e, file=sys.stderr, flush=True)
    free = run(beam_size=5, temperature=[0.0, 0.4], max_new_tokens=limit)
    if not free and not named:
        return ""
    a, b = join(named), join(free)
    # Sagt der freie Anlauf dasselbe, war es wirklich gesprochen; dann stimmt mit Liste die Schreibweise
    if a and b and not looped(a) and min(x[1] for x in named) > -0.9 and alike(a, b) >= 0.6:
        return a
    good = [x for x in free if x[1] > -0.8 and not looped(x[0])]
    if free and len(good) == len(free) and not looped(b):
        return b
    # Langes Diktat mit einer schlechten Stelle: das Verstandene behalten, die Lücke zeigen
    if len(tokens(join(good))) >= max(12, 0.6 * len(tokens(b))) and not looped(join(good)):
        return re.sub(r"(?:\[…\] ?)+", "[…] ", " ".join(x[0] if x in good else "[…]" for x in free)).strip()
    raise Unclear("" if looped(b) or parroted(b, words) else b)


def main():
    try:
        model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=THREADS)
    except Exception as e:  # z. B. Modell nicht heruntergeladen und offline
        send({"ready": False, "error": str(e)})
        return
    send({"ready": True, "model": MODEL})
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = {}
        try:
            req = json.loads(line)
            audio = np.frombuffer(base64.b64decode(req["audio"]), dtype=np.float32)
            t = time.time()
            # Leise Aufnahmen anheben; einzelne Knackser zählen dabei nicht als Lautstärke
            if audio.size:
                audio = np.clip(audio * min(12.0, max(1.0, 0.6 / max(1e-4, float(np.percentile(np.abs(audio), 99.7))))), -1, 1)
            text = recognize(model, audio, req)
            send({"id": req.get("id"), "text": text, "ms": int((time.time() - t) * 1000)})
        except Unclear as e:  # nichts erfinden: der Text bleibt leer, die Vermutung wird nur zum Nachfragen gezeigt
            send({"id": req.get("id"), "text": "", "unclear": True, "guess": str(e)[:300]})
        except Exception as e:
            send({"id": req.get("id"), "error": str(e)})


if __name__ == "__main__":
    main()
