# Lilpix Feels

A font that reads how a line feels. Start a line with `@` and a small pixel robot shows it.

![A yellow meter with three gauges, a topic dial and a pixel-faced robot on top. Its red probe touches the line “i finally fixed the bug”.](./site/public/og.png)

[Website](https://lilpix-feels.dhrv.pw) · [How it works](https://lilpix-feels.dhrv.pw/how-it-works/) · [Words](https://lilpix-feels.dhrv.pw/words/) · [Costumes](https://lilpix-feels.dhrv.pw/costumes/) · [Download](https://github.com/0xdhrv/lilpix-font/raw/main/site/public/fonts/LilpixFeels.zip)

- **No script:** all of it is OpenType substitution. Nothing you type goes anywhere, and copying a line gives you your own words back.
- **1,690 words and phrases:** English, with some Hindi and Gujarati. “Not” flips a feeling, “very” pushes it further, and what follows “but” counts double.
- **230 costumes:** name a festival or a character and the robot dresses up.
- **It blinks and looks around:** variable axes `BLNK`, `GAZX` and `GAZY`.

It can't spot sarcasm. Lines that wrap are only tested in Chromium; elsewhere, keep each one on a single line.

## Use it

Install the TTF from the zip, or use the web font:

```css
@font-face {
  font-family: "Lilpix Feels";
  src: url("/fonts/LilpixFeels.woff2") format("woff2");
}

/* Letter-spacing turns ligatures off, so leave it at 0. */
.feels {
  font-family: "Lilpix Feels";
  letter-spacing: 0;
  white-space: nowrap;
}
```

```html
<p class="feels">@ i finally fixed the bug</p>
```

There is a second font here, **Lilpix**, which turns a single word such as `sleepy` into a face. [`font/README.md`](./font/README.md) covers both.

## Build the fonts

The words are in [`font/lexicon.txt`](./font/lexicon.txt) and the costumes in [`font/costumes.txt`](./font/costumes.txt). After a change, with [uv](https://docs.astral.sh/uv/):

```bash
cd font
uv run --with fonttools --with brotli python feels.py
```

This builds both fonts. It prints overflow notices while it packs the rules, which are harmless.

## Run the site

Needs [Node](https://nodejs.org) 24.

```bash
cd site
npm install
npm run dev
```

| In `site/`       | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `npm run data`   | Bring a rebuilt font and its words into the site, and pack the zip   |
| `npm test`       | Test the site’s reader against the font (needs `brew install harfbuzz`) |
| `npm run check`  | Type-check                                                           |
| `npm run build`  | Build to `dist/`                                                     |
| `npm run og`     | Redraw the share images from the build (needs Google Chrome)         |
| `npm run deploy` | Build, then publish to Cloudflare                                    |

The site is made with [Astro](https://astro.build), [three.js](https://threejs.org), [Anime.js](https://animejs.com) and [Ruido](https://ruido.ana.sh), and set in [Geist](https://vercel.com/font).

## License

Made by [Dhruv Suthar](https://dhrv.pw).

The fonts, everything in `font/` and `site/public/fonts/`, are under the [SIL Open Font License 1.1](./OFL.txt). The rest of the site is under the [MIT License](./site/LICENSE).
