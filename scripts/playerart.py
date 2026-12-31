"""Cuts player posters out of big drawings and writes the pictures (public/f/) and src/playerart.data.ts (their jerseys), which src/playerart.ts draws. Needs pillow, numpy, scipy, scikit-image.

    python3 scripts/playerart.py <folder>

The folder is kept in the project files (nba-kb/player-art/round2): players.json is the whole set, [[player_id, key, name, team]], and big/KEY.jpg is one drawing about 840 pixels wide: a head on flat light blue
in a flat green jersey with a darker green trim. The blue and the greens come out clear and the jersey and its trim are kept as paths, so the page draws them in the colors of the team he is on today
and a trade needs no new drawing (the team in players.json is only for previews). A picture that is live and changes needs a new number in src/playerart.ts first, because the files carry it: REDRAWN for one man, ART_V for the whole set.

    A head coach is minus his ESPN id: [-425, "steve-kerr", "Steve Kerr", 9]; the coaches' folder is nba-kb/people-pictures/coaches/round.
    A voice from the shows is minus a billion minus his place in src/voiceface.data.ts: [-1000000031, "nate-duncan", "Nate Duncan", 0]; their folder is nba-kb/people-pictures/media.

    python3 scripts/playerart.py <folder> 62     only these player_ids; everyone else's pictures and paths stay as they are
"""
import glob, json, os, re, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.measure import approximate_polygon, find_contours

SRC, OUT = sys.argv[1].rstrip("/") + "/", "public/f"
TS = open("src/playerart.ts").read(); V = re.search(r"ART_V = (\d+)", TS)[1]
REDRAWN = dict(re.findall(r'(-?\d+)"?: (\d+)', re.search(r"REDRAWN[^=]*= \{(.*?)\}", TS)[1])); ver = lambda pid: REDRAWN.get(str(pid), V)
VOICE = 10 ** 9  # a head coach is minus his ESPN id (coachPid), a voice from the shows is below minus this (voicePid)
file = lambda pid: f"v{-int(pid) - VOICE}" if int(pid) < -VOICE else f"c{-int(pid)}" if int(pid) < 0 else pid
SMALL, LARGE = 288, 720  # as saved: 96 px on a phone with 3 dots a pixel, and 240 px
LIGHT = {"jokic", "flagg", "luka", "kessler", "franz", "lauri", "clingan", "sengun", "chet", "grayson", "huerter", "jaku", "gillespie", "spencer", "svi", "sabonis", "buzelis", "wolf", "scheierman", "podz", "merrill", "laravia", "braun", "larsson", "drobinson", "poeltl", "hartenstein", "stirtz", "hauser", "kalkbrenner", "ajgreen", "wade", "kornet", "kennard", "mamu", "strus", "hugo", "dick", "mowagner", "kolek", "huff", "bogdan", "bradensmith", "landale", "gnelson", "filipowski", "mcconnell", "nurkic", "dix", "steinbach", "carlson", "matkovic", "potter", "post", "topic", "zcollins", "rsheppard", "knueppel", "divincenzo", "porzingis", "krejci", "veesaar", "saunders", "penda", "barnhizer"}  # brown or fair hair: a gap in it is less dark
PALE = {"huerter", "spencer", "saunders", "steinbach"}  # sky inside the hair drawn nearly white
BROWN = {"mcbride", "jakobig"}  # a brown afro: the sky in its tips is found beside brown, not only beside black
HOLES = {"watkins", "derozan", "kpj", "bones", "dort", "oubre", "vassell"}  # the same between dark braids and curls
CROP = {}  # for a man drawn from farther away, closer by hand: name: (x, y, size inside the tile)
def tile(n):
    a = np.asarray(Image.open(f"{SRC}big/{n}.jpg").convert("RGB")).astype(int); s = (a[..., 2] - a[..., 0] > 18) & (a[..., 2] > 200)
    top = s[:, 300:600].mean(1); y = int(np.argmax(top > .5)); left = s[60:300, :].mean(0); x = int(np.argmax(left > .5))
    t = Image.open(f"{SRC}big/{n}.jpg").convert("RGB").crop((x + 4, y + 4, x + 836, y + 836))
    if n in CROP: a, b, c = CROP[n]; t = t.crop((a, b, a + c, b + c)).resize((832, 832), Image.LANCZOS)
    return np.asarray(t).astype(float)
