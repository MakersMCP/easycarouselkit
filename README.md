<img src=".github/assets/icon.svg" alt="" width="72" height="72">

# easycarouselkit

Lay words out as slides for a carousel post on Instagram, LinkedIn, TikTok or X, or as one single card, in the product's own colors, fonts and logo, as PNG and PDF, with every line checked to fit and to be readable on a phone.

```markdown
# Find the leak before it finds your floor

# Three places to look first
- Under the kitchen sink
- Behind the washing machine
- Where the pipes enter the wall

# 31 litres
is what a tap that drips once a second loses in a day.

# Ask us which sensor fits
tidewell.example
```

```bash
npx easycarouselkit@latest leak.md --brand easybrandkit-tidewell.example --for linkedin
```

![Eight slides in two rows, each divided into two flat fields. Above, with light fields: the cover "Free kits for makers. One MCP.", a list of three places to look for a leak, a drawn cardboard box over the words "Fits through no letter box", and the figure 31 litres. Below, with dark fields: the cover "What a courier knows about your parcel", a comparison of delivery at the door and at the shop, a quote with a line under it, and a last slide with an address.](.github/assets/slides.png)

Slides as the kit draws them, for MakersMCP and for two brands made up for this page, Hopla and Tidewell, in light and in dark.

The words are an outline in ordinary Markdown, and they stand on the slides as they are written: easycarouselkit adds none, shortens none, and draws no sign of its own beside them. Words that do not fit are named with their slide and line, and then nothing is written.

## What you get

```
easycarouselkit-find-the-leak-before-it-finds-your-floor/
  01.png ... 04.png   the slides, 1080 px wide
  carousel.pdf        all of them, a page each, with words that can be found and copied
  jpg/01.jpg ...      the same as JPEG, where a place needs it
  sheet.jpg           all slides with their numbers, to look at first; sheet-2.jpg and on for more than 12
  CAROUSEL.md         what to hand over, what to look at, the words and an alt text of each slide, how to post, the fonts' licenses
  carousel.json       the same for tools, and for the next run
  source/             the outline, the brand, the fonts and the pictures, for a change; not for handing over
```

