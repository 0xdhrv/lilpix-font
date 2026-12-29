"""Compile Lilpix.ttf / Lilpix.woff2. Needs: pip install fonttools brotli

Type a mood ("sleepy", "angry") and required ligatures swap the word for a
color robot face. Axes: BLNK (0 open, 100 shut), GAZX and GAZY (-100..100).
"""
import json, pathlib
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.agl import UV2AGL

HERE = pathlib.Path(__file__).parent
# faces.json comes from the lilpix app; extra-faces.json only lives in the font.
FACES = {**json.loads((HERE / "faces.json").read_text()),
         **json.loads((HERE / "extra-faces.json").read_text())}

# Extra ways to summon a face. Add your own here.
ALIASES = {
    "neutral": ["lilpix"], "happy": [":)", "yay"], "sad": [":("],
    "surprised": [":o", "wow"], "wink": [";)"], "love": ["<3"],
    "laughing": ["lol", "xd"], "crying": [":'(", "cry"], "angry": ["mad"],
    "sleepy": ["zzz", "tired"], "confused": ["hmm"], "skeptical": [":/", "sus"],
    "bored": ["meh"], "calm": ["zen"], "scared": ["eek"], "alert": ["!!"], "curious": ["huh", "??"],
    "speechless": ["..."], "amazed": ["omg"], "heartbroken": ["</3"], "rich": ["$$"],
    "fire": ["lit"], "singing": ["music"], "gaming": ["gg"], "coding": ["</>"],
    "loading": ["thinking"], "glitch": ["error", "404"],
    "proud": ["king", "queen"], "hungry": ["yum"], "coffee": ["caffeinated"], "cold": ["brr"],
    "charged": ["zap"], "gloomy": ["rainy"], "spooky": ["boo"], "winner": ["won"],
    "offline": ["afk"], "done": ["yep"], "nope": ["nah"], "drained": ["ugh"],
    "silly": ["derp"], "cozy": ["home"],
    "joy": ["rofl", "lmao"], "angel": ["blessed"], "kiss": [":*", "mwah"], "yummy": [":p", "tasty"],
    "shush": ["shh"], "zipped": [":x"], "grimace": ["yikes"], "hurt": ["ouch"], "sunny": ["sun"],
    "mindblown": ["whoa"], "cowboy": ["yeehaw"], "party": ["congrats"], "screaming": ["aaa"],
    "cursing": ["wtf"], "devil": ["evil"], "dead": ["rip", "skull"], "clown": ["honk"], "cat": ["meow"],
    "paw": ["woof"], "rocket": ["ship"], "boom": ["bomb"], "birthday": ["cake"], "blooming": ["flower"],
    "locked": ["secret"], "idea": ["aha"], "selfie": ["camera"], "precious": ["gem"], "traveling": ["plane"],
    "festive": ["xmas"], "strong": ["gym"], "buggy": ["bug"], "approved": ["lgtm", "+1"],
    "robot": ["beep"], "grinning": [":d"], "nerd": ["nerdy"], "looking": ["eyes"],
    "sneezy": ["achoo"],
    "drooling": ["drool"],
    "hugging": ["hug", "hugs"],
    "disguised": ["incognito"],
    "vampire": ["dracula"],
    "zombie": ["braaains"],
    "santa": ["hohoho"],
    "adore": ["adorable"],
    "star": ["famous"],
    "fireworks": ["newyear"],
    "dog": ["puppy"],
    "bunny": ["rabbit"],
    "bear": ["teddy"],
    "frog": ["ribbit"],
    "monkey": ["ooh"],
    "pig": ["oink"],
    "mouse": ["squeak"],
    "owl": ["hoot"],
    "duck": ["quack"],
    "fish": ["blub"],
    "snail": ["slow"],
    "bee": ["buzz"],
    "snake": ["hiss"],
    "dino": ["rawr"],
    "ramen": ["noodles"],
    "candy": ["sweet"],
    "popcorn": ["movie"],
    "cheers": ["beer"],
    "egg": ["breakfast"],
    "boba": ["bubbletea"],
    "leaf": ["green"],
    "wave": ["surf"],
    "volcano": ["erupting"],
    "earth": ["world"],
    "tornado": ["chaos"],
    "palm": ["vacation"],
    "bell": ["ding"],
    "book": ["reading"],
    "pencil": ["writing"],
    "mail": ["email"],
    "magnet": ["attracted"],
    "alarm": ["wakeup"],
    "calendar": ["meeting"],
    "trash": ["delete"],
    "hammer": ["building"],
    "sword": ["fight"],
    "shield": ["safe"],
    "car": ["vroom"],
    "train": ["choochoo"],
    "ufo": ["abducted"],
    "tent": ["camping"],
    "flag": ["redflag"],
    "dice": ["random"],
    "guitar": ["rock"],
    "pill": ["medicine"],
    "scissors": ["snip"],
    "hundred": ["100"],
    "sos": ["help"],
    "okay": ["ok"],
    "hello": ["hi", "hey"],
    "infinity": ["forever"],
    "pause": ["break"],
    "loud": ["announcement"],
    "mute": ["silent"],
    "wifi": ["online"],
}

