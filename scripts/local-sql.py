#!/usr/bin/env python3
"""Run SQL against the local wrangler D1 file (much faster than `wrangler d1 execute`). Prints the last statement's rows as JSON. Foreign keys on, like D1."""
import sqlite3, glob, json, sys
def has_items(p):
    k = sqlite3.connect(p)
    try: return k.execute("SELECT 1 FROM sqlite_master WHERE name = 'items'").fetchone() is not None
    finally: k.close()
files = glob.glob('.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite')
f = next((p for p in files if has_items(p)), files[0])  # the stats database is a second local file
c = sqlite3.connect(f, isolation_level=None); c.row_factory = sqlite3.Row
c.execute("PRAGMA foreign_keys = ON"); c.execute("PRAGMA busy_timeout = 20000")
sql = open(sys.argv[1]).read(); buf = ""; rows = []
c.execute("BEGIN")
try:
    for part in sql.split(";"):
        buf += part + ";"
        if buf.strip() in (';', '') :
            buf = ""; continue
        if sqlite3.complete_statement(buf):
            cur = c.execute(buf); rows = [dict(r) for r in cur.fetchall()] if cur.description else []; buf = ""
    c.execute("COMMIT")
except Exception as e:
    c.execute("ROLLBACK"); print(f"SQL ERROR: {e}", file=sys.stderr); sys.exit(1)
print(json.dumps(rows))
