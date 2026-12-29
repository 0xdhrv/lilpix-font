# Lilpix, the font

Type a mood and the word becomes a lilpix face. No JavaScript: the swap is an
OpenType ligature, the color is COLR/CPAL, the blink is a variable font axis.

```css
@font-face { font-family: Lilpix; src: url(Lilpix.woff2) format("woff2"); }
.bot { font: 96px Lilpix; animation: blink 4s infinite; }
@keyframes blink {
  0%, 94%, 100% { font-variation-settings: "BLNK" 0; }
  97% { font-variation-settings: "BLNK" 100; }
}
```

| Axis | Range | What it does |
| --- | --- | --- |
| `BLNK` | 0 to 100 | Eyes open to shut |
| `GAZX` | -100 to 100 | Look left or right |
| `GAZY` | -100 to 100 | Look down or up |

Moods: neutral, happy, surprised, sleepy, angry, sad, love, dizzy, wink, laughing, excited, crying, cool, confused, skeptical, bored, calm, shy, smug, scared, alert, curious, speechless, amazed, dreaming, heartbroken, sick, rich, fire, singing, focused, gaming, coding, loading, glitch, proud, hungry, coffee, cold, charged, gloomy, spooky, winner, offline, done, nope, drained, silly, flirty, cozy, joy, angel, kiss, yummy, shush, zipped, grimace, masked, hurt, sunny, mindblown, cowboy, party, nerd, screaming, cursing, devil, dead, poop, clown, alien, cat, paw, rocket, rainbow, boom, gift, pizza, birthday, blooming, locked, searching, idea, selfie, precious, traveling, festive, stonks, vibing, strong, buggy, approved, robot, grinning, melting, ninja, eyeroll, fancy, pleading, looking, sneezy, drooling, hugging, disguised, vampire, zombie, santa, adore, star, fireworks.

Animals: dog, bunny, bear, panda, frog, monkey, pig, mouse, fox, owl, duck, fish, whale, octopus, snail, turtle, butterfly, bee, snake, crab, dino, spider, shark.

Food: apple, banana, cherry, watermelon, burger, fries, taco, sushi, ramen, icecream, donut, cookie, candy, popcorn, cheers, wine, cocktail, egg, mushroom, boba.

Nature: cactus, tree, leaf, snowman, wave, volcano, earth, comet, umbrella, tornado, palm.

Things: key, bell, book, pencil, mail, phone, tv, magnet, alarm, calendar, trash, hammer, sword, shield, anchor, balloon, car, train, ufo, tent, flag, dice, guitar, pill, scissors.

Signs: hundred, sos, okay, hello, peace, infinity, play, pause, loud, mute, wifi.
Faces from the app are in `faces.json`; font-only ones are in `extra-faces.json`,
where you can add more. Shortcuts live in `ALIASES` in `build.py`.

Emoji characters work too, through `EMOJI` in `build.py`. A face is either two
eyes (`left`, `right`) or one `wide` drawing up to 13 x 7 pixels.

Whole words only, any case. The font has the letters a-z (capitals look the
same), 0-9 and basic punctuation. Palette 0 is charcoal, palette 1 is chalk;
color 3 is the eyes:

```css
@font-palette-values --mint { font-family: Lilpix; base-palette: 0; override-colors: 3 #7dffb0; }
.bot { font-palette: --mint; }
```

## Rebuild

```sh
node export-faces.mjs path/to/lilpix   # after editing src/expressions.ts
pip install fonttools brotli
python build.py
```

## Costumes

`angry+diwali` dresses any face; `diwali` alone gives a happy robot in costume.
The outfits are pixel art in `costumes.txt`: name, shell, screen, how many rows
overlap the head, and the words that put it on.

- India and South Asia: diwali, dhanteras, bestuvaras, bhaibij, holi, navratri, uttarayan, rakhi, ganesh, janmashtami, pongal, tiranga, durga, shivratri, onam, baisakhi, lohri, bihu, gudipadwa, chhath, karvachauth, dashain, losar, rathyatra, ramnavami, saraswatipuja, hornbill, pushkar, thrissurpooram, poilaboishakh, teej, hanumanjayanti, vishu, bathukamma, hemis, avurudu, nuakhai
- Asia and the Middle East: eid, lunar, hanukkah, midautumn, dragonboat, tet, chuseok, hanami, tanabata, koinobori, songkran, loykrathong, vesak, naadam, harbin, nowruz, yalda, purim, roshhashanah, obon, gion, setsubun, hinamatsuri, awaodori, qixi, yuanxiao, doubleninth, pahiyas, sinulog, galungan, thaipusam, bunbangfai, boryeong, sukkot, passover, vardavar, eaglefestival, tbilisoba, nebuta, sanjamatsuri, shogatsu, bonomtouk, phitakhon, kadayawan, masskara, andong, pingxi, hidrellez, tubishvat, datefestival
- Africa and the diaspora: timkat, enkutatash, durbar, gerewol, umhlanga, homowo, kwanzaa, juneteenth, newyam, argungu, osun, busara, rosefestival, whalefestival, lamu, sahara, irreecha, chalewote, kuomboka, lakeofstars, imilchil, fesfestival, kaapseklopse
- The Americas: muertos, turkey, carnival, mardigras, cincodemayo, posadas, intiraymi, festajunina, fourthofjuly, canadaday, burningman, diablada, cropover, junkanoo, wintercarnival, groundhogday, tapati, vendimia, balloonfiesta, feriadelasflores, trinidad, sumfest, calgarystampede, montrealjazz, mermaidparade, statefair, superbowl, rabanos, barranquilla, parintins, piratesweek, monarch
- Europe: stpatrick, midsummer, oktoberfest, tomatina, sanfermin, stlucia, guyfawkes, bastille, sinterklaas, hogmanay, venice, lasfallas, martenitsa, feriadeabril, kingsday, cheeserolling, maslenitsa, ivankupala, santjordi, stdavids, kukeri, tulipfestival, epiphany, palio, battleoforanges, edinburghtattoo, eisteddfod, crayfishparty, lemonfestival, lavenderfestival, tourdefrance, wimbledon, walpurgis, almabtrieb, busojaras
- The Pacific: matariki, heiva, hibiscusfestival, gorokashow, teuila, yapday, vividsydney, melbournecup, heilala, maevanui, merriemonarch, pasifika, oysterfestival, canoefestival, floriade
- Everywhere: easter, valentine, birthday, newyear, pride, earthday, mothersday, fathersday, womensday, worldcup, piday, oceansday, labourday, bookday, teachersday, friendshipday, olympics, eclipse
- Christmas: santa, elf, reindeer, snowman, tree
- Halloween: pumpkin, witch, frank, dracula, kitty, devil
- Characters: king, wizard, pirate, chef, graduate, cowboy, viking, builder, alien

# Lilpix Feels

A second font that reads a whole sentence. Start a line with `@` and the robot
shows how the line feels. `lexicon.txt` holds the words, `feels.py` the model
and compiler. Rebuild with `python feels.py`.

```html
<p style="font: 48px 'Lilpix Feels'; white-space: nowrap">@ i finally fixed the bug</p>
```

Festivals and characters in a sentence put a costume on the robot.
Each known word adds invisible marks for valence, arousal, dominance and topic.
One reverse pass per channel (GSUB lookup type 8) adds them up back to the `@`.
`feels.read(text)` is the same model in plain Python, for testing. Wrapped
lines work in Chromium; other browsers are untested. English plus some Hindi and Gujarati,
and it can't spot sarcasm.