# Emoji that turn into a face when typed directly.
EMOJI = dict(neutral="😐😶🙂", happy="😊😄☺", surprised="😮😲😯", sleepy="😴😪🥱💤", angry="😠😡😤", sad="😞😔🙁☹😟",
    love="😍🥰❤💕💖", dizzy="😵💫🥴", wink="😉", laughing="😆😝", excited="🤩", crying="😢😭", cool="😎🕶",
    confused="😕😖", skeptical="🤨", bored="😑😒", calm="😌🧘", shy="🤭", smug="😏", scared="😨😰", alert="❗‼🚨",
    curious="❓🤔", speechless="💬", amazed="✨", dreaming="🌙🌛", heartbroken="💔", sick="🤢🤮", rich="🤑💰💵💲",
    fire="🔥🥵", singing="🎵🎶🎤", focused="🎯", gaming="🎮🕹", coding="💻", loading="⏳⌛", glitch="👾", proud="👑",
    hungry="🍴🍽", coffee="☕", cold="🥶❄", charged="⚡", gloomy="🌧", spooky="👻🎃", winner="🏆🥇", offline="📴",
    done="✅✔", nope="🚫⛔", drained="🪫", silly="🤪😜", flirty="😚", cozy="🏠🏡", joy="😂🤣", angel="😇", kiss="😘💋😗",
    yummy="😋😛", shush="🤫", zipped="🤐", eyeroll="🙄", grimace="😬", masked="😷", hurt="🤕🩹", sunny="☀🌞",
    mindblown="🤯", cowboy="🤠", party="🥳🎉🎊", nerd="🤓👓", fancy="🧐", pleading="🥺", screaming="😱",
    cursing="🤬", devil="😈👿", dead="💀☠", poop="💩", clown="🤡", alien="👽", cat="😺🐱", paw="🐾", rocket="🚀",
    rainbow="🌈", boom="💣💥", gift="🎁", pizza="🍕", birthday="🎂🍰", blooming="🌷🌹🌸", locked="🔒", searching="🔍🔎",
    idea="💡", selfie="📷📸🤳", precious="💎", traveling="✈", festive="🎄", looking="👀", stonks="📈", vibing="🎧",
    strong="💪🏋", buggy="🐛🐞", approved="👍", robot="🤖", grinning="😀😃😁", melting="🫠", ninja="🥷",
    sneezy="🤧",
    drooling="🤤",
    hugging="🤗",
    disguised="🥸",
    vampire="🧛",
    zombie="🧟",
    santa="🎅",
    adore="🫶💗💓💞",
    star="⭐🌟",
    fireworks="🎆🎇",
    dog="🐶🐕",
    bunny="🐰🐇",
    bear="🐻",
    panda="🐼",
    frog="🐸",
    monkey="🐵🐒🙈",
    pig="🐷🐖",
    mouse="🐭🐁",
    fox="🦊",
    owl="🦉",
    duck="🦆🐤🐥",
    fish="🐟🐠",
    whale="🐳🐋",
    octopus="🐙",
    snail="🐌",
    turtle="🐢",
    butterfly="🦋",
    bee="🐝",
    snake="🐍",
    crab="🦀",
    dino="🦕🦖",
    spider="🕷",
    shark="🦈",
    apple="🍎🍏",
    banana="🍌",
    cherry="🍒",
    watermelon="🍉",
    burger="🍔",
    fries="🍟",
    taco="🌮",
    sushi="🍣🍱",
    ramen="🍜🍲",
    icecream="🍦🍨",
    donut="🍩",
    cookie="🍪",
    candy="🍬🍭",
    popcorn="🍿",
    cheers="🍺🍻",
    wine="🍷",
    cocktail="🍸🍹",
    egg="🍳🥚",
    mushroom="🍄",
    boba="🧋🥤",
    cactus="🌵",
    tree="🌳🌲",
    leaf="🍃🍀🌿",
    snowman="⛄☃",
    wave="🌊",
    volcano="🌋",
    earth="🌍🌎🌏",
    comet="☄🌠",
    umbrella="☔☂🌂",
    tornado="🌪",
    palm="🌴🏝",
    key="🔑🗝",
    bell="🔔",
    book="📖📚",
    pencil="✏📝",
    mail="✉📧📩",
    phone="📱",
    tv="📺",
    magnet="🧲",
    alarm="⏰",
    calendar="📅📆",
    trash="🗑",
    hammer="🔨🛠",
    sword="⚔🗡",
    shield="🛡",
    anchor="⚓",
    balloon="🎈",
    car="🚗🚙",
    train="🚆🚂",
    ufo="🛸",
    tent="⛺🏕",
    flag="🚩🏁",
    dice="🎲",
    guitar="🎸",
    pill="💊",
    scissors="✂",
    hundred="💯",
    sos="🆘",
    okay="👌🆗",
    hello="👋",
    peace="☮✌",
    infinity="♾",
    play="▶",
    pause="⏸",
    loud="📢🔊",
    mute="🔇🔕",
    wifi="📶🛜")

