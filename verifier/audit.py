"""A second, different AI model double-checks every answer before it is used.

An item survives only if the checker, shown the meeting and the item but not
the first model's answer, independently agrees with it.

    python verifier/audit.py verifier/data/raw_a.jsonl verifier/data/raw_b.jsonl --out verifier/data/audited.jsonl --max-credits 1
"""
import argparse, collections, json, random, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from common import Client, parse

PROMPT = """Below is a meeting and numbered statements about it. For each statement decide:
"yes" - the meeting shows this was agreed or committed to, and every detail in the statement (person, deadline, amount) is right
"no" - it was rejected, left undecided, or never agreed
"wrong" - it was agreed but a detail in the statement is wrong, or not stated in the meeting
Be strict. The meeting may mix English with Hindi or Tamil.
Return ONLY JSON like {{"1":"yes","2":"no"}} covering every number.

<meeting>
{transcript}
</meeting>

{claims}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--max-credits", type=float, required=True)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--model", default="qwen4-35b-a3b")
    ap.add_argument("--seconds", type=int, default=1500)
    a = ap.parse_args()
    out = Path(a.out)
    have = {json.loads(l)["id"] for l in out.read_text("utf-8").splitlines()} if out.exists() else set()
    meetings = [json.loads(l) for f in a.files for l in Path(f).read_text("utf-8").splitlines()]
    meetings = [m for m in meetings if m["id"] not in have][: a.limit]
    c, start, tally = Client("audit", a.max_credits), time.time(), collections.Counter()

    def check(m):
        if time.time() - start > a.seconds:
            return None
        claims = [("item", i) for i in m["items"]] + [("dropped", d) for d in m.get("dropped", [])]
        random.Random(m["id"]).shuffle(claims)  # position must not give the answer away
        listed = "\n".join(f"{n}. {x['text']}" for n, (_, x) in enumerate(claims, 1))
        try:
            ans = parse(c.ask(a.model, PROMPT.format(transcript=m["transcript"], claims=listed), max_tokens=1500))
        except Exception as e:
            tally["error " + type(e).__name__] += 1
            return None
        keep = {"item": [], "dropped": []}
        for n, (kind, x) in enumerate(claims, 1):
            got = str(ans.get(str(n))).lower()
            tally[f"{kind}: {got}"] += 1
            if got == ("yes" if kind == "item" else "no"):
                keep[kind].append(x)
        if a.limit:
            for kind, x in claims:
                if x not in keep[kind]:
                    print(f"  rejected {kind} in {m['id']}: {x['text']} | {x['quote']}")
        return {**m, "items": keep["item"], "dropped": keep["dropped"]} if keep["item"] else None

    kept = 0
    with ThreadPoolExecutor(6) as ex, out.open("a", encoding="utf-8") as f:
        for fut in as_completed([ex.submit(check, m) for m in meetings]):
            if m := fut.result():
                kept += 1
                f.write(json.dumps(m, ensure_ascii=False) + "\n"); f.flush()
    print(f"{kept} of {len(meetings)} meetings kept", dict(tally))
    print(f"spent {c.spent:.4f} credits in {time.time() - start:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
