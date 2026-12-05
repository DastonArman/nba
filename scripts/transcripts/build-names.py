# Builds names.json (all-time NBA players) from the nba_api package's bundled list. Run: python3 build-names.py <path to nba_api data.py>
# Data is a static snapshot; current rosters must still come from live ESPN payloads (project rule), so extra.json adds recent players.
import importlib.util, json, sys, os
spec = importlib.util.spec_from_file_location("d", sys.argv[1]); d = importlib.util.module_from_spec(spec); spec.loader.exec_module(d)
extra = json.load(open(os.path.join(os.path.dirname(__file__), "extra.json")))
names = {}
for pid, last, first, full, active in d.players: names[full] = bool(active)
for n in extra["players"]: names.setdefault(n, True)
json.dump({"players": sorted(names), "active": sorted(n for n, a in names.items() if a)}, open(os.path.join(os.path.dirname(__file__), "names.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(names), "names")
