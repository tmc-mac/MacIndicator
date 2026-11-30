const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await p.goto('file://' + __dirname + '/deck.html');
  await p.evaluate(() => document.fonts.ready);
  // label collision + bounds check
  const rep = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('section.slide').forEach((sec, si) => {
      const sr = sec.getBoundingClientRect();
      const els = [...sec.querySelectorAll('svg text, h1, .take .v, .hdr > *, .foot')];
      const boxes = els.map(e => ({ e, r: e.getBoundingClientRect(), s: (e.textContent || '').slice(0, 40) }));
      boxes.forEach(a => {
        if (a.r.left < sr.left - 1 || a.r.right > sr.right + 1 || a.r.top < sr.top - 1 || a.r.bottom > sr.bottom + 1)
          out.push(`slide ${si + 1}: OUT OF SLIDE "${a.s}"`);
      });
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, c = boxes[j].r;
        if (boxes[i].e.contains(boxes[j].e) || boxes[j].e.contains(boxes[i].e)) continue;
        const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
        if (ox > 2 && oy > 2) out.push(`slide ${si + 1}: OVERLAP "${boxes[i].s}" x "${boxes[j].s}" (${ox.toFixed(0)}x${oy.toFixed(0)})`);
      }
    });
    return out;
  });
  console.log(rep.length ? rep.join('\n') : 'labels: 0 overlaps, 0 out of slide');
  const n = await p.locator('section.slide').count();
  await p.setViewportSize({ width: 1280, height: 720 * n });
  for (let i = 0; i < n; i++) await p.locator('section.slide').nth(i).screenshot({ path: `png/s${String(i + 1).padStart(2, '0')}.png` });
  await p.pdf({ path: 'The-Life-of-a-Candle.pdf', width: '1280px', height: '720px', printBackground: true });
  await b.close();
})();
