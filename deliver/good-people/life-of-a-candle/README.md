# The Good People: The Life of a Candle & The Two States

13-slide study deck (16:9 PDF) for complete beginners. Education only.

- `The-Life-of-a-Candle.pdf`: the deck.
- `build.py`: draws every candle from an OHLC table and runs the doctrine checks; it refuses to write the deck if any check fails. Example checks:
  - the continuation close is above the lead high;
  - the visit wicks above the lead high and closes back inside;
  - bullish candles reach their low before their high in the step sequence;
  - the four 1HR candles add up exactly to the 4HR follower.
  Last run: 46 of 46 checks passed.
- `render.js`: Playwright export. It also runs a label-collision check (every text box against every other, plus slide bounds). Last run: 0 overlaps.
- `fonts/`: Archivo and Atkinson Hyperlegible (SIL OFL), embedded so the PDF looks the same everywhere. Atkinson Hyperlegible was chosen for beginner readability.

Rebuild:

```
python3 build.py
node render.js
```

Run both in this folder. `render.js` writes slide PNGs to `png/`.