- Eight kinds of slides, told by what stands under the large line: a cover, a statement, a list, a big number, a quote, a picture, a comparison of words or of two pictures, and an end.
- A slide is divided by a straight edge, a comparison of pictures by more than one, into flat fields of the brand's color, its page and its ink, or a tone between these two; one with nothing but a large line or a picture may be a single field. Large words stand on that edge and small ones hang from it. No box, no shadow, no gradient and no page number is drawn.
- The logo stands at the foot of each slide, on the first and the last one larger unless it is very wide. A brand folder's logo that is a sign alone, no wider than 1.5 times its height and with no words the kit can make out in it, has the brand's name beside it on a cover, an end and a single card, where there is room for the two; a logo given by hand has none beside it, and no logo has one where there is a `--sign`. Where the words need its place, where it is too wide to be read that small or where its colors cannot be seen, it is left off, or the brand's name stands there, and the answer says on which slides.
- 4:5 for the feeds, 1:1, or 9:16 for TikTok, where the words keep clear of the app's buttons. Light or dark, whichever the brand's page is, or the one you ask for: one you ask to be dark has no light field but one in the brand's own color, or under a see-through picture with dark lines.
- With an [easybrandkit](https://github.com/MakersMCP/easybrandkit) folder the colors and the logo are the brand's, and with an [easyfontkit](https://github.com/MakersMCP/easyfontkit) folder the letters are. Without either the slides are black and white in the system's font.
- Each finished slide is checked: every word of the outline is on it, once, whole and uncovered, none smaller than 40 px (the sign at its foot 33), each with a contrast of 4.5:1, or 3:1 in a line of 64 px or more. The lines of the PDF are compared with those of the pictures.
- For each place you name, what it takes is checked too: how many slides, how large a file, which shape. `CAROUSEL.md` says how to post there.
- The same call gives the same files. After a change, the answer names the slides that are not as they were.

## The outline

| write | gives | holds at most |
| --- | --- | --- |
| `# ` and up to two lines, first or last | a cover, an end | 2 lines |
| `# ` and lines | a statement | 4 lines |
| `# ` and lines with `- ` or `1. ` | a list | 7 items, a line above them and one under them |
| `# 31 litres` and a line that says of what | a number | 2 lines |
| `> ` and the words that were said, who said it in the next line | a quote | 4 lines, 2 for who |
| `![what it shows](file.png)` with a large line and one line, or alone | a picture | 1 picture, 1 line |
| two `## `, each with lines, items or a picture under it | a comparison | 4 lines or items a half, or a picture with 1 line |

A line `---` begins a slide without a large line. Another kind is written before the words, as in `# text: 31 litres`: cover, text, list, number, quote, picture, compare or end. `"fill"` after a picture's name, as in `![The path](path.jpg "fill")`, lets it fill its place and cuts what is too much. `**heavier**`, `` `a command` ``, `~~an old price~~`, `<br>` and `&shy;` for a place where a long word may break are drawn as they should be. Something that still has to be written goes in square brackets, as `[price]`, and the answer names it.

A deck made for Marp or Slidev is read as well: its settings are passed over, and the answer says so. Links, tables, blocks of code, `###` and other HTML are refused, each with its line and what to write instead.

## Requirements

- Node.js 22 or newer.
- Google Chrome 133 or newer, or a Chromium, Edge or Brave of the same age. It is looked for on your PATH and where macOS and Windows install it; `CHROME_PATH` names another one, as a whole path or a name on your PATH. Its tests run with Google Chrome and Node.js 22 and 24 on Ubuntu 22.04, on Ubuntu 24.04 and on GitHub's ubuntu-latest runner, on every push and before every release, and ran with Google Chrome 155 on Ubuntu 26.04. It is written for macOS and Windows as well: 0.1.1 from npm ran on macOS 15 and macOS 26 (arm64) and on Windows Server 2025, with Google Chrome 159, on 2026-12-24. Chromium, Edge and Brave have not been tried.
- A font that has the letters of your words, in `--fonts` or on the computer. A letter no font has stops the run and is named.
- About 1 GB of free memory for 35 slides with a large photo each, which take one to three minutes; ten slides of words need less than half of that, and less than half a minute. Pictures as large as one carousel may hold took 2 GB. An SVG whose dashes draw far more than its file holds can take several GB; such a drawing is better given as PNG.
- For those 35 slides also about 100 MB of room in the temporary folder and 170 MB where they go; ten slides of words need a few MB, and pictures as large as one carousel may hold took up to 220 MB and 300 MB. `TMPDIR` names another temporary folder.
- No network and no API key. Chrome runs offline, and nothing leaves your computer. There are no npm dependencies.

## Use it with your agent

easycarouselkit ships as an [Agent Skill](https://agentskills.io). Install it once and your agent runs it by itself when you ask for slides:

```bash
npx skills add MakersMCP/easycarouselkit
```

That covers Claude Code, Codex, Cursor and the other agents the [`skills`](https://github.com/vercel-labs/skills) CLI supports. In Claude Code you can add it as a plugin instead:

```
/plugin marketplace add MakersMCP/easycarouselkit
/plugin install easycarouselkit@easycarouselkit
```

In Codex:

```bash
codex plugin marketplace add MakersMCP/easycarouselkit
codex plugin add easycarouselkit@easycarouselkit
```

In GitHub Copilot CLI:

```bash
copilot plugin marketplace add MakersMCP/easycarouselkit
copilot plugin install easycarouselkit@easycarouselkit
```

In Pi it is one package:

```bash
pi install npm:easycarouselkit
```

In DeepSeek Harness it is a plugin of a profile, here of `web`:

```bash
dsh plugin --profile web add easycarouselkit
```

Then ask as usual:

> Make a LinkedIn carousel out of our release notes, in our site's colors

> One card with this quote for Bluesky

> The same for TikTok, and slide 3 is too full

The agent writes the outline and shows it to you, writes the parameters into a file and runs the kit with `--params-once`, so that no word of yours stands in a shell command. The skill carries its own script and installs nothing else.

## Use it from the command line

```
npx easycarouselkit@latest <outline> [options]
npx easycarouselkit@latest --carousel <dir> [options]
npx easycarouselkit@latest --params - | --params-once <file> | --params <file>

  --brand <dir>       an easybrandkit folder, or its brand.json or _brand.yml:
                      the colors, the fonts by name and the logo (default:
                      black and white in the system's font). A logo of it
                      without words, about as wide as high, has the brand's
                      name beside it on a cover, an end and a card, where
                      there is room and no --sign
  --fonts <dir>       an easyfontkit folder or its fonts.css: the font files
                      (default: the brand's font where this computer has it)
  --pictures <dir>    where the pictures named in the outline are, or a file
                      in that folder; can be given up to 40 times (default:
                      the folder of the outline's file, else the folder the
                      run starts in)
  --carousel <dir>    an earlier carousel, or its carousel.json: the same
                      call again with the options given here put over it. With
                      an outline too, its words are the new ones
  --for <places>      instagram, linkedin, tiktok, x, threads, facebook or
                      bluesky, several with commas: what each takes is
                      checked, and tiktok gets JPEGs too, as does a slide
                      whose PNG is too large for a place
  --shape <shape>     4:5, 1:1 or 9:16 (default: 4:5, and 9:16 for tiktok
                      alone)
  --theme <name>      light or dark (default: as the brand's own page, which
                      keeps its light fields where it is dark)
  --color <color>     the brand's color, like #1a6b45 or 1a6b45
  --ground <color>    what the words stand on; one that is not of the --theme
                      given becomes the color of the words
  --ink <color>       the words; an ink that cannot be read on the ground is
                      refused, or is the page itself where --theme asks for
                      another page than the brand's
  --logo <file>       an SVG or PNG file, or none: the brand's name stands in
                      its place, and nothing where there is a --sign. Words
                      in an SVG have to be outlines or have their font in the
                      file; else give a PNG. A logo given here has no name
                      beside it
  --font <family>     one font for all words, by its name in --fonts or on
                      this computer
  --sign <words>      a handle or an address for the foot of each slide, at
                      most 40 letters, or none
  --lang <tag>        the language of the words, like en, de or zh-Hant
                      (default: told from the words where they leave no doubt)
  --pdf <kind>        text, pictures or none (default: text, a PDF with real
                      words in it, and none for a card)
  --out <dir>         the folder to write, one that is not there yet or is
                      empty (default: ./easycarouselkit-<the first words>,
                      with -2 and on where that is there)
  --json              print one JSON object instead of a summary
```

The outline is a file, or the text itself where it has a line break or begins as a slide does. It holds at most 64 KiB, 35 slides and 40 pictures; a picture is a JPEG, PNG, WebP, GIF, AVIF or SVG of at most 64 MiB and 50 million pixels (an SVG 8 MiB and 20,000 parts). All pictures of one carousel together may hold 128 MiB as they are made ready for the slides, and its SVG files 32 MiB and 100,000 parts. An SVG that makes grain, or has a photo or a gradient under a filter or in a pattern, goes into the PDF as pixels, the words in it too, and those pixels count under the 128 MiB. A PDF of more than 256 MiB is not written. Forty photos of 12 megapixels that fill their slides held 84 MiB; three large see-through PNG can hold more than 128.

The same options go as one JSON object with `--params -` on stdin, `--params-once <file>`, which reads the file and removes it once the kit takes the parameters, or `--params <file>`, which keeps it. Each is named by its flag without the two dashes:

```json
{"outline": "leak.md", "brand": "easybrandkit-tidewell.example", "for": ["linkedin", "instagram"], "sign": "@tidewell"}
```

A run ends with 0 when all is done, with 2 when the call or the words have to be put right, and with 1 for a failure.

## Change a carousel

```bash
npx easycarouselkit@latest leak.md --carousel easycarouselkit-find-the-leak-before-it-finds-your-floor
```

An earlier carousel is made again with what you give now put over it: a new outline, another place, another brand, one new picture. The rest comes from its `source/`, also after the folder was moved. The new one gets a folder of its own, so nothing is ever replaced.

## Limits

- It does not know whether your words are true.
- No animation and no video, no charts, tables or blocks of code, no words on top of a picture, no landscape shape.
- It does not post. How to post at each place is in `CAROUSEL.md`; what each place takes was read on its own pages on 2026-12-24, and the space TikTok's buttons cover is a vendor's measure.
- One look, in your brand's colors and fonts, and no templates.
- A letter the brand's font does not have is drawn in another font, and the answer names it. A font without accents has no accents here either.
- Carousels in English, German, Turkish, Arabic, Japanese and Korean were drawn and looked at; other languages go by the same rules, and nobody has looked at one yet. The words of an Arabic PDF may be copied with two letters changed about, while the slides are right.
- Whole pages as pictures cannot be read on a phone: cut a screenshot to what the slide speaks of. A long word in a large line keeps the whole line smaller, or, as a rule from 20 letters on, gets a line and a smaller size of its own, unless `&shy;` says where it may break.
- It tells you what easyfontkit found about a font's license, and leaves to you whether you may use it. `source/` holds whole font files; keep it to yourself. In the PDF a font keeps its names, and what else its file says about itself, such as who bought it, is taken out.

## See also

- [easybrandkit](https://github.com/MakersMCP/easybrandkit) saves a site's real logo files, colors and fonts as a brand kit.
- [easyfontkit](https://github.com/MakersMCP/easyfontkit) saves the fonts a website really uses, with their licenses.
- [easyscreenshotkit](https://github.com/MakersMCP/easyscreenshotkit) takes the screenshots a slide can show.
- [makersmcp](https://github.com/MakersMCP/makersmcp) brings the kits to your agent as one MCP server.

## License

MIT