def path(m):
    H = m.shape[0]; m = np.pad(np.vstack([m, np.repeat(m[-3:-2], 14, 0)]), 1).astype(float); out = ""
    for c in find_contours(nd.gaussian_filter(m, 1.5), .5):
        c = approximate_polygon(c, .7)
        if len(c) > 6: out += "M" + "L".join(f"{(x - .5) / H * 100:.1f} {(y - .5) / H * 100:.1f}" for y, x in c[:-1]) + "Z"
    return out
def cut(job):
    pid, n, name = job
    p = tile(n); R, G, B = p[..., 0], p[..., 1], p[..., 2]; H, W = R.shape; row = np.arange(H)[:, None]
    sky = (B - R > 20) & (B > 200) & (G > 175)
    if n in PALE: sky |= (np.minimum(R, B) > 176) & (B - R > -38) & (row < H * .24) & (nd.distance_transform_edt(~sky) < 30)
    lab, k = nd.label(sky); sz = nd.sum(sky, lab, range(1, k + 1)); keep = set(np.unique(np.r_[lab[0], lab[:H * 7 // 10, 0], lab[:H * 7 // 10, -1]])) - {0}
    tone = np.median(p[sky], 0) if sky.any() else np.zeros(3)
    for i, o in enumerate(nd.find_objects(lab)):
        cy, cx = (o[0].start + o[0].stop) / 2 / H, (o[1].start + o[1].stop) / 2 / W
        if sz[i] > 25 and not (.3 < cy < .62 and .25 < cx < .78): keep.add(i + 1)
        elif sz[i] > 60 and np.abs(np.median(p[o][lab[o] == i + 1], 0) - tone).max() < 14: keep.add(i + 1)  # sky between a braid and the neck: the very same blue, which no eye is
    sky = np.isin(lab, list(keep))
    if n in HOLES:
        x = np.arange(W)[None]; pale = (p.min(-1) > 150) & (B - R > -60) & ~((row > H * .27) & (row < H * .72) & (x > W * .27) & (x < W * .74)) & (row < H * .85)
        l, q = nd.label(pale & ~sky); rim = nd.uniform_filter((p.max(-1) < 95).astype(float), 25)
        for i in range(1, q + 1):
            m = l == i
            if 12 < m.sum() < 1500 and rim[m].mean() > .2: sky |= nd.binary_dilation(m, iterations=1)
    mx = p.max(-1); lo, hi = (125, 150) if n in LIGHT else (100, 110) if n in BROWN else (70, 75)
    def big(m, least):
        l, q = nd.label(m); s = nd.sum(m, l, range(1, q + 1)); return np.isin(l, [i + 1 for i, v in enumerate(s) if v >= least])
    band = nd.binary_dilation(big(nd.binary_opening((p.min(-1) > 185) & (B - R < 14) & (row < H * .55), iterations=4), 2500), iterations=14)
    # sky seen through curls, braids and stray beard hairs is pale and cool, never warm like a highlight: it goes clear by how much sky is in it, over the hair color beside it
    ds0 = nd.distance_transform_edt(~sky); dark = nd.uniform_filter((mx < lo + 15).astype(float), 31) > .2; cx = np.arange(W)[None]
    if n not in LIGHT: dark |= (nd.uniform_filter((mx < lo + 15).astype(float), 71) > .25) & (ds0 < 18) & (row < H * .42)  # the tips of a loose afro have little dark around them
    eyes = (row > H * .3) & (row < H * .62) & (cx > W * .25) & (cx < W * .78)
    gap = ~sky & ~band & dark & (B - R > np.where(ds0 < 22, -26, -7)) & (G - np.maximum(R, B) < 6) & (mx > 92) & (row < H * .82) & (ds0 < np.where(eyes, 12, 45))
    see = np.where(gap, np.clip((mx - 92) / 118, 0, 1), 0)
    if gap.any(): ix = nd.distance_transform_edt(nd.binary_dilation(gap, iterations=1) | sky | (mx > hi), return_distances=False, return_indices=True); g2 = gap | (nd.binary_dilation(gap, iterations=2) & ~sky & (mx > hi) & (B - R > -14)); p[g2] = p[ix[0], ix[1]][g2]
    if n == "bane":
        m = np.zeros((H, W)); m[int(H * .38):int(H * .62), int(W * .34):int(W * .76)] = 1; soft = np.stack([nd.median_filter(p[..., i], 15) for i in range(3)], -1); dot = soft.mean(-1) - p.mean(-1); w = (m * (dot > 8) * (dot < 75) * (soft.mean(-1) > 120))[..., None] * .55; p = p * (1 - w) + soft * w
    R, G, B = p[..., 0], p[..., 1], p[..., 2]
    green = big((G - np.maximum(R, B) > 22) & (row > H * (.5 if pid < 0 else .66)), 60); hole = sky | green  # a coach's collar stands higher than a jersey
    dh = nd.distance_transform_edt(~hole); man = (dh > 5) | (~hole & (p.max(-1) < 80)) | (band & (dh > 1.5)); far, idx = nd.distance_transform_edt(~man, return_indices=True); F = p[idx[0], idx[1]]
    ih = nd.distance_transform_edt(~hole, return_distances=False, return_indices=True); K = p[ih[0], ih[1]]
    d = F - K; a = np.clip(((p - K) * d).sum(-1) / np.maximum((d * d).sum(-1), 1), 0, 1); a = np.clip((a - .15) / .7, 0, 1); a[hole] = 0; a[man] = 1; a = np.minimum(a, 1 - see)
    seam = nd.binary_dilation(green, iterations=4) & nd.binary_dilation(sky, iterations=4) & (far > 3); a[seam] = 0
    calm = nd.uniform_filter((mx < lo + 15).astype(float), 41) < .3; a = np.where(calm | nd.binary_dilation(band & ~sky, iterations=6), nd.gaussian_filter(nd.median_filter(a, 9), .9), a)
    l, q = nd.label(a > .25); s = nd.sum(a > .25, l, range(1, q + 1)); a[np.isin(l, [i + 1 for i, v in enumerate(s) if v < 90])] = 0
    rgb = np.where(man[..., None], p, F)
    if n not in LIGHT:  # what is left of the sky in the tips of dark curls is pale and gray: it takes the color of the hair beside it
        top = rgb.max(-1); dark = top < lo + 15; tip = (a > 0) & (nd.distance_transform_edt(a > .3) < 18) & (row < H * .8) & (top > 84) & (rgb[..., 2] - rgb[..., 0] > -34) & ~nd.binary_dilation(band, iterations=10) & (nd.uniform_filter(dark.astype(float), 61) > .22)
        tip = nd.binary_dilation(tip, iterations=2) & (rgb[..., 2] - rgb[..., 0] > -45) & ~dark
        if tip.any() and dark.any(): ix = nd.distance_transform_edt(~dark | (nd.distance_transform_edt(a > .3) < 3), return_distances=False, return_indices=True); rgb[tip] = rgb[ix[0], ix[1]][tip]
    # his shoulders run off the drawing. On a page he stands on open color, so each one is rounded off into an arm, with the outline the rest of him has
    r = H * .085; x, y = cx.repeat(H, 0), H - 1 - row.repeat(W, 1); far_in = np.full((H, W), 99.)
    for side in (x, W - 1 - x):
        t = (~sky)[:, int(r) if side is x else W - 1 - int(r)][int(H * .7):]; h = max(t.sum(), 1)
        d = 1 - np.hypot(np.clip(r - side, 0, None) / r, y / h); m = (side < r) & (y < h); far_in[m] = d[m] * min(r, h)
    a = a * np.clip(far_in + .5, 0, 1); rgb = rgb * (1 - .55 * np.clip(3.5 - far_in, 0, 1))[..., None]; off = far_in < 0
    # the jersey runs a little under his skin, never out over the sky; its trim is the darker green
    ds = nd.distance_transform_edt(~sky); jer = green | (seam & (nd.distance_transform_edt(~green) <= ds)); under = lambda m, i: m | (nd.binary_dilation(m, iterations=i) & (ds > 5) & ~green)
    lum = nd.gaussian_filter(np.where(green, G, 0), 1.2) / np.maximum(nd.gaussian_filter(green.astype(float), 1.2), .01); ij = nd.distance_transform_edt(~green, return_distances=False, return_indices=True)
    dk = big(nd.binary_opening(green & (lum < 146), iterations=2), 500)
    if dk.sum() < .3 * green.sum():  # drawn without a trim, or with only a dark line around the jersey: the same thin edge along his neck and arms as everyone else's, never along hair
        skin = big(nd.binary_opening(~green & ~sky & (p.max(-1) > 105) & (R > G + 8) & (row > H * .66), iterations=4), 400); dk = green & (nd.distance_transform_edt(~skin) < H * .031)
    shape = under(jer, 6) & ~off; trim = shape & dk[ij[0], ij[1]]
    soft = np.dstack([rgb * a[..., None], a * 255]).clip(0, 255); S = 720
    c = [np.asarray(Image.fromarray(soft[..., i].astype(np.float32)).resize((S, S), Image.LANCZOS)) for i in range(4)]; al = c[3].clip(0, 255)
    him = Image.fromarray(np.dstack([np.where(al > 2, c[i] * 255 / np.maximum(al, 1), 0) for i in range(3)] + [al]).clip(0, 255).astype(np.uint8), "RGBA")
    for px, tag in ((SMALL, ""), (LARGE, "-big")):
        him.resize((px, px), Image.LANCZOS).save(f"{OUT}/player-{file(pid)}{tag}-{ver(pid)}.webp", "WEBP", quality=82, alpha_quality=80, method=6)
    return pid, name, path(shape), path(trim)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = set(map(int, sys.argv[2:])); DATA = "src/playerart.data.ts"
    with Pool() as pool: made = pool.map(cut, [(p, k, n) for p, k, n, _ in json.load(open(SRC + "players.json")) if not only or p in only])
    rows = {int(m[1]): m[0] for m in re.finditer(r'^  "?(-?\d+)"?: \[.*$', open(DATA).read(), re.M)} if only else {}
    rows.update({pid: f'  {pid if pid > 0 else chr(34) + str(pid) + chr(34)}: ["{a}", "{b}"], // {name}' for pid, name, a, b in made})
    for f in glob.glob(OUT + "/player-*.webp"):
        m = re.search(r"player-([cv]?)(\d+)(?:-big)?-(\d+)\.webp$", f); who = {"": 1, "c": -1, "v": -1}[m[1]] * int(m[2]) - (VOICE if m[1] == "v" else 0)
        if m[3] != ver(who): os.remove(f)  # an older version of the same picture
    open(DATA, "w").write("/** Made by scripts/playerart.py, never by hand: each player's jersey and its darker trim as paths (a 100 by 100 square). The key is his player_id; his pictures are public/f/player-ID-*.webp. */\n"
        "export const ART: Record<number, [jersey: string, trim: string]> = {\n" + "\n".join(rows[k] for k in sorted(rows)) + "\n};\n")
    for tag in ("", "-big"):
        z = [os.path.getsize(f"{OUT}/player-{file(m[0])}{tag}-{ver(m[0])}.webp") for m in made]; print(len(made), tag or "small", sum(z) // 1024, "KB, largest", max(z) // 1024)
