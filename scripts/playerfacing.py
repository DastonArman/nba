"""Works out which way each player's drawing looks and writes src/playerfacing.data.ts, so two teams in one picture can face each other (src/gamebefore.ts). Run it after scripts/playerart.py: it looks only at the men who are new or drawn again.

    python3 -m venv /tmp/f && /tmp/f/bin/pip install mediapipe pillow numpy        (Linux also needs libegl1 and libgles2)
    curl -o /tmp/f/face.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
    /tmp/f/bin/python scripts/playerfacing.py /tmp/f/face.task

A man it can't read, or who looks almost straight ahead, is named and not written: look at public/f and add him by hand (npm run test:playerart fails until he is there). Dec 30 2026: all 442 read, 48 checked by eye, none wrong.
"""
import re, sys
import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V

DATA = "src/playerfacing.data.ts"
TS = open("src/playerart.ts").read(); ART_V = int(re.search(r"ART_V = (\d+)", TS)[1])
REDRAWN = {int(a): int(b) for a, b in re.findall(r'(-?\d+)"?: (\d+)', re.search(r"REDRAWN[^=]*= \{(.*?)\}", TS)[1])}; ver = lambda p: REDRAWN.get(p, ART_V)
ids = [int(x) for x in re.findall(r'^  "?(-?\d+)"?: \[', open("src/playerart.data.ts").read(), re.M)]
text = open(DATA).read(); top = text[:text.index("{\n") + 2]; have = {int(a): int(b) for a, b in re.findall(r'"?(-?\d+)"?: (-?\d+)', text[len(top):])}
have = {p: v for p, v in have.items() if p in ids}
find = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path=sys.argv[1]), num_faces=1, min_face_detection_confidence=.2, min_face_presence_confidence=.2))
for p in [p for p in ids if abs(have.get(p, 0)) != ver(p)]:
    im = Image.open(f"public/f/player-{f'v{-p - 10 ** 9}' if p < -10 ** 9 else f'c{-p}' if p < 0 else p}-big-{ver(p)}.webp").convert("RGBA"); on = Image.new("RGBA", im.size, (200, 215, 235, 255)); on.alpha_composite(im)
    r = find.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(on.convert("RGB")).copy())).face_landmarks
    side = 0 if not r else (2 * r[0][1].x - r[0][234].x - r[0][454].x) / (r[0][454].x - r[0][234].x)  # the tip of his nose between his two cheeks
    if abs(side) < .15: print("look at him yourself:", p, round(side, 2)); have.pop(p, None); continue
    have[p] = ver(p) if side > 0 else -ver(p); print(p, "right" if side > 0 else "left")
one = [f"{p}: {have[p]}" if p > 0 else f'"{p}": {have[p]}' for p in sorted(have)]
open(DATA, "w").write(top + "".join("  " + ", ".join(one[i:i + 20]) + ",\n" for i in range(0, len(one), 20)) + "};\n")
