#!/usr/bin/env python3
"""Runs on the Mac. Two jobs, both safe to repeat and to interrupt:
  up    copy each posted episode's transcript, speaker labels, posted text and hand fixes to the site's private storage (only new or changed files)
  down  copy the newest database backup to this Mac, check every file against the backup's own fingerprints, keep the last 4
Each run tells the site how it went, so a failed or missed one is mailed.
Usage: copies.py up <pilot folder> [--dry-run]   |   copies.py down <backup folder>
"""
import gzip, hashlib, json, os, shutil, sys, time, urllib.error, urllib.parse, urllib.request

BASE = os.environ.get("NBA_BASE", "https://dastonarman.com")
TOKEN = os.environ.get("NBA_TOKEN") or open(os.path.expanduser("~/.config/nba-whisper/token")).read().strip()
LIMIT = 40 * 1024 * 1024   # the site refuses larger files


def call(path, data=None, tries=4, method=None):
    for i in range(tries):
        try:
            req = urllib.request.Request(BASE + path, data=data, method=method or ("PUT" if data is not None else "GET"),
                                         headers={"authorization": "Bearer " + TOKEN, "content-type": "application/json", "user-agent": "nba-copies/1"})
            return urllib.request.urlopen(req, timeout=300).read()
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code < 500 and e.code != 429 or i == tries - 1:
                raise
            time.sleep(5 * 2 ** i)


def up(pairs, state_path, dry=False):
    """pairs: (episode id, "asr" or "labels", file). What was sent is remembered by fingerprint, so a second run sends nothing."""
    state = json.load(open(state_path)) if os.path.exists(state_path) else {}
    sent = skipped = size = 0
    too_big = []
    for ext, kind, path in pairs:
        body = open(path, "rb").read()
        sha = hashlib.sha256(body).hexdigest()
        if state.get(f"{ext}|{kind}") == sha:
            skipped += 1
            continue
        if len(body) > LIMIT:
            too_big.append(path)
            continue
        size += len(body)
        sent += 1
        if dry:
            continue
        got = json.loads(call(f"/api/kb/artifact?id={urllib.parse.quote(ext, safe='')}&kind={kind}", body))
        if got.get("sha256") != sha:
            raise SystemExit(f"stored copy differs: {path} {got}")
        state[f"{ext}|{kind}"] = sha
        with open(state_path + ".tmp", "w") as f:
            json.dump(state, f)
        os.replace(state_path + ".tmp", state_path)
    print(json.dumps({"dry_run": dry, "sent": sent, "already_there": skipped, "mb": round(size / 1e6, 1), "too_big": too_big}))


def down(root):
    root = os.path.expanduser(root)
    files = json.loads(call("/api/kb/backup"))["files"]
    if not files:
        raise SystemExit("no finished backup yet")
    day = max(f["key"].split("/")[2] for f in files)
    done, part = os.path.join(root, day), os.path.join(root, day + ".part")
    if os.path.exists(done):
        print(json.dumps({"day": day, "already_here": True}))
        return
    for f in files:
        to = os.path.join(part, *f["key"].split("/"))
        if os.path.exists(to) and os.path.getsize(to) == f["size"]:
            continue
        os.makedirs(os.path.dirname(to), exist_ok=True)
        body = call("/api/kb/backup?key=" + urllib.parse.quote(f["key"], safe=""))
        with open(to, "wb") as out:
            out.write(body)
    rows = checked = 0
    for f in files:
        if not f["key"].endswith("/manifest.json"):
            continue
        m = json.load(open(os.path.join(part, *f["key"].split("/"))))
        for t in m["tables"]:
            for c in t["chunks"]:
                raw = gzip.open(os.path.join(part, *c["key"].split("/"))).read()
                if hashlib.sha256(raw).hexdigest() != c["sha"]:
                    raise SystemExit(f"damaged file: {c['key']} (delete {part} and run again)")
                checked += 1
            rows += t["rows"]
    os.rename(part, done)
    for old in sorted(d for d in os.listdir(root) if len(d) == 10 and d[:2] == "20")[:-4]:
        shutil.rmtree(os.path.join(root, old))
    print(json.dumps({"day": day, "files": len(files), "checked": checked, "rows": rows, "mb": round(sum(f["size"] for f in files) / 1e6, 1)}))


def find(pilot):
    """The files of each posted episode. meta.json holds its id; engine.txt says which transcript was posted (none = whisper)."""
    for d in sorted(os.listdir(pilot)):
        here = os.path.join(pilot, d)
        if not os.path.exists(os.path.join(here, "posted.json")):
            continue
        try:
            ext = json.load(open(os.path.join(here, "meta.json")))["external_id"]
        except (OSError, KeyError, ValueError, TypeError) as e:
            print(f"skipped {d}: no episode id ({type(e).__name__})", file=sys.stderr)
            continue
        engine = os.path.join(here, "engine.txt")
        parakeet = os.path.exists(engine) and open(engine).read().strip().startswith("parakeet")
        files = {"asr": "parakeet.json" if parakeet else "whisper.json",
                 "labels": "out/labeled.checked.json",
                 "ingest": "ingest.json",          # exactly what was posted, after ad rules and name fixes
                 "overrides": "overrides.json"}    # fixes made by hand; few episodes have them
        for kind, name in files.items():
            if os.path.exists(os.path.join(here, name)):
                yield ext, kind, os.path.join(here, name)
            elif kind != "overrides":
                print(f"missing {d}/{name}", file=sys.stderr)


def report(job, status, detail=""):
    """Tells the site how a run went. The watchdog there mails a failed run, and a run that never came."""
    try:
        call("/api/heartbeat", json.dumps({"source": "mac-copy-" + job, "status": status, "detail": detail[-500:]}).encode(), method="POST")
    except Exception as e:   # the copy itself matters more than the report
        print(f"could not report to the site: {e}", file=sys.stderr)


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("up", "down"):
        raise SystemExit(__doc__)
    job, dry = sys.argv[1], "--dry-run" in sys.argv
    try:
        if job == "up":
            folder = os.path.expanduser(sys.argv[2])
            up(find(folder), os.path.join(folder, ".copied.json"), dry)
        else:
            down(sys.argv[2])
    except BaseException as e:
        report(job, "failed", f"{type(e).__name__}: {e}")
        raise
    if not dry:
        report(job, "ok")