UPM, CELL = 1000, 100          # letters: one pixel is 100 units
PIXEL = 50                     # faces: one eye pixel is 50 units
S = PIXEL / 0.86               # lilpix scene units -> font units
CX, CY = 590, 350              # robot center
FACE_W = 1180
EYE_X, EYE_Y = 150, CY - 0.95 * S
SHUT = 50                      # a closed eye is one pixel tall
GAZE_X, GAZE_Y = 70, 60        # eye travel at full deflection

def trace(cells):
    """Outline a set of (col,row) cells, y up. Outer loops run clockwise,
    holes counter-clockwise. Merging pixels avoids antialiasing seams."""
    nxt = {}
    for x, y in cells:
        for a, b, n in (((x, y), (x, y+1), (x-1, y)), ((x, y+1), (x+1, y+1), (x, y+1)),
                        ((x+1, y+1), (x+1, y), (x+1, y)), ((x+1, y), (x, y), (x, y-1))):
            if n not in cells:
                nxt.setdefault(a, []).append(b)
    loops = []
    while nxt:
        start = p = min(nxt)
        d, loop = None, []
        while True:
            outs = nxt[p]
            # where two pixels touch at a corner, turn right to keep them apart
            q = outs[0] if len(outs) == 1 else next(
                o for o in outs if d and (o[0]-p[0], o[1]-p[1]) == (d[1], -d[0])) if d else outs[0]
            outs.remove(q)
            if not outs: del nxt[p]
            nd = (q[0]-p[0], q[1]-p[1])
            if nd != d: loop.append(p)
            p, d = q, nd
            if p == start: break
        loops.append(loop)
    return loops

def area(c): return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(c, c[1:]+c[:1])) / 2

def rect(x0, y0, x1, y1, hole=False):
    c = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
    return c[::-1] if hole else c

def glyph(contours):
    pen = TTGlyphPen(None)
    for c in contours:
        pen.moveTo((round(c[0][0]), round(c[0][1])))
        for p in c[1:]: pen.lineTo((round(p[0]), round(p[1])))
        pen.closePath()
    return pen.glyph()

def eyes(face):
    """Contours, plus where each point sits when the eyes are shut."""
    opened, shut = [], []
    # "wide" is one drawing across the screen; otherwise there are two eyes.
    parts = [(0, face["wide"])] if "wide" in face else [(-1, face["left"]), (1, face["right"])]
    for side, rows in parts:
        w, h = len(rows[0]), len(rows)
        cells = {(c, h-1-r) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "#"}
        cs = [[(CX + side*EYE_X + (x-w/2)*PIXEL, EYE_Y + (y-h/2)*PIXEL) for x, y in loop]
              for loop in trace(cells)]
        ys = [y for c in cs for _, y in c]
        mid, k = (min(ys)+max(ys))/2, min(.5, SHUT/(max(ys)-min(ys)))
        for c in cs:
            opened.append(c)
            # holes close up completely, so a blink always ends in a solid line
            shut.append([(x, mid if area(c) > 0 else mid+(y-mid)*k) for x, y in c])
    return opened, shut

