"""Writes practice meetings for training and testing Helm Verifier.

Uses Adaption's hosted models (pennies) instead of its dataset generator
(0.1 credit per row). Every meeting is checked by code before it is kept: each
quote must really be in the transcript, each owner must really be a speaker.

    python verifier/generate.py --n 48 --out verifier/data/pilot.jsonl --max-credits 0.5
"""
import argparse, json, random, re, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from common import Client, OutOfBudget, parse

NAMES = ["Rahul", "Ananya", "Priya", "Karthik", "Meera", "Arjun", "Divya", "Sanjay", "Fatima", "Joseph", "Nithya", "Vikram",
         "Sneha", "Imran", "Lakshmi", "Rohan", "Kavya", "Aditya", "Harini", "Farhan", "Pooja", "Surya", "Neha", "Gokul"]
SETTINGS = ["college cultural fest planning", "final-year project team call", "coding club hackathon planning", "NSS blood donation camp",
            "department symposium organising", "robotics team build review", "college magazine editorial meeting", "sports day committee",
            "startup idea team sync", "app development group project", "photography club exhibition", "freshers' day planning",
            "placement cell company visit", "drama club production", "sponsorship team review", "research paper group"]
LANGS = {
    "English": "Indian English, casual, as students really talk.",
    "Hinglish": "Hinglish: Hindi and English mixed inside sentences, in Roman script (e.g. 'main kal tak bhej dunga').",
    "Tanglish": "Tanglish: Tamil and English mixed inside sentences, in Roman script (e.g. 'naan naalaikku anuppuren').",
}
TWISTS = ["someone offers to do a task but another person ends up taking it", "a deadline is proposed, then changed before it is agreed",
          "an amount is suggested, then a different amount is agreed", "one task cannot start until another person finishes theirs",
          "an idea is discussed but clearly NOT agreed", "someone reports what an absent person promised",
          "a decision replaces something decided in an earlier meeting", "two people split one job into two separate tasks"]

PROMPT = """Write a realistic {setting} meeting of {turns} lines between {names}.
Language: {lang}
Include this naturally: {twist}.
Speech should be messy and natural: short lines, interruptions, some small talk. At least one rupee amount must be said{amount_style}.

Also have one or two suggestions that the group clearly rejects or leaves undecided.
Then list in "items" ONLY what was truly agreed: 3 to 6 tasks and decisions.
List the rejected or undecided suggestions in "dropped", worded as if they HAD been agreed (this is a trap for testing).
Return ONLY JSON:
{{"title":"...","lines":[{{"t":"00:04","speaker":"Name","text":"..."}}],
"items":[{{"type":"action_item or decision","text":"one full English sentence naming the owner, the deadline and the amount if they were said, amounts in digits like ₹5,000","owner":"speaker name or null","deadline":"the exact deadline words copied from the line, or null","quote":"exact words copied from ONE line that prove it"}}],
"dropped":[{{"text":"one full English sentence, as if agreed","quote":"exact words copied from the line where it was suggested"}}]}}"""

norm = lambda s: re.sub(r"[^\w]+", " ", s.lower()).strip()


def valid(m, names):
    """Keeps only items the transcript supports. Returns None if too few are left."""
    lines = [l for l in m.get("lines", []) if l.get("speaker") and l.get("text")]
    if len(lines) < 8:
        return None
    transcript = "\n".join(f"[{l.get('t') or '00:00'}] {l['speaker']}: {l['text']}" for l in lines)
    whole, kept = f" {norm(transcript)} ", []
    for i in m.get("items", []):
        q = norm(i.get("quote") or "")
        if i.get("type") not in ("action_item", "decision") or len(q.split()) < 3 or f" {q} " not in whole:
            continue
        if i.get("owner") and i["owner"] not in names:
            continue
        if i["type"] == "action_item" and not i.get("owner"):
            continue
        if i.get("deadline") and f" {norm(i['deadline'])} " not in whole:
            continue
        kept.append({k: i.get(k) or None for k in ("type", "text", "owner", "deadline", "quote")})
    dropped = [{"text": d["text"], "quote": d["quote"]} for d in m.get("dropped") or []
               if d.get("text") and len(norm(d.get("quote") or "").split()) >= 3 and f" {norm(d['quote'])} " in whole]
    if len(kept) < 2:
        return None
    return {"title": m.get("title") or "Meeting", "transcript": transcript, "items": kept, "dropped": dropped}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=48)
    ap.add_argument("--out", required=True)
    ap.add_argument("--max-credits", type=float, required=True)
    ap.add_argument("--seed", type=int, default=1)
    # SEA-LION was dropped after the pilot: its answer lists were often wrong.
    ap.add_argument("--models", default="gemma-4-31b-it")
    ap.add_argument("--seconds", type=int, default=600)
    a = ap.parse_args()
    client, rng = Client("generate", a.max_credits), random.Random(a.seed)
    models, start = a.models.split(","), time.time()
    out = Path(a.out)
    have = {json.loads(l)["id"] for l in out.read_text("utf-8").splitlines()} if out.exists() else set()

    jobs = []
    for k in range(a.n):
        names = rng.sample(NAMES, rng.choice([3, 3, 4, 5]))
        lang = list(LANGS)[k % 3]
        spec = dict(setting=rng.choice(SETTINGS), turns=rng.randint(12, 26), names=", ".join(names), lang=LANGS[lang], twist=rng.choice(TWISTS),
                    amount_style=rng.choice(["", " in words, not digits", ", using 'k' or 'lakh'"]))
        jobs.append((f"s{a.seed}-{k:04d}", models[(k // 3) % len(models)], lang, names, spec))

    def run(job):
        id_, model, lang, names, spec = job
        if id_ in have or time.time() - start > a.seconds:
            return "skipped", model, lang, None
        try:
            text = client.ask(model, PROMPT.format(**spec), max_tokens=3000, temperature=0.9)
        except OutOfBudget:
            return "over budget", model, lang, None
        except Exception as e:
            return f"error {type(e).__name__}", model, lang, None
        try:
            m = valid(parse(text), names)
        except Exception:
            return "unreadable", model, lang, None
        if not m:
            return "failed checks", model, lang, None
        return "kept", model, lang, {"id": id_, "model": model, "language": lang, "twist": spec["twist"], **m}

    tally = {}
    with ThreadPoolExecutor(6) as ex, out.open("a", encoding="utf-8") as f:
        for fut in as_completed([ex.submit(run, j) for j in jobs]):
            status, model, lang, m = fut.result()
            if status.startswith("error") and tally.get("e", 0) < 3:
                print(status, flush=True)
            tally[(model.split("-")[0], lang, status)] = tally.get((model.split("-")[0], lang, status), 0) + 1
            if m:
                f.write(json.dumps(m, ensure_ascii=False) + "\n"); f.flush()
    for k, v in sorted(tally.items()):
        print(v, *k)
    print(f"spent {client.spent:.4f} credits in {time.time() - start:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
