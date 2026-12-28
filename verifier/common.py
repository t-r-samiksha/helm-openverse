"""Shared: Adaption client, prices, polite pacing and a spending ledger.

Every paid call goes through ask(), which records its cost in data/ledger.jsonl
and refuses to run once the project-wide limit below is reached.
"""
import json, os, threading, time
from pathlib import Path
from adaption import Adaption, APIConnectionError, InternalServerError, RateLimitError

HERE = Path(__file__).parent
LEDGER = HERE / "data" / "ledger.jsonl"
TOTAL_LIMIT = 5.0  # credits, across all scripts and all days. Raise only on purpose.

# docs.adaptionlabs.ai/inference-stacks/models, read 2026-12-28
PRICES = {
    "gemma-4-31b-it": (0.09, 0.34),
    "gemma-4-26b-a4b-it": (0.077, 0.26),
    "qwen4-35b-a3b": (0.06, 0.36),
    "glm-5.3-flash": (0.15, 0.50),
    "deepseek-v4.1-flash-1017": (0.30, 1.20),
    "nemotron-SEA-LION-v4.8-120b-a12b": (0.08, 0.45),
    "qwen3.5-397b": (0.55, 3.50),
}




class OutOfBudget(Exception):
    pass


def spent_so_far():
    if not LEDGER.exists():
        return 0.0
    return sum(json.loads(l)["credits"] for l in LEDGER.read_text("utf-8").splitlines() if l.strip())


class Client:
    """One request every `gap` seconds; slows down whenever Adaption says so."""

    def __init__(self, job, max_credits, gap=3.0, timeout=90):
        env = HERE.parent / "helm-web" / ".env.local"
        if "ADAPTION_API_KEY" not in os.environ and env.exists():
            for line in env.read_text("utf-8-sig").splitlines():
                k, _, v = line.partition("=")
                if k.strip() == "ADAPTION_API_KEY":
                    os.environ["ADAPTION_API_KEY"] = v.strip().strip("\"'")
        self.api = Adaption(timeout=timeout, max_retries=0)
        self.job, self.max, self.gap, self.spent = job, max_credits, gap, 0.0
        self.before, self.next, self.lock = spent_so_far(), 0.0, threading.Lock()

    def _wait_turn(self):
        with self.lock:
            at = max(time.time(), self.next)
            self.next = at + self.gap
        time.sleep(max(0, at - time.time()))

    def ask(self, model, prompt, max_tokens, temperature=0.0):
        pin, pout = PRICES[model]
        for attempt in range(6):
            if self.spent >= self.max or self.before + self.spent >= TOTAL_LIMIT:
                raise OutOfBudget()
            self._wait_turn()
            try:
                r = self.api.chat.completions.create(model=model, messages=[{"role": "user", "content": prompt}],
                                                     temperature=temperature, max_tokens=max_tokens)
            except (RateLimitError, APIConnectionError, InternalServerError) as e:
                if attempt == 5:
                    raise
                with self.lock:
                    if isinstance(e, RateLimitError):
                        self.gap = min(self.gap * 1.2, 12)
                    self.next = max(self.next, time.time() + 10 * (attempt + 1))
                continue
            c = (r.usage.prompt_tokens * pin + r.usage.completion_tokens * pout) / 1e6
            with self.lock:
                self.spent += c
                with LEDGER.open("a", encoding="utf-8") as f:
                    f.write(json.dumps({"at": time.strftime("%Y-%m-%d %H:%M:%S"), "job": self.job, "model": model,
                                        "in": r.usage.prompt_tokens, "out": r.usage.completion_tokens, "credits": round(c, 6)}) + "\n")
            return r.choices[0].message.content or ""


def parse(text):
    return json.loads(text[text.index("{"): text.rindex("}") + 1])