def eye_variations(before, opened, shut, after):
    o = [p for c in opened for p in c]; s = [p for c in shut for p in c]
    pad = lambda ds: [(0, 0)]*before + ds + [(0, 0)]*(after+4)
    r = lambda p: (round(p[0]), round(p[1]))
    blink = [(0, r(b)[1]-r(a)[1]) for a, b in zip(o, s)]
    tv = [TupleVariation({"BLNK": (0, 1, 1)}, pad(blink))]
    for tag, d in (("GAZX", (GAZE_X, 0)), ("GAZY", (0, GAZE_Y))):
        for sign, sup in ((1, (0, 1, 1)), (-1, (-1, -1, 0))):
            tv.append(TupleVariation({tag: sup}, pad([(d[0]*sign, d[1]*sign)]*len(o))))
    return tv

box = lambda x0, y0, x1, y1, **k: rect(CX+x0*S, CY-y1*S, CX+x1*S, CY-y0*S, **k)
SLOTS, LED_Y = (-6.16, -3.5, -0.88), -6.2
led = lambda x, r, **k: box(x-r, LED_Y-r, x+r, LED_Y+r, **k)

glyphs, metrics, cmap, gvar = {}, {}, {}, {}
def add(name, contours, width, var=None):
    g = glyphs[name] = glyph(contours)
    metrics[name] = (width, round(min((p[0] for c in contours for p in c), default=0)))
    if var: gvar[name] = var

add(".notdef", [rect(0, 0, 500, 700), rect(100, 100, 400, 600, hole=True)], 600)
add("space", [], 400); cmap[32] = cmap[160] = "space"
for line in (HERE / "letters.txt").read_text().splitlines():
    ch, rows = line[0], line[2:].split("|")
    cells = {(c, 6-r) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "#"}
    name = UV2AGL[ord(ch)]
    add(name, [[(x*CELL+50, y*CELL) for x, y in l] for l in trace(cells)], (len(rows[0])+1)*CELL)
    # Capitals share the lowercase glyphs, so "Sleepy" and "SLEEPY" work too.
    for c in {ch, ch.upper()}: cmap[ord(c)] = name
cmap[0x2019] = cmap[0x2018] = "quotesingle"
cmap[0x201C] = cmap[0x201D] = "quotedbl"
cmap[0x2013] = cmap[0x2014] = "hyphen"

add("bot.sides", [box(-8.85, -7, 8.85, 7)], FACE_W)
add("bot.body", [box(-7.9, -7.9, 7.9, 7.9)], FACE_W)
# One light from the top left: a lit edge, a shaded base and a bevel on the screen.
add("bot.hi", [box(-7.9, -7.9, 7.9, -7.4), box(-7.9, -7.4, -7.5, 7.9)], FACE_W)
add("bot.lo", [box(-7.9, 7.1, 7.9, 7.9), box(7.4, -7.4, 7.9, 7.1), box(-7.1, -3.95, 7.1, -3.5), box(-8.85, 6.2, -7.9, 7), box(7.9, 6.2, 8.85, 7)], FACE_W)
add("bot.bevel", [box(-7.1, 6.3, 7.1, 6.6)], FACE_W)
add("bot.screen", [box(-7.1, -3.5, 7.1, 6.3)], FACE_W)
for i, x in enumerate(SLOTS):
    add(f"led{i}.slot", [led(x, 1.1)], FACE_W)
    add(f"led{i}.glow", [led(x, 0.875)], FACE_W)
    add(f"led{i}.core", [led(x, 0.55)], FACE_W)

rgba = lambda h, a=1: tuple(int(h[i:i+2], 16)/255 for i in (1, 3, 5)) + (a,)
# Entries 0-4 are stable: override them in CSS with @font-palette-values.
palettes = [[rgba(c) for c in p] for p in (
    ("#1f1e1f", "#302f31", "#08080a", "#f2f2f2", "#000000"),     # 0 charcoal
    ("#cfc9bf", "#f4f0e8", "#17161a", "#f2f2f2", "#b5aea2"))]    # 1 chalk
index = {}
def color(h, a):
    if (h, a) not in index:
        index[h, a] = len(palettes[0])
        for p in palettes: p.append(rgba(h, a))
    return index[h, a]

