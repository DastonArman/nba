"""Cuts player posters out of a drawn sheet and writes src/playerart.data.ts and src/playerart.big.ts (the same pictures for the top of a player's page), the pictures behind src/playerart.ts. Needs pillow, numpy, scipy, scikit-image.

    python3 scripts/playerart.py <list.json>

list.json is the whole set, kept with the sheets in the project files (nba-kb/player-art/source/posters.json): {"sheets": {"1": "path.png"}, "players": [[player_id, "name", "sheet", column, row]]}.
A sheet is a 4 by 2 grid of heads on flat light blue in a flat green jersey. The blue and the green both come out clear, and the jersey's outline is kept as a path,
so the page draws both in the colors of the team he is on today and a trade needs no new drawing.
"""
import base64, io, json, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from skimage.measure import approximate_polygon, find_contours

SIZE, SMALL, LARGE = 341, 288, 600  # pixels of a square on the sheet, and as saved: 96 px on a phone with 3 dots a pixel, and 200 px or more


def save(rgba, quality, soft=100):
    f = io.BytesIO(); rgba.save(f, "WEBP", quality=quality, alpha_quality=soft, method=6); return f.getvalue()


def large(z):
    """The cut picture drawn bigger than it was: the clear edge is filled with the color beside it first, or sharpening leaves a bright rim."""
    z = z.copy(); lab, n = nd.label(z[..., 3] > 40); size = nd.sum(z[..., 3] > 40, lab, range(1, n + 1))
    z[..., 3][np.isin(lab, [k + 1 for k, v in enumerate(size) if v < 60])] = 0  # stray specks
    near = nd.distance_transform_edt(z[..., 3] < 235, return_distances=False, return_indices=True); z[..., :3] = z[near[0], near[1], :3]
    up = (3 * SIZE, 3 * SIZE); i = Image.fromarray(z, "RGBA")
    rgb = i.convert("RGB").resize(up, Image.BICUBIC).filter(ImageFilter.UnsharpMask(4, 110, 2)).resize((LARGE, LARGE), Image.LANCZOS)
    a = np.asarray(i.getchannel("A").resize(up, Image.BICUBIC).filter(ImageFilter.GaussianBlur(2))).astype(float)
    rgb.putalpha(Image.fromarray(np.clip((a - 128) * 3 + 128, 0, 255).astype(np.uint8)).resize((LARGE, LARGE), Image.LANCZOS))
    return save(rgb, 82)


def cut(tile: Image.Image):
    p = np.asarray(tile.convert("RGB")).astype(float)
    r, g, b = p[..., 0], p[..., 1], p[..., 2]
    corner = np.median(p[4:40, 4:40].reshape(-1, 3), axis=0)
    blue = (np.abs(p - corner).max(-1) < 24) & (b - r > 24)
    green = (g - np.maximum(r, b) > 45) & (np.arange(SIZE)[:, None] > SIZE * 0.6)
    # a blue eye is not the sky, nor a stray dot the jersey
    def big(m, least):
        lab, n = nd.label(m); size = nd.sum(m, lab, range(1, n + 1)); return np.isin(lab, [i + 1 for i, s in enumerate(size) if s >= least])
    blue, green = big(blue, 4), big(green, 200)
    # gaps between curls and braids come out paler than the sky. A white headband is not one
    band = nd.binary_dilation(big(p.min(-1) > 205, 500), iterations=8)
    blue |= (p.min(-1) > 135) & (b - r > 8) & (nd.minimum_filter(p.max(-1), 15) < 75) & ~band & (nd.distance_transform_edt(~blue) < 22)
    hole = blue | green
    # what is surely him: well inside, or black hair however thin. Anything else at the edge is a mix, or the pale rim a drawing gets, and takes its color from him
    man = (nd.distance_transform_edt(~hole) > 4.5) | (~hole & (p.max(-1) < 75))
    # where the jersey meets the sky there is no man: the mixed pixels between them go too
    far, near_man = nd.distance_transform_edt(~man, return_indices=True)
    near_hole = nd.distance_transform_edt(~hole, return_distances=False, return_indices=True)
    F, H = p[near_man[0], near_man[1]], p[near_hole[0], near_hole[1]]
    d = F - H
    a = np.clip(((p - H) * d).sum(-1) / np.maximum((d * d).sum(-1), 1), 0, 1)
    a = np.clip((a - 0.2) / 0.65, 0, 1); a[hole] = 0; a[man] = 1
    seam = nd.binary_dilation(green, iterations=3) & nd.binary_dilation(blue, iterations=3) & (far > 2.5)
    a[seam] = 0
    rgb = np.where(man[..., None], p, F)
    # the jersey runs a little way under his skin, never out over the sky
    sky = nd.distance_transform_edt(~blue); jersey = green | (seam & (nd.distance_transform_edt(~green) <= sky))
    under = nd.binary_dilation(jersey, iterations=4) & (sky > 4); shape = (jersey | under).astype(float)
    shape = np.pad(np.vstack([shape, np.repeat(shape[-3:-2], 6, 0)]), 1)  # on past the bottom edge, so it closes below the picture
    shape[-7:-1] = shape[-8]; path = ""
    for c in find_contours(nd.gaussian_filter(shape, 1.6), 0.5):
        c = approximate_polygon(c, 0.5)
        if len(c) > 5: path += "M" + "L".join(f"{(x - 0.5) / SIZE * 100:.1f} {(y - 0.5) / SIZE * 100:.1f}" for y, x in c[:-1]) + "Z"
    # clear pixels carry the color beside them, so shrinking leaves no blue rim
    soft = np.dstack([rgb * a[..., None], a * 255]).clip(0, 255)
    def at(px):
        c = [np.asarray(Image.fromarray(soft[..., i].astype(np.float32), "F").resize((px, px), Image.LANCZOS)) for i in range(4)]
        al = c[3].clip(0, 255); return np.dstack([np.where(al > 2, c[i] * 255 / np.maximum(al, 1), 0) for i in range(3)] + [al]).clip(0, 255).astype(np.uint8)
    return path, save(Image.fromarray(at(SMALL), "RGBA"), 82, 80), large(at(SIZE))


def one(job):
    pid, name, file, col, row = job
    x, y = 28 + 378 * col + 3, 28 + 371 * row
    return pid, name, *cut(Image.open(file).crop((x, y, x + SIZE, y + SIZE)))


if __name__ == "__main__":
    todo = json.load(open(sys.argv[1])); b64 = lambda b: base64.b64encode(b).decode()
    with Pool() as pool: made = pool.map(one, [(p, n, todo["sheets"][s], c, r) for p, n, s, c, r in sorted(todo["players"])])
    open("src/playerart.data.ts", "w").write("/** Made by scripts/playerart.py, never by hand: each player's jersey as a path (a 100 by 100 square) and his picture, clear where the team's colors go. The key is his player_id. */\n"
        "export const ART: Record<number, [jersey: string, webp: string]> = {\n" + "\n".join(f'  {pid}: ["{path}", "{b64(small)}"], // {name}' for pid, name, path, small, _ in made) + "\n};\n")
    open("src/playerart.big.ts", "w").write("/** Made by scripts/playerart.py, never by hand: the same pictures as in playerart.data.ts, drawn large for the top of a page. */\n"
        "export const BIG: Record<number, string> = {\n" + "\n".join(f'  {pid}: "{b64(big)}", // {name}' for pid, name, _, _, big in made) + "\n};\n")
    print(len(made), "players,", sum(len(m[3]) for m in made) // 1024, "KB small,", sum(len(m[4]) for m in made) // 1024, "KB large")
