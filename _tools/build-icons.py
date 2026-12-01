#!/usr/bin/env python3
"""
build-icons.py – Alcedo Media
=============================================================
Baut aus dem kompletten Tabler-Icons-Webfont (761 KiB) eine winzige
Teilmenge (~1–2 KiB) mit genau den Icons, die auf der Website vorkommen.

Was das Skript tut
  1. Durchsucht alle *.html und *.js im Projektordner nach "ti-NAME".
  2. Schreibt fonts/tabler-icons-subset.woff2 (nur diese Icons).
  3. Ersetzt in 03-typography.css den Block zwischen
        /* ICONS:START */  und  /* ICONS:END */
     durch die passenden .ti-NAME-Regeln.

Wann ausführen?  Immer, wenn du irgendwo ein NEUES Icon
(<i class="ti ti-xyz">) einbaust. Sonst bleibt es unsichtbar.

Einmalig vorbereiten (im Projektordner):
    pip install fonttools brotli
    npm pack @tabler/icons-webfont
    mkdir -p _tools/tabler && tar xzf tabler-icons-webfont-*.tgz -C _tools/tabler
    rm tabler-icons-webfont-*.tgz

Aufruf (im Projektordner):
    python3 _tools/build-icons.py
(optional: anderer Quellordner:  python3 _tools/build-icons.py PFAD/zu/package/dist)

Tipp: Der Ordner _tools/tabler muss NICHT hochgeladen werden.
=============================================================
"""
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "_tools" / "tabler" / "package" / "dist"
TYPO = ROOT / "03-typography.css"
START, END = "/* ICONS:START */", "/* ICONS:END */"

if not (DIST / "tabler-icons.css").exists():
    sys.exit(f"Tabler-Quelle nicht gefunden: {DIST}\nSiehe Anleitung im Kopf dieser Datei.")

# 1. Verwendete Icons einsammeln -------------------------------------------
used = set()
for pattern in ("*.html", "*.js"):
    for f in ROOT.glob(pattern):
        used |= set(re.findall(r"\bti-([a-z0-9]+(?:-[a-z0-9]+)*)", f.read_text(encoding="utf-8", errors="ignore")))

css = (DIST / "tabler-icons.css").read_text(encoding="utf-8")
codes = {}
for name in sorted(used):
    m = re.search(r"\.ti-" + re.escape(name) + r':before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css)
    if m:
        codes[name] = m.group(1)
    else:
        print(f"  Hinweis: Icon 'ti-{name}' gibt es in Tabler nicht – übersprungen.")

# 2. Schrift-Teilmenge erzeugen --------------------------------------------
opts = subset.Options()
opts.flavor = "woff2"
opts.layout_features = []
opts.name_IDs = []
opts.hinting = False
font = TTFont(DIST / "fonts" / "tabler-icons.ttf")

# Wichtig: In der Tabler-Schrift steht als linker Seitenabstand (lsb) überall 0,
# obwohl die Konturen z. B. erst bei x=333 beginnen. Browser zeigen das korrekt
# mittig an, aber fontTools würde beim Erzeugen der Teilmenge die Kontur um diesen
# Betrag nach links schieben (Icons säßen dann außermittig). Darum vorher den lsb
# an die echte Kontur angleichen – die Darstellung bleibt dabei identisch.
glyf, hmtx = font["glyf"], font["hmtx"]
orig_bounds = {}
for gname in font.getGlyphOrder():
    g = glyf[gname]
    if g.numberOfContours != 0:
        g.recalcBounds(glyf)
        orig_bounds[gname] = (g.xMin, g.yMin, g.xMax, g.yMax)
        hmtx[gname] = (hmtx[gname][0], g.xMin)

sub = subset.Subsetter(opts)
sub.populate(unicodes=[int(c, 16) for c in codes.values()])
sub.subset(font)
font.flavor = "woff2"
(ROOT / "fonts").mkdir(exist_ok=True)
font.save(ROOT / "fonts" / "tabler-icons-subset.woff2")

# 3. CSS-Block in 03-typography.css aktualisieren ---------------------------
block = [START, "/* Automatisch erzeugt von _tools/build-icons.py – nicht von Hand ändern. */",
         '@font-face {', '  font-family: "tabler-icons";', '  font-style: normal;', '  font-weight: 400;',
         '  font-display: block;', '  src: url("./fonts/tabler-icons-subset.woff2") format("woff2");', '}', '',
         '.ti {', '  font-family: "tabler-icons" !important;', '  speak: none;', '  font-style: normal;',
         '  font-weight: normal;', '  font-variant: normal;', '  text-transform: none;', '  line-height: 1;',
         '  -webkit-font-smoothing: antialiased;', '  -moz-osx-font-smoothing: grayscale;', '}', '']
block += [f'.ti-{n}:before {{ content: "\\{c}"; }}' for n, c in codes.items()]
block.append(END)

text = TYPO.read_text(encoding="utf-8")
if START not in text or END not in text:
    sys.exit("Marker /* ICONS:START */ … /* ICONS:END */ fehlen in 03-typography.css")
pre, rest = text.split(START, 1)
_, post = rest.split(END, 1)
TYPO.write_text(pre + "\n".join(block) + post, encoding="utf-8")

# 4. Selbsttest: Liegt jedes Icon in der Teilmenge exakt dort wie im Original? ----
check = TTFont(ROOT / "fonts" / "tabler-icons-subset.woff2")
cmap = check.getBestCmap()
src_cmap = TTFont(DIST / "fonts" / "tabler-icons.ttf").getBestCmap()
for name, c in codes.items():
    cp = int(c, 16)
    got = check["glyf"][cmap[cp]]
    got.recalcBounds(check["glyf"])
    want = orig_bounds[src_cmap[cp]]
    if any(abs(a - b) > 2 for a, b in zip((got.xMin, got.yMin, got.xMax, got.yMax), want)):
        sys.exit(f"FEHLER: Icon 'ti-{name}' ist in der Teilmenge verschoben "
                 f"(ist {(got.xMin, got.yMin, got.xMax, got.yMax)}, soll {want}). "
                 "Die Seite wurde NICHT verändert verwendet – bitte melden.")

size = (ROOT / "fonts" / "tabler-icons-subset.woff2").stat().st_size
print(f"{len(codes)} Icons ({size} Bytes): " + ", ".join(codes))