colr = {}
LIGHT = [("bot.hi", color("#ffffff", .2)), ("bot.lo", color("#000000", .22)), ("bot.bevel", color("#ffffff", .18))]
for name, face in FACES.items():
    opened, shut = eyes(face)
    n = sum(map(len, opened))
    add(f"eyes.{name}", opened, FACE_W, eye_variations(0, opened, shut, 0))
    # One-color fallback for apps without color font support.
    shell = [box(-7.9, -7.9, 7.9, 7.9), box(-7.1, -3.5, 7.1, 6.3, hole=True)]
    shell += [led(x, 0.8, hole=True) for x in SLOTS]
    add(f"face.{name}", shell+opened, FACE_W, eye_variations(4*len(shell), opened, shut, 0))
    layers = [("bot.sides", 0), ("bot.body", 1), *LIGHT, ("bot.screen", 2)]
    for i, h in enumerate(face["leds"]):
        layers += [(f"led{i}.slot", 4), (f"led{i}.glow", color(h, 0.55)), (f"led{i}.core", color(h, 1))]
    colr[f"face.{name}"] = layers + [(f"eyes.{name}", 3)]

for name, chars in EMOJI.items():
    if name not in FACES: continue
    for c in chars:
        assert ord(c) not in cmap, f"{c} maps to two faces"
        cmap[ord(c)] = f"face.{name}"
add("vs16", [], 0); cmap[0xFE0F] = "vs16"   # the invisible "show as emoji" mark

# ---- costumes ---------------------------------------------------------------
# cos.X draws the shell, screen and outfit with no width; look.F then draws the
# LEDs and eyes on top. So every face can wear every costume.
CLOTH = dict(R="#d8262f", W="#fbf8f2", K="#1c1b1d", Y="#f2b632", O="#f07f1e", G="#35a853", D="#1c6b3c", B="#2e6be6",
             C="#57d0f0", P="#ff5fa8", V="#7d56c9", N="#7a4a28", T="#c8794a", S="#b9bec9")
COSTUMES, _c, _g = {}, None, None
for line in (HERE / "costumes.txt").read_text().splitlines():
    if not line.strip() or line[0] == "#": continue
    if line[0] == "@": _g = line[1:]
    elif "|" in line:
        name, shell, screen, over, ws = line.split("|")
        _c = COSTUMES[name] = dict(shell=shell, screen=screen, over=int(over), words=[w.strip() for w in ws.split(",")], rows=[], group=_g)
    else: _c["rows"].append(line)
darker = lambda h: "#" + "".join(f"{int(int(h[i:i+2], 16)*.7):02x}" for i in (1, 3, 5))
TOP = CY + 7.9*S
for name, c in COSTUMES.items():
    rows = c["rows"]; w = len(rows[0]); assert {len(r) for r in rows} == {w}, (name, [len(r) for r in rows])
    layers = [("bot.sides", color(darker(c["shell"]), 1)), ("bot.body", color(c["shell"], 1)), *LIGHT, ("bot.screen", color(c["screen"], 1))]
    at = lambda x, y: (CX+(x-w/2)*PIXEL, TOP+(y-c["over"])*PIXEL)
    every = set()
    for ink in sorted(set("".join(rows))-{"."}):
        cells = {(x, len(rows)-1-r) for r, row in enumerate(rows) for x, v in enumerate(row) if v == ink}
        every |= cells
        add(f"cos.{name}.{ink}", [[at(x, y) for x, y in l] for l in trace(cells)], 0)
        layers.append((f"cos.{name}.{ink}", color(CLOTH[ink], 1)))
    # Light the outfit the same way. Thin lines are left alone so they stay crisp.
    lit = {(x, y) for x, y in every if (x, y+1) not in every and (x, y-1) in every}
    dim = {(x, y) for x, y in every if (x+1, y) not in every and (x-1, y) in every and (x-2, y) in every}
    for tag, cells, tint in (("hi", lit, color("#ffffff", .28)), ("lo", dim-lit, color("#000000", .24))):
        if cells:
            add(f"cos.{name}.{tag}", [[at(x, y) for x, y in l] for l in trace(cells)], 0)
            layers.append((f"cos.{name}.{tag}", tint))
    shell = [box(-7.9, -7.9, 7.9, 7.9), box(-7.1, -3.5, 7.1, 6.3, hole=True)]
    shell += [[at(x, y) for x, y in l] for l in trace({q for q in every if q[1] >= c["over"]})]
    add(f"cos.{name}", shell, 0); colr[f"cos.{name}"] = layers
    add(f"wear.{name}", [], 0)
for name, face in FACES.items():
    opened, shut = eyes(face)
    add(f"look.{name}", opened, FACE_W, eye_variations(0, opened, shut, 0))
    colr[f"look.{name}"] = colr[f"face.{name}"][3+len(LIGHT):]
add("slot", [], 0)

