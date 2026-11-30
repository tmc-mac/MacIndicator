# The Good People: The Life of a Candle & The Two States

13-slide study deck (16:9 PDF) for complete beginners. Education only.

- `The-Life-of-a-Candle.pdf`: the deck.
- `build.py`: draws every candle from an OHLC table and runs the doctrine checks; it refuses to write the deck if any check fails. Example checks:
  - the continuation close is above the lead high;
  - the visit wicks above the lead high and closes back inside;
  - bullish candles reach their low before their high in the step sequence;
  - the four 1HR candles add up exactly to the 4HR follower.
  Last run: 50 of 50 checks passed, including a deck-wide rule that every candle's open and close sit inside its high-low range.
- `render.js`: Playwright export. It also runs a label-collision check (every text box against every other, plus slide bounds). Last run: 0 overlaps.
- `fonts/`: Archivo and Atkinson Hyperlegible (SIL OFL), embedded so the PDF looks the same everywhere. Atkinson Hyperlegible was chosen for beginner readability.

Rebuild:

```
python3 build.py
node render.js
```

Run both in this folder. `render.js` writes slide PNGs to `png/`.

## v2 (teaching review, 11/30)

A futures price-action educator reviewed all 13 slides. All 15 of its changes are applied.

Fixes:
- Slide 2: 5 trendline candles had their open below their own low. Their prices are fixed, and a deck-wide check now catches this.
- Slides 5 and 6: the live step-2 candle now says "red/green for now: its life is not finished". Each slide states the candle's life as "5 steps, always in this order", and the reclaim step is glossed as "(takes back the open)".
- Slide 7: "expansion" is explained, the 4HR is named as the high timeframe, and the candle now has its top wick.
- Slide 8: the follower open is drawn from the lead close and labeled "= LEAD CLOSE". The "alive" chip is neutral blue, and each key level has a plain gloss.
- Slide 10: the readout matches slide 9, and a new "AT ANY KEY LEVEL" panel shows visit vs acceptance side by side.
- Slide 11: harmony is explained as the order of operations, with 1/2 badges on the 4HR candle and the 1HR candles.
- Slide 12: the close test now has a LEAD HIGH label.
- Slide 13: the quiz has three new pictures (continuation, visit, out of harmony), so it can't be answered from memory.
- Plain-word glosses for 4HR, 1HR, intraday and the key levels.
