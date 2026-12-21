"""Fetch only the pinned evaluation inputs and the stdlib part of PolicyEngine's adapter."""

import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
ADAPTER = CACHE / "adapter"
LOCK = json.loads((ROOT / "adapter.lock.json").read_text())
CORPUS = CACHE / "ty24"


def download(url, path, digest):
    if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
        return
    for attempt in range(3):
        try:
            with urlopen(url, timeout=30) as response:
                data = response.read()
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Checksum mismatch for {path.name}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def check_adapter():
    for name, digest in LOCK["files"].items():
        path = ADAPTER / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Missing or modified {name}. Run python fixtures.py")


def fetch():
    base = "https://raw.githubusercontent.com"
    upstream = f"{base}/PolicyEngine/policyengine-taxcalcbench/{LOCK['revision']}"
    for name, digest in LOCK["files"].items():
        download(f"{upstream}/{name}", ADAPTER / name, digest)

    check_adapter()
    # Load the pinned verifier only after checking the adapter against the lock.
    from adapter import corpus

    upstream = f"{base}/column-tax/tax-calc-bench/{corpus.REVISION}/tax_calc_bench/ty24/test_data"

    def fetch_case(item):
        case, files = item
        for name, digest in files.items():
            download(f"{upstream}/{case}/{name}", CORPUS / case / name, digest)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(fetch_case, json.loads(corpus.MANIFEST.read_text()).items()))
    print(f"Verified {len(corpus.verified_cases(CORPUS))} TY24 cases")


if __name__ == "__main__":
    fetch()