# Whole words only: "sad" becomes a face, "saddle" stays text.
words = [(w, n) for n in FACES for w in [n, *ALIASES.get(n, [])]]
assert len({w for w, _ in words}) == len(words), "a word maps to two faces"
rules = []
for w, n in sorted(words, key=lambda t: -len(t[0])):
    seq = " ".join(cmap[ord(c)]+"'" for c in w)
    rules += [f"ignore sub @WORD {seq};", f"ignore sub {seq} @WORD;", f"sub {seq} by face.{n};"]
# "angry+diwali" dresses a face. A costume's own word shows a happy robot in it.
taken = {w for w, _ in words}
wear, solo = [], []
both = sorted(((w, n) for n, c in COSTUMES.items() for w in dict.fromkeys([n]+c["words"])), key=lambda t: -len(t[0]))
assert len({w for w, _ in both}) == len(both), "two costumes share a word"
for w, n in both:
    seq = " ".join(cmap[ord(c)]+"'" for c in w)
    wear += [f"ignore sub plus' {seq} @WORD;", f"sub plus' {seq} by wear.{n};"]
    if w not in taken: solo += [f"ignore sub @WORD {seq};", f"ignore sub {seq} @WORD;", f"sub {seq} by solo.{n};"]
for n in COSTUMES: add(f"solo.{n}", [], FACE_W)
nl = chr(10)
dress = f"""lookup WEAR {{ {nl.join(wear)} }} WEAR;
lookup SOLO {{ {nl.join(solo)} }} SOLO;"""
dress2 = f"""lookup SOLO2 {{ {nl.join(f"sub solo.{n} by cos.{n} look.happy;" for n in COSTUMES)} }} SOLO2;
lookup SPLIT {{ {nl.join(f"sub face.{n} by slot look.{n};" for n in FACES)} }} SPLIT;
lookup UNDRESS {{ sub [{" ".join("face."+n for n in FACES)}]' lookup SPLIT [{" ".join("wear."+n for n in COSTUMES)}]; }} UNDRESS;
lookup DRESS {{ {nl.join(f"sub slot' [{' '.join('look.'+f for f in FACES)}] wear.{n} by cos.{n};" for n in COSTUMES)} }} DRESS;"""
wordset = " ".join(cmap[ord(c)] for c in "abcdefghijklmnopqrstuvwxyz0123456789")
fea = f"""languagesystem DFLT dflt; languagesystem latn dflt;
@WORD = [{wordset}];
{dress}
lookup MOODS {{ {chr(10).join(rules)} }} MOODS;
{dress2}
feature rlig {{ lookup WEAR; lookup SOLO; lookup MOODS; lookup SOLO2; lookup UNDRESS; lookup DRESS; }} rlig;
"""

fb = FontBuilder(UPM, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=1200, descent=-200)
fb.setupNameTable({"familyName": "Lilpix", "styleName": "Regular", "psName": "Lilpix-Regular",
    "uniqueFontIdentifier": "Lilpix 1.000", "fullName": "Lilpix", "version": "Version 1.000",
    "copyright": "Copyright (c) 2026 Dhruv Suthar", "designer": "Dhruv Suthar",
    "vendorURL": "https://lilpix.dhrv.pw"})
fb.setupOS2(sTypoAscender=1200, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=1200,
    usWinDescent=200, sxHeight=500, sCapHeight=700, fsSelection=0x40 | 0x80, version=4)
fb.setupPost()
fb.setupFvar([("BLNK", 0, 0, 100, "Blink"), ("GAZX", -100, 0, 100, "Gaze X"),
              ("GAZY", -100, 0, 100, "Gaze Y")], [])
fb.setupGvar({g: gvar.get(g, []) for g in glyphs})
fb.setupStat([dict(tag=t, name=n, ordering=i, values=[dict(value=0, name="Regular", flags=2)])
              for i, (t, n) in enumerate((("BLNK", "Blink"), ("GAZX", "Gaze X"), ("GAZY", "Gaze Y")))])
fb.setupCOLR(colr, version=0)
fb.setupCPAL(palettes)
fb.addOpenTypeFeatures(fea)
fb.save(HERE / "Lilpix.ttf")
fb.font.flavor = "woff2"
fb.font.save(HERE / "Lilpix.woff2")
for f in ("Lilpix.ttf", "Lilpix.woff2"): print(f, (HERE / f).stat().st_size, "bytes")
print(len(FACES), "faces,", len(COSTUMES), "costumes,", len(glyphs), "glyphs,", len(words), "trigger words")
