"""Hand the site what the font knows: words, faces, topics and costumes, plus
the font files. Run `npm run data` after rebuilding the font.

build.py writes fonts when it is imported, so the sources are read from a
temporary copy and ../font is never touched.
"""
import json, pathlib, shutil, sys, tempfile, zipfile

SITE = pathlib.Path(__file__).resolve().parent.parent
FONT = SITE.parent / "font"

with tempfile.TemporaryDirectory() as tmp:
    for f in [*FONT.glob("*.py"), *FONT.glob("*.txt"), *FONT.glob("*.json")]:
        shutil.copy(f, tmp)
    sys.path.insert(0, tmp)
    sys.dont_write_bytecode = True
    import build, feels

used = {f for t in feels.TOPIC.values() for f in t} | {f for a in feels.FEEL for b in a for f in b}
data = dict(
    words=feels.WORDS,
    feel=feels.FEEL,
    topics=feels.TOPIC,
    faces={n: build.FACES[n] for n in sorted(used)},
    costumes={n: {k: c[k] for k in ("group", "shell", "screen", "over", "rows", "words")} for n, c in build.COSTUMES.items()},
    cloth=build.CLOTH,
)
(SITE / "src/data/feels.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")

out = SITE / "public/fonts"
for ext in ("ttf", "woff2"):
    shutil.copy(FONT / f"LilpixFeels.{ext}", out)
with zipfile.ZipFile(out / "LilpixFeels.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for ext in ("ttf", "woff2"):
        z.write(FONT / f"LilpixFeels.{ext}", f"LilpixFeels.{ext}")
    z.write(FONT.parent / "OFL.txt", "OFL.txt")

# The tints for understood words sit after the last costume color, so their
# numbers move whenever a costume is added.
from fontTools.ttLib import TTFont
colors = [str(c)[:7].lower() for c in TTFont(out / "LilpixFeels.ttf")["CPAL"].palettes[0]]
up, down, topic = (len(colors) - 1 - colors[::-1].index(c) for c in ("#0b7a3e", "#c4183c", "#2348d6"))
TINTS = dict(day="", night=f", {up} #4fd98a, {down} #ff7285, {topic} #8fabff")
EYES = dict(white="#f2f2f2", mint="#7dffb0", amber="#ffc94a", pink="#ff9ccb")
rules = ["/* Written by scripts/export.py. Color 3 is the eyes. */"]
for base, (shell, tints) in enumerate(TINTS.items()):
    for eyes, color in EYES.items():
        rules.append(f"""@font-palette-values --{shell}-{eyes} {{
  font-family: "Lilpix Feels";
  base-palette: {base};
  override-colors: 3 {color}{tints};
}}""")
(SITE / "src/styles/palette.css").write_text("\n".join(rules) + "\n")

print(len(data["words"]), "words,", len(used), "faces,", len(data["topics"]), "topics,", len(data["costumes"]), "costumes")
