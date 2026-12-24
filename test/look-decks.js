"use strict";

// Outlines for the sweep over the look (sweep.js): each kind of slide with little and with
// much in it, in four languages and one that is not told. Everything in them is made up. Each
// slide says its kind where the reader would tell another one.

const DECKS = {
  parcels: { lang: "en", outline: `
# cover: What a courier knows about your parcel

# cover: Saturday
is the best day to send a parcel.

# text: A parcel that fits through the letter box arrives.
All the others wait for you.

# list: Five things that slow a parcel down
- A door with no name on it
- A bell that nobody hears
- The wrong floor
- Rain on the label
- A dog at the gate

# list:
- Tape
- Box

# list: A box that comes back in one piece
Pack from the outside in.
1. Tape the bottom twice, across and along
2. Put paper in all four of the corners
3. Leave two fingers of air on every side
4. Wrap each piece, never two in one sheet
5. Write the address on the box itself too
6. Shake it: if you can hear it, open it up
7. Take a picture before you close the lid

# number: 42 minutes
from the shop's counter to your door, across the whole town.

# number: 1 in 5
parcels has a phone number that nobody answers.

# number: $1.2M
worth of flowers went out in May.

# quote:
> Four floors, no lift,
> a dog behind the door,
> and then a glass of water
> from somebody I had never met.
Ilse Brandt
on a Tuesday in July

# compare: Small or large?
## Bag
## Van
For a bed, a table, a plant that is taller than you

# compare:
## Today
4.90
## Tomorrow
2.90

# end: Send it
hopla.example
` },

  bread: { lang: "en", outline: `
# cover: Bread
Flour, water, salt
and a night of doing nothing

# list: Sunday
- Mix
- Wait

# list:
What you need:
- 500 g flour
- 350 g water
- 10 g salt
- 2 g yeast

# list:
1. Mix it in the evening, with your hands
2. Leave it covered beside the oven
3. Fold it once before you go to bed
That is all of the work.

# text: The first loaf is for the birds, the second for you, the third for the neighbours who have smelled both.

# number: 72%
water, counted against the flour.

# number: 10\u201312 hours
at room temperature,
or a night in the fridge.

# quote:
> The dough knows when it is ready. You only have to be at home.

# text:
Cut it when it is cold.
Not before.

# text:
A knife with teeth, and no pressure from above.
Paper around it, never plastic, or the crust goes soft.
On the third day it is toast.
On the fifth it is breadcrumbs, and they keep for months in a jar.

# text: ~~4.90~~ **0.80**
The flour costs little. \`npx loaf --rye\` tells you how much of it.

# number: Twice as cheap
as the loaf from the shop, and it lasts for three days.

# end: Bake
Tell us how it went.
orchard-row.example/bread
` },

  long: { lang: "en", outline: `
# cover: How we cut the way from a merged change to a live page to under three minutes
and what we would not do again

# text: Nobody on the team remembers who wrote the script that every release still waits for, \
and everybody on the team is afraid of the day it stops.

# text: We moved one step at a time, and wrote down each one
First the tests ran side by side, and the slowest file set the pace for all the others.
Then the pictures were made once and kept, in place of at every build.
Then the pages that nobody had changed stayed where they were.
The last step was to delete the script.

# list: Seven questions to ask before you add another step
- Who reads its result, and on which day?
- What happens when it fails at night?
- Does it say what went wrong in plain words?
- Can somebody new run it alone?
- Is it slower than doing it by hand?
- Which older step can go in its place?
- Who takes it out again?

# number: 1 290 000 minutes
of waiting a year, counted over all the people who sat in front of a bar that moved from left to right.

# quote: A note to myself
> “I used to start a release, make tea, drink the tea, wash the cup and come back \
to a page that said it had failed in the second minute, eleven minutes before I looked.”
Aleksandra Wojciechowska, who keeps the release notes of a team of forty

# compare: What we stopped doing, and what we do now
## Before the change
- One long run for every small change
- A message to forty people when it failed
- A script that nobody dared to touch
## After the change
- Only what changed is built again
- A message to the one who changed it
- Forty lines that everybody has read

# end: Read all of it, with the numbers
releases.example/how/we-cut-the-way-to-three-minutes
` },

  short: { lang: "en", outline: `
# cover: Ship it.

# text: Rest

# text: Sleep is part of the work.

# list: Two rules
- Be kind
- Be early

# number: 3 days

# quote:
> “Less.”

# compare: Then and now
## Then
Fax
## Now
Chat

# number: 0
errors

# text: Sleep
Then ship.

# end: Thanks
` },

  pictures: { lang: "en", outline: `
# picture: The oven is on.
![An oven](wide.png)

# picture: Six in the morning, before the first bus
the first loaves come out
![A bakery](long.png)

# picture:
![A phone](phone.png)

# picture: The order, on your phone
one line, and no account
![A phone](phone.png)

# picture: Upright, and cut to half the slide
![A table](tall.png "fill")

# picture: Upright, and whole
as the camera took it
![A table](tall.png)

# picture:
the first line stands in for the large one
![A square](square.png)

# picture: A small one keeps its size
![A small picture](little.png)

# picture: Without its ground
the loaf alone
![A loaf](cut-out.png)

# picture:
![A loaf](cut-out.png)

# compare: One night
## Then
flour and water
![A phone](phone.png)
## Now
bread
![A table](tall.png)

# compare: Two pages
## The old one
![A page](page.png)
## The new one
with prices
![A page](wide.png)

# compare:
## March
![A page](wide.png)
## May
![A page](page.png)
` },

  arabic: { lang: "ar", outline: `
# cover: اعثر على التسرب قبل أن يصل إلى أرضيتك

# list: خمسة أماكن ابدأ بها
- تحت حوض المطبخ
- خلف الغسالة
- بجانب السخان
- أسفل مغسلة الحمام
- حيث تدخل الأنابيب إلى الجدار

# number: 31 لترا
هذا ما يفقده في اليوم صنبور يقطر مرة كل ثانية.

# quote:
> «رنّ الجهاز يوم الأحد، ووجد السباك شقا خلف السخان بالكاد أستطيع رؤيته.»
مارا، صاحبة مقهى

# compare: قبل وبعد
## قبل
لا أحد يعرف من أين يأتي الماء.
## بعد
رسالة على هاتفك في الدقيقة الأولى.

# picture: الصورة على اليسار
![هاتف](phone.png)

# end: اسألنا أي جهاز يناسبك
tidewell.example
` },

  japanese: { lang: "ja", outline: `
# cover: 水漏れを、床に届く前に見つける

# list: 最初に見る五つの場所
- 台所の流しの下
- 洗濯機のうしろ
- 給湯器のそば
- 洗面台の下
- 配管が壁に入るところ

# number: 31リットル
一秒に一滴落ちる蛇口から、一日に失われる水の量です。

# quote:
> 「日曜日に鳴りました。配管工が給湯器のうしろに、ほとんど見えないひびを見つけました。」
マーラ、カフェの店主

# text: 鳴ったときにすること
まず元栓を閉めます。
水まわりの電源を切ります。
拭く前に写真を撮ります。

# end: どのセンサーが合うか、聞いてください
tidewell.example
` },

  // Its language is left out, as that of Chinese signs alone is.
  chinese: { lang: "", outline: `
# cover: 今天早上的面包等了一整夜才进烤箱

# text: 慢一点更便宜
面团在你睡觉的时候自己发起来，不需要任何人站在旁边。
第二天早上，把它放进烤箱就好。

# list: 需要的东西
- 面粉
- 水
- 盐
- 一个安静的晚上

# end: 今晚就试一次
hopla.example
` },

  german: { lang: "de", outline: `
# cover: Datenschutzgrundverordnung in fünf Minuten

# list: Was jede Lieferung braucht
1. Handelsrechnung
2. Ursprungszeugnis
3. Versicherungsbestätigung
4. Ausfuhranmeldung

# number: 18 Arbeitstage
dauert die Genehmigung, wenn alle Unterlagen vollständig sind.

# quote:
> „Früher habe ich jeden Freitag zwei Stunden Rechnungen abgetippt, heute sind es zehn Minuten.“
Karin Vogel, führt eine Tischlerei am Fluss

# compare: Selbst machen oder abgeben?
## Selbst
Günstiger, aber jede Änderung der Vorschriften trifft Sie zuerst.
## Abgeben
Ein Ansprechpartner, der die Zollbestimmungen täglich liest.

# text: Der Donaudampfschiff&shy;fahrtskapitän liest mit
und die Rindfleischetikettierung auch.

# end: Fragen Sie uns
harbour.example
` },
};

module.exports = { DECKS };
