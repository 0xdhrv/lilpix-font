"""Compile LilpixFeels: a font that reads a sentence and shows how it feels.

Type "@ " and then a sentence. Every known word drops invisible marks carrying
valence, arousal, dominance and a topic. One reverse pass per channel (GSUB 8)
adds them up from the end of the line back to the "@", which becomes a face.
All of it is ordinary OpenType. Run:  python feels.py
"""
import re, pathlib
from collections import OrderedDict
import build as L
from fontTools.fontBuilder import FontBuilder

HERE = pathlib.Path(__file__).parent
M = 8
clamp = lambda x: max(-M, min(M, x))
RANGE = range(-M, M+1)
sgn = lambda x: (x > 0) - (x < 0)

# ---- the model: small enough to read ----------------------------------------
NOT = {"v": lambda x: -2 if x == 0 else -x if x > 0 else (1-x)//2, "a": lambda x: 0, "d": lambda x: 0}
VERY = {"v": lambda x: clamp(x+sgn(x)), "a": lambda x: clamp(x+sgn(x)), "d": lambda x: x}
BUT = lambda x: clamp(2*x)             # what follows "but" counts double
LEVEL = {"v": lambda x: 0 if x <= -4 else 1 if x < 0 else 2 if x == 0 else 3 if x < 4 else 4,
         "a": lambda x: 0 if x <= -2 else 1 if x < 2 else 2,
         "d": lambda x: 0 if x < 0 else 1 if x == 0 else 2}
DEFAULT = {"v": 2, "a": 1, "d": 1}
# FEEL[valence][arousal] = faces for low, middle and high dominance
FEEL = [[("crying", "crying", "gloomy"), ("crying", "crying", "angry"), ("screaming", "screaming", "cursing")],
        [("sad", "bored", "eyeroll"), ("sad", "sad", "angry"), ("scared", "grimace", "angry")],
        [("speechless",)*3, ("neutral",)*3, ("surprised",)*3],
        [("calm",)*3, ("happy", "happy", "proud"), ("grinning", "grinning", "proud")],
        [("angel",)*3, ("happy", "happy", "winner"), ("excited", "excited", "winner")]]
# TOPIC[name] = faces from very negative to very positive
TOPIC = {k: v.split() for k, v in dict(
    love="heartbroken heartbroken love love adore", code="glitch buggy coding coding rocket",
    food="sick grimace hungry yummy yummy", coffee="drained drained coffee coffee charged",
    music="mute mute vibing singing singing", money="melting melting rich rich stonks",
    sleep="drained drained sleepy dreaming dreaming", sick="sick sick masked masked strong",
    game="dead dead gaming gaming winner", rain="gloomy gloomy umbrella umbrella rainbow",
    sun="melting melting sunny sunny sunny", cold="cold cold cold snowman snowman",
    hot="melting melting fire fire fire", party="speechless speechless party party fireworks",
    cat="pleading pleading cat cat cat", dog="pleading pleading dog dog paw",
    travel="crying eyeroll traveling traveling palm", laugh="melting grimace laughing laughing joy",
    work="melting eyeroll calendar calendar approved", study="screaming bored book nerd nerd",
    gym="hurt hurt strong strong winner", spooky="screaming scared spooky spooky vampire",
    space="boom alien rocket star star", home="gloomy gloomy cozy cozy cozy",
    photo="shy shy selfie selfie amazed", secret="zipped shush locked smug smug",
    phone="offline offline phone wifi wifi", drinks="sick sick cheers cheers cocktail",
    ocean="shark shark wave whale fish", garden="leaf leaf tree blooming butterfly",
    drive="boom alarm car car car", idea="clown skeptical idea idea mindblown",
    robot="glitch glitch robot robot robot", xmas="speechless speechless festive gift santa",
    ask="scared skeptical curious curious amazed").items()}

WORDS = {}
for line in (HERE / "lexicon.txt").read_text().splitlines():
    if not line.strip() or line[0] == "#": continue
    head, words = line.split("|", 1); head = head.split()
    e = head[0] if len(head) == 1 else (*map(int, head[:3]), head[3] if len(head) > 3 else None, None)
    for w in words.split(","):
        assert w.strip() not in WORDS, f"{w} is listed twice"
        WORDS[w.strip()] = e
# Festivals and characters put a costume on. The face still follows the feeling.
for name, c in L.COSTUMES.items():
    for w in c["words"]:
        old = WORDS.get(w, (1, 1, 0, None, None))
        WORDS[w] = (*old[:3], None, name)
ORDER = sorted(WORDS, key=lambda w: -len(w))

def read(text):
    """The same model in plain Python, used to test the font."""
    t, i, ch = text.lower(), 0, []
    word = lambda c: c.isalnum() and c.isascii()
    while i < len(t):
        for w in ORDER:
            j = i+len(w)
            if t.startswith(w, i) and not (i and word(t[i-1])) and not (j < len(t) and word(t[j])):
                ch.append(WORDS[w]); i = j; break
        else:
            if t[i] in ",.;": ch.append("stop")
            if t[i] == "!": ch += ["bang", "stop"]
            if t[i] == "?": ch += ["q", "stop"]
            i += 1
    vals = {"v": [], "a": [], "d": []}; topic = None
    for k in vals:
        neg = very = False
        for e in ch:
            if e in ("not", "very"):
                # each modifier reaches only the next feeling in its clause
                if e == "not": neg = True
                else: very = True
            elif e in ("stop", "but"):
                neg = very = False
                if e == "but" and k == "v": vals[k].append("but")
            elif e == "bang":
                if k == "a": vals[k].append(VERY[k](1) if very else 1) if not neg else vals[k].append(0); neg = very = False
            elif e == "q": pass
            else:
                x = e["vad".index(k)]
                if very: x = VERY[k](x)
                if neg: x = NOT[k](x)
                vals[k].append(x); neg = very = False
    lv = {}
    for k, xs in vals.items():
        acc = None
        for x in reversed(xs):
            acc = BUT(acc or 0) if x == "but" else x if acc is None else clamp(x+acc)
        lv[k] = DEFAULT[k] if acc is None else LEVEL[k](acc)
    for e in reversed(ch):
        t = "ask" if e == "q" else e[3] if isinstance(e, tuple) else None
        if t and (topic is None or topic == "ask"): topic = t
    worn = [e[4] for e in ch if isinstance(e, tuple) and e[4]]
    face = TOPIC[topic][lv["v"]] if topic else FEEL[lv["v"]][lv["a"]][lv["d"]]
    return face, worn[-1] if worn else None

def main():
    faces = sorted({f for t in TOPIC.values() for f in t} | {f for a in FEEL for b in a for f in b})
    keep = lambda g: not g.startswith(("wear.", "solo.")) and (not g.startswith(("face.", "eyes.", "look.")) or g.split(".")[1] in faces)
    glyphs = OrderedDict((g, v) for g, v in L.glyphs.items() if keep(g))
    metrics = {g: L.metrics[g] for g in glyphs}
    cmap = {c: g for c, g in L.cmap.items() if not g.startswith("face.")}
    colr = {g: v for g, v in L.colr.items() if g in glyphs}
    palettes = [list(p) for p in L.palettes]
    empty = L.glyph([])
    marks, bots = [], []
    def blank(name, group, width=0):
        glyphs[name] = empty; metrics[name] = (width, 0); group.append(name); return name
    n = lambda x: f"{'m' if x < 0 else 'p'}{abs(x)}"
    raw = {k: {x: blank(f"raw{k}.{n(x)}", marks) for x in RANGE} for k in "vad"}
    acc = {k: {x: blank(f"sum{k}.{n(x)}", marks) for x in RANGE} for k in "vad"}
    rt = {t: blank(f"rawt.{t}", marks) for t in TOPIC}; at = {t: blank(f"sumt.{t}", marks) for t in TOPIC}
    COS = list(L.COSTUMES)
    rc = {c: blank(f"rawc.{c}", marks) for c in COS}; ac = {c: blank(f"sumc.{c}", marks) for c in COS}
    not_, very, but, stop = (blank(f"op.{o}", marks) for o in ("not", "very", "but", "stop"))
    start = blank("bot", bots, L.FACE_W)
    sv = {v: blank(f"bot.{v}", bots, L.FACE_W) for v in range(5)}
    sa = {(v, a): blank(f"bot.{v}{a}", bots, L.FACE_W) for v in range(5) for a in range(3)}
    sd = {(v, a, d): blank(f"bot.{v}{a}{d}", bots, L.FACE_W) for v in range(5) for a in range(3) for d in range(3)}
    # words the font understood are tinted: up, down, topic
    letters = [L.cmap[ord(c)] for c in "abcdefghijklmnopqrstuvwxyz'"]
    for tone, h in (("up", "#0b7a3e"), ("down", "#c4183c"), ("topic", "#2348d6")):
        i = len(palettes[0])
        for p in palettes: p.append(L.rgba(h))
        for g in letters:
            glyphs[f"{g}.{tone}"] = glyphs[g]; metrics[f"{g}.{tone}"] = metrics[g]; colr[f"{g}.{tone}"] = [(g, i)]
    name = lambda ch: cmap[ord(ch)]
    J = " ".join
    fea = ["languagesystem DFLT dflt; languagesystem latn dflt;"]
    order = []
    def lookup(nm, body, flag="", use=True):
        fea.append(f"lookup {nm} {{ {flag} {body} }} {nm};")
        if use: order.append(nm)
    wordset = J(name(c) for c in "abcdefghijklmnopqrstuvwxyz0123456789")
    plain = sorted(set(cmap.values()))
    for tone in ("up", "down", "topic"):
        lookup(f"TINT_{tone}", J(f"sub {g} by {g}.{tone};" for g in letters), use=False)
    drops, rules = {}, []
    ends = sorted({name(w[-1]) for w in WORDS})
    for w in ORDER:
        e = WORDS[w]
        if e not in drops:
            drops[e] = f"DROP_{len(drops)}"
            out = J({"not": [not_], "very": [very], "but": [but]}[e] if isinstance(e, str) else
                    [raw[k][x] for k, x in zip("vad", e)] + ([rt[e[3]]] if e[3] else []) + ([rc[e[4]]] if e[4] else []))
            gs = [v for g in ends for v in ([g]+[f"{g}.{t}" for t in ("up", "down", "topic")] if g in letters else [g])]
            lookup(drops[e], J(f"sub {g} by {g} {out};" for g in gs), use=False)
        tone = None if isinstance(e, str) else "up" if e[0] > 0 else "down" if e[0] < 0 else "topic"
        seq = [name(c)+"'" for c in w]
        body = [s+(f" lookup TINT_{tone}" if tone and s[:-1] in letters else "") for s in seq]
        body[-1] += f" lookup {drops[e]}"
        rules += [f"ignore sub @WORD {J(seq)};", f"ignore sub {J(seq)} @WORD;", f"sub {J(body)};"]
    fea.append(f"@WORD = [{wordset}];")
    lookup("WORDS", J(rules))
    lookup("PUNCT", f"sub comma by comma {stop}; sub period by period {stop}; sub semicolon by semicolon {stop};"
           f"sub exclam by exclam {raw['a'][1]} {stop}; sub question by question {rt['ask']} {stop};")
    lookup("LISTEN", "ignore sub @WORD at'; ignore sub at' @WORD; sub at' by bot;")
    cls = lambda xs: "["+J(xs)+"]"
    def flag(ms): return f"lookupflag IgnoreBaseGlyphs UseMarkFilteringSet {cls(ms)};"
    for k in "vad":
        vals = list(raw[k].values())
        for op, f, nm in ((very, VERY, "VERY"), (not_, NOT, "NOT")):
            # a modifier changes only the next feeling, and never crosses a clause
            lookup(f"{nm}_{k}", f"sub {op} {cls(vals)}' by {cls(raw[k][f[k](x)] for x in RANGE)};", flag([op, but, stop]+vals))
    for k in "vad":
        vals, sums, ops = list(raw[k].values()), acc[k], [but] if k == "v" else []
        body = [f"rsub {cls(vals+ops)}' {sums[y]} by {cls([sums[clamp(x+y)] for x in RANGE]+[sums[BUT(y)]]*len(ops))};" for y in RANGE]
        body.append(f"rsub {cls(vals+ops)}' by {cls(list(sums.values())+[sums[0]]*len(ops))};")
        lookup(f"SUM_{k}", J(body), flag(vals+list(sums.values())+ops))
    ts = list(TOPIC)
    body = [f"rsub {cls(rt.values())}' {at['ask']} by {cls(at.values())};"]
    body += [f"rsub {cls(rt.values())}' {at[y]} by {cls([at[y]]*len(ts))};" for y in ts if y != "ask"]
    body.append(f"rsub {cls(rt.values())}' by {cls(at.values())};")
    lookup("SUM_t", J(body), flag(list(rt.values())+list(at.values())))
    # the last costume in the sentence wins
    body = [f"rsub {cls(rc.values())}' {ac[y]} by {cls([ac[y]]*len(COS))};" for y in COS]
    body.append(f"rsub {cls(rc.values())}' by {cls(ac.values())};")
    lookup("SUM_c", J(body), flag(list(rc.values())+list(ac.values())))
    def step(nm, k, states, target, levels):
        body = []
        for lv in range(levels):
            see = [acc[k][x] for x in RANGE if LEVEL[k](x) == lv]
            body.append(f"sub {cls(s for s, _ in states)}' {cls(see)} by {cls(target(key, lv) for _, key in states)};")
        body.append(f"sub {cls(s for s, _ in states)}' by {cls(target(key, DEFAULT[k]) for _, key in states)};")
        lookup(nm, J(body), flag(acc[k].values()))
    step("BOT_v", "v", [(start, ())], lambda _, v: sv[v], 5)
    step("BOT_a", "a", [(g, (v,)) for v, g in sv.items()], lambda s, a: sa[s[0], a], 3)
    step("BOT_d", "d", [(g, s) for s, g in sa.items()], lambda s, d: sd[(*s, d)], 3)
    S = list(sd.items()); every = cls(g for _, g in S)
    body = [f"sub {every}' {at[t]} by {cls('face.'+TOPIC[t][s[0]] for s, _ in S)};" for t in ts]
    body.append(f"sub {every}' by {cls('face.'+FEEL[v][a][d] for (v, a, d), _ in S)};")
    lookup("FACE", J(body), flag(at.values()))
    # split the face into an outfit behind and the eyes in front
    lookup("SPLIT", J(f"sub face.{f} by slot look.{f};" for f in faces), use=False)
    lookup("UNDRESS", f"sub {cls('face.'+f for f in faces)}' lookup SPLIT {cls(ac.values())};", flag(ac.values()))
    lookup("DRESS", J(f"sub slot' {ac[c]} by cos.{c};" for c in COS), flag(ac.values()))
    fea.append("feature rlig { "+J(f"lookup {o};" for o in order)+" } rlig;")
    base = [g for g in glyphs if g not in marks and g not in bots and g != "slot" and not g.startswith("face.")]
    fea.append(f"table GDEF {{ GlyphClassDef {cls(base)}, , {cls(marks)}, ; }} GDEF;")

    fb = FontBuilder(L.UPM, isTTF=True)
    fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics); fb.setupHorizontalHeader(ascent=1200, descent=-200)
    fb.setupNameTable({"familyName": "Lilpix Feels", "styleName": "Regular", "psName": "LilpixFeels-Regular",
        "uniqueFontIdentifier": "Lilpix Feels 1.000", "fullName": "Lilpix Feels", "version": "Version 1.000",
        "copyright": "Copyright (c) 2026 Dhruv Suthar", "designer": "Dhruv Suthar", "vendorURL": "https://lilpix.dhrv.pw"})
    fb.setupOS2(sTypoAscender=1200, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=1200, usWinDescent=200,
                sxHeight=500, sCapHeight=700, fsSelection=0x40 | 0x80, version=4)
    fb.setupPost()
    fb.setupFvar([("BLNK", 0, 0, 100, "Blink"), ("GAZX", -100, 0, 100, "Gaze X"), ("GAZY", -100, 0, 100, "Gaze Y")], [])
    fb.setupGvar({g: L.gvar.get(g, []) for g in glyphs})
    fb.setupCOLR(colr, version=0); fb.setupCPAL(palettes)
    fb.addOpenTypeFeatures("\n".join(fea))
    fb.save(HERE / "LilpixFeels.ttf"); fb.font.flavor = "woff2"; fb.font.save(HERE / "LilpixFeels.woff2")
    for f in ("LilpixFeels.ttf", "LilpixFeels.woff2"): print(f, (HERE / f).stat().st_size, "bytes")
    print(len(WORDS), "words and phrases,", len(faces), "faces,", len(COS), "costumes,", len(order), "passes")

if __name__ == "__main__": main()
