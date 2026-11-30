#!/usr/bin/env python3
"""The Good People - Module: The Life of a Candle & The Two States.

Every candle in the deck is drawn from an OHLC table by this file, and every
drawing is checked against the doctrine (CHECKS) before the HTML is written.
"""
import base64, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "deck.html")

# ---------------------------------------------------------------- palette
BG = "#0A0F17"; PANEL = "#0F1724"; LINE = "#1C2736"
INK = "#EAF0F7"; DIM = "#93A1B3"; FAINT = "#5B6A7E"
BULL = "#34D99B"; BEAR = "#FF5468"; LEVEL = "#F5B841"; TREND = "#4CC9F0"
OPENC = "#C9D3E0"

CHECKS = []          # (slide, statement, ok)


def check(slide, statement, ok):
    CHECKS.append((slide, statement, bool(ok)))


# ---------------------------------------------------------------- svg helpers
class P:
    """price -> y mapping for one plot area"""
    def __init__(self, pmin, pmax, y0, y1):
        self.pmin, self.pmax, self.y0, self.y1 = pmin, pmax, y0, y1

    def __call__(self, p):
        return self.y0 + (self.pmax - p) / (self.pmax - self.pmin) * (self.y1 - self.y0)


def t(x, y, s, size=16, weight=700, fill=INK, anchor="start", family="body", ls=0, extra=""):
    fam = {"body": "var(--body)", "mono": "var(--mono)", "head": "var(--head)"}[family]
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'text-anchor="{anchor}" style="font-family:{fam};letter-spacing:{ls}em" {extra}>{s}</text>')


def ln(x1, y1, x2, y2, stroke=DIM, w=1.5, dash=None, extra=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{w}"{d} {extra}/>'


def rect(x, y, w, h, fill="none", stroke="none", sw=1, rx=0, extra=""):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" rx="{rx}" {extra}/>'


def circ(x, y, r, fill, stroke="none", sw=0):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


BAD_CANDLES = []
ALL_CANDLES = [0]


def candle(x, w, o, h, l, c, Y, live=False, ghost=False):
    """one candlestick, x = centre"""
    ALL_CANDLES[0] += 1
    if not (l <= min(o, c) and h >= max(o, c)):
        BAD_CANDLES.append((o, h, l, c))
    col = BULL if c > o else BEAR if c < o else OPENC
    out = [ln(x, Y(h), x, Y(l), col, 2.5 if w > 30 else 2)]
    top, bot = Y(max(o, c)), Y(min(o, c))
    if abs(top - bot) < 3:
        out.append(rect(x - w / 2, (top + bot) / 2 - 1.5, w, 3, col))
    else:
        fill = col if c > o else f"url(#hatch)"
        if live:
            out.append(rect(x - w / 2, top, w, bot - top, fill, col, 2, 2, 'stroke-dasharray="6 4" fill-opacity="0.35"'))
        else:
            if c < o:   # solid backing so the hatch never shows the wick through the body
                out.append(rect(x - w / 2, top, w, bot - top, BG, "none", 0, 2))
            out.append(rect(x - w / 2, top, w, bot - top, fill, col, 2, 2))
    g = '<g opacity="0.35">' if ghost else "<g>"
    return g + "".join(out) + "</g>"


def badge(x, y, n, col=INK, fg=BG, r=13):
    return circ(x, y, r, col) + t(x, y + 5, str(n), 14, 800, fg, "middle", "mono")


def chip(x, y, s, col, size=14, pad=10, h=28, fill_op=0.14, anchor="start", w=None):
    w = w or (len(s) * size * 0.62 + 2 * pad)
    x0 = x if anchor == "start" else x - w if anchor == "end" else x - w / 2
    return (rect(x0, y - h / 2, w, h, col, col, 1.2, 4, f'fill-opacity="{fill_op}"') +
            t(x0 + w / 2, y + size * 0.36, s, size, 700, col, "middle", "mono", 0.04))


def bracket_v(x, y1, y2, col, side=1):
    """vertical bracket (body size)"""
    d = 8 * side
    return (ln(x, y1, x, y2, col, 2) + ln(x, y1, x - d, y1, col, 2) + ln(x, y2, x - d, y2, col, 2))


def svg(w, h, body):
    defs = (f'<defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            f'<rect width="7" height="7" fill="{BEAR}" fill-opacity="0.78"/><line x1="0" y1="0" x2="0" y2="7" stroke="{BG}" stroke-width="2" stroke-opacity="0.55"/></pattern>'
            f'<marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="{DIM}"/></marker>'
            f'<marker id="arrI" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M0,0 L10,5 L0,10 z" fill="{INK}"/></marker></defs>')
    return f'<svg class="dia" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{defs}{body}</svg>'


def frame(x, y, w, h, label=None):
    """HUD frame with corner brackets"""
    c = 14
    out = [rect(x, y, w, h, PANEL, LINE, 1, 6)]
    for (cx, cy, dx, dy) in [(x, y, 1, 1), (x + w, y, -1, 1), (x, y + h, 1, -1), (x + w, y + h, -1, -1)]:
        out.append(ln(cx, cy, cx + c * dx, cy, TREND, 2, extra='stroke-opacity="0.55"'))
        out.append(ln(cx, cy, cx, cy + c * dy, TREND, 2, extra='stroke-opacity="0.55"'))
    if label:
        out.append(t(x + 18, y + 26, label, 12, 700, FAINT, "start", "mono", 0.14))
    return "".join(out)


# ---------------------------------------------------------------- slides
SLIDES = []
TOTAL = 13


def slide(n, title, dia, takeaway, kicker=None, takeaway_label="TAKEAWAY"):
    SLIDES.append(dict(n=n, title=title, dia=dia, take=takeaway, kicker=kicker, tlabel=takeaway_label))


# ---- 1. title --------------------------------------------------------------
def s1():
    W, H = 1200, 600
    b = []
    # lead + follower pair, continuation, as the cover art
    Y = P(88, 148, 70, 520)
    lead = (100, 130, 96, 126); fol = (126, 142, 120, 138)
    b.append(ln(760, Y(130), 1160, Y(130), LEVEL, 2, "8 6"))
    b.append(t(1160, Y(130) - 10, "LEAD HIGH", 13, 700, LEVEL, "end", "mono", 0.1))
    b.append(candle(880, 70, *lead, Y))
    b.append(candle(1040, 70, *fol, Y))
    b.append(t(880, Y(96) + 34, "LEAD", 14, 700, DIM, "middle", "mono", 0.14))
    b.append(t(1040, Y(120) + 34, "FOLLOWER", 14, 700, DIM, "middle", "mono", 0.14))
    check(1, "cover: follower close 138 > lead high 130", fol[3] > lead[1])
    # title text
    b.append(t(0, 120, "MODULE", 15, 700, TREND, "start", "mono", 0.3))
    b.append(t(0, 205, "The Life of", 76, 900, INK, "start", "head"))
    b.append(t(0, 290, "a Candle", 76, 900, INK, "start", "head"))
    b.append(t(0, 375, "&amp; The Two States", 76, 900, LEVEL, "start", "head"))
    b.append(t(0, 440, "Learn to READ price: what state is it in?", 24, 400, DIM))
    b.append(chip(0, 500, "4HR CHART = THE MAIN DRIVER · each candle = 4 hours", TREND, 14, anchor="start"))
    b.append(chip(0, 544, "1HR CHART = THE INTRADAY CHART · inside the day", TREND, 14, anchor="start"))
    return svg(W, H, "".join(b))


# ---- 2. trendline vs level -------------------------------------------------
def s2():
    W, H = 1200, 440
    b = [frame(0, 0, 585, 440, "CHART A"), frame(615, 0, 585, 440, "CHART B")]
    # A: uptrend, trendline across the lows: line(i) = 100 + 5i, touches at i=0,3,6
    Y = P(94, 150, 60, 380)
    cs = [(104, 110, 100, 108), (108, 115, 106, 107), (111.5, 117, 111, 115), (115, 121, 115, 117),
          (121.5, 126, 121, 124), (126.5, 131, 126, 128), (130.5, 134, 130, 133), (137.5, 141, 137, 139)]
    xs = [70 + i * 58 for i in range(8)]
    for i, (o, h, l, c) in enumerate(cs):
        line_at = 100 + 5 * i
        check(2, f"trendline: candle {i} low {l} >= line {line_at}", l >= line_at - 1e-9)
    tl = lambda i: 100 + 5 * i
    b.append(ln(xs[0] - 30, Y(tl(-30 / 58)), xs[7] + 40, Y(tl(7 + 40 / 58)), TREND, 3))
    for i, cdl in enumerate(cs):
        b.append(candle(xs[i], 26, *cdl, Y))
    for i in (0, 3, 6):
        b.append(circ(xs[i], Y(tl(i)), 6, "none", TREND, 2))
    b.append(t(300, 330, "TRENDLINE", 22, 800, TREND, "middle", "head",
               extra=f'transform="rotate(-17 300 330)"'))
    b.append(t(292, 412, "Slanted. Shows DIRECTION:", 19, 700, INK, "middle"))
    b.append(t(292, 434, "which way price is leaning.", 17, 400, DIM, "middle"))
    # B: sideways, flat level at 110 where price makes decisions
    Y2 = P(100, 130, 70, 360)
    cs2 = [(120, 124, 117, 118), (118, 119, 110, 112), (112, 121, 110, 120), (120, 126, 118, 124),
           (124, 125, 114, 115), (115, 117, 110, 111), (111, 122, 110, 121), (121, 123, 116, 117)]
    xs2 = [690 + i * 60 for i in range(8)]
    b.append(ln(645, Y2(110), 1170, Y2(110), LEVEL, 3))
    b.append(t(1170, Y2(110) - 12, "LEVEL", 22, 800, LEVEL, "end", "head"))
    for i, cdl in enumerate(cs2):
        b.append(candle(xs2[i], 26, *cdl, Y2))
        check(2, f"level: candle {i} low {cdl[2]} >= 110", cdl[2] >= 110)
        if cdl[2] == 110:
            b.append(circ(xs2[i], Y2(110), 7, "none", LEVEL, 2))
    b.append(t(907, Y2(110) + 34, "decision spots", 14, 700, LEVEL, "middle", "mono", 0.08))
    b.append(t(907, 412, "Flat. Where DECISIONS happen.", 19, 700, INK, "middle"))
    b.append(t(907, 434, "Price stops here and picks a side.", 17, 400, DIM, "middle"))
    return svg(W, H, "".join(b))


# ---- 3 / 4. anatomy --------------------------------------------------------
def anatomy(bull):
    W, H = 1200, 450
    b = [frame(0, 0, 1200, 450)]
    o, h, l, c = (100, 120, 92, 116) if bull else (116, 120, 92, 100)
    Y = P(88, 124, 30, 420)
    X = 560
    b.append(candle(X, 120, o, h, l, c, Y))
    win, lose = ("buyers", "sellers") if bull else ("sellers", "buyers")
    col = BULL if bull else BEAR
    top_b, bot_b = Y(max(o, c)), Y(min(o, c))
    # OPEN / CLOSE on the left
    def left(p, name, colr):
        return (ln(X - 66, Y(p), X - 190, Y(p), colr, 2, "5 4") + t(X - 200, Y(p) + 7, name, 24, 800, colr, "end", "head"))
    b.append(left(o, "OPEN", OPENC))
    b.append(left(c, "CLOSE", INK))
    b.append(t(X - 200, Y(o) + 30 if bull else Y(o) - 30, "bottom of the body" if bull else "top of the body", 15, 400, DIM, "end"))
    b.append(t(X - 200, Y(c) - 30 if bull else Y(c) + 30, "top of the body" if bull else "bottom of the body", 15, 400, DIM, "end"))
    # BODY bracket on the right
    b.append(bracket_v(X + 90, top_b, bot_b, col, -1))
    b.append(t(X + 110, (top_b + bot_b) / 2 - 6, "BODY", 24, 800, col, "start", "head"))
    b.append(t(X + 110, (top_b + bot_b) / 2 + 20, f"open to close = how much the", 16, 400, INK))
    b.append(t(X + 110, (top_b + bot_b) / 2 + 42, f"{win} (the winning side) won by", 16, 400, INK))
    # wicks
    b.append(ln(X + 8, (Y(h) + top_b) / 2, X + 104, Y(h) - 4, DIM, 1.5))
    b.append(t(X + 110, Y(h), "WICK", 20, 800, INK, "start", "head"))
    b.append(t(X + 176, Y(h), f"a push-back by the losing side ({lose})", 16, 400, DIM))
    b.append(ln(X + 8, (Y(l) + bot_b) / 2, X + 104, Y(l) + 4, DIM, 1.5))
    b.append(t(X + 110, Y(l) + 8, "WICK", 20, 800, INK, "start", "head"))
    b.append(t(X + 176, Y(l) + 8, f"a push-back by the losing side ({lose})", 16, 400, DIM))
    # HIGH/LOW ticks
    b.append(t(X - 70, Y(h) + 5, "HIGH", 14, 700, DIM, "end", "mono", 0.12))
    b.append(t(X - 70, Y(l) + 5, "LOW", 14, 700, DIM, "end", "mono", 0.12))
    b.append(chip(40, 46, "BULLISH CANDLE · BUYERS WON" if bull else "BEARISH CANDLE · SELLERS WON", col, 14))
    n = 3 if bull else 4
    check(n, "open at the bottom of the body" if bull else "open at the top of the body", (o < c) if bull else (o > c))
    check(n, "close at the top of the body" if bull else "close at the bottom of the body", (c > o) if bull else (c < o))
    return svg(W, H, "".join(b))


# ---- 5 / 6. order of operations -------------------------------------------
def order(bull):
    W, H = 1200, 450
    b = []
    if bull:
        o, h, l, c = 100, 120, 92, 116
        states = [(100, 100, 100, 100), (100, 100, 92, 92), (100, 100.6, 92, 100.6), (100, 120, 92, 116), (100, 120, 92, 116)]
        names = ["OPENS", "MAKES ITS LOW", "RECLAIMS THE OPEN", "CREATES BODY &amp; TOP WICK", "CLOSES"]
    else:
        o, h, l, c = 100, 108, 80, 84
        states = [(100, 100, 100, 100), (100, 108, 100, 108), (100, 108, 99.4, 99.4), (100, 108, 80, 84), (100, 108, 80, 84)]
        names = ["OPENS", "MAKES ITS HIGH", "RECLAIMS THE OPEN", "CREATES BODY &amp; BOTTOM WICK", "CLOSES"]
    Y = P(76, 124, 70, 380) if not bull else P(86, 126, 70, 380)
    pw = 228
    for i, (so, sh, sl, sc) in enumerate(states):
        x0 = i * (pw + 15)
        b.append(frame(x0, 0, pw, 450))
        b.append(badge(x0 + 28, 30, i + 1, LEVEL))
        b.append(ln(x0 + 14, Y(o), x0 + pw - 14, Y(o), OPENC, 1.5, "6 5"))
        b.append(t(x0 + 16, Y(o) - 8, "OPEN", 11, 700, OPENC, "start", "mono", 0.12))
        cx = x0 + pw / 2
        b.append(candle(cx, 54, so, sh, sl, sc, Y, live=(i < 4)))
        if i < 4:
            b.append(circ(cx + 40, Y(sc), 6, LEVEL))
            b.append(t(cx + 40, Y(sc) - 14, "price now", 12, 700, LEVEL, "start", "mono"))
        else:
            b.append(t(cx + 40, Y(sc) + 5, "CLOSE", 13, 800, INK, "start", "mono", 0.1))
        # step names, wrapped
        words = names[i].split(" ")
        lines, cur = [], ""
        for w_ in words:
            if len(cur + " " + w_) > 16 and cur:
                lines.append(cur); cur = w_
            else:
                cur = (cur + " " + w_).strip()
        lines.append(cur)
        for k, s in enumerate(lines):
            b.append(t(cx, 410 + k * 22 - (len(lines) - 1) * 11, s, 17, 800, INK, "middle", "head"))
        if i == 1:
            b.append(t(cx, 352, ("red" if bull else "green") + " for now:", 13, 700, DIM, "middle"))
            b.append(t(cx, 370, "its life is not finished", 13, 400, DIM, "middle"))
        if i == 2:
            b.append(t(cx, 445, "(takes back the open)", 13, 400, DIM, "middle"))
        b.append(t(x0 + pw - 14, 36, "LIVE" if i < 4 else "FINISHED", 11, 700, (FAINT if i < 4 else BULL if bull else BEAR), "end", "mono", 0.16))
        if i < 4:
            b.append(ln(x0 + pw + 1, 225, x0 + pw + 13, 225, DIM, 2, extra='marker-end="url(#arr)"'))
    # on the finished candle mark which extreme came first
    x4 = 4 * (pw + 15) + pw / 2
    first, second = (l, h) if bull else (h, l)
    b.append(badge(x4 - 50, Y(first), "1", INK, BG, 11))
    b.append(badge(x4 - 50, Y(second), "2", INK, BG, 11))
    b.append(t(x4 - 66, Y(first) + 5, "LOW" if bull else "HIGH", 11, 700, DIM, "end", "mono"))
    b.append(t(x4 - 66, Y(second) + 5, "HIGH" if bull else "LOW", 11, 700, DIM, "end", "mono"))
    # checks: the sequence makes the low before the high (bull) / high before low (bear)
    n = 5 if bull else 6
    lows = [s[2] for s in states]; highs = [s[1] for s in states]
    t_low = next(i for i, v in enumerate(lows) if v == l)
    t_high = next(i for i, v in enumerate(highs) if v == h)
    check(n, ("low reached at step %d, high at step %d: low first" if bull else "high reached at step %d, low at step %d: high first")
          % ((t_low + 1, t_high + 1) if bull else (t_high + 1, t_low + 1)), (t_low < t_high) if bull else (t_high < t_low))
    check(n, "step 3 price is back through the open", (states[2][3] >= o) if bull else (states[2][3] <= o))
    check(n, "final candle is " + ("bullish (close > open)" if bull else "bearish (close < open)"), (c > o) if bull else (c < o))
    check(n, "every step's range stays inside the final candle", all(s[1] <= h and s[2] >= l for s in states))
    return svg(W, H, "".join(b))


# ---- 7. reclaim ------------------------------------------------------------
def s7():
    W, H = 1200, 450
    b = [frame(0, 0, 900, 450, "PRICE INSIDE ONE 4HR CANDLE"), frame(930, 0, 270, 450, "THE 4HR CANDLE IT MAKES")]
    path = [(0, 100), (0.6, 98), (1.1, 99), (1.8, 95.5), (2.4, 96.6), (3.0, 92.4), (3.5, 93.6), (4.0, 90),
            (4.6, 93.2), (5.1, 92.2), (5.8, 96.8), (6.3, 95.9), (6.9, 100.8), (7.3, 99.9), (7.9, 104.5),
            (8.5, 103.2), (9.2, 109), (9.8, 107.6), (10.6, 113.5), (11.2, 112.2), (12, 118), (12.4, 116.5)]
    Y = P(86, 122, 60, 400)
    X = lambda tt: 40 + tt / 12.4 * 820
    # control zones: until the reclaim cross / after
    cross_t = None
    for (t0, p0), (t1, p1) in zip(path, path[1:]):
        if p0 < 100 <= p1 and t0 > 4:
            cross_t = t0 + (100 - p0) / (p1 - p0) * (t1 - t0); break
    b.append(rect(X(0), 50, X(cross_t) - X(0), 360, BEAR, extra='fill-opacity="0.07"'))
    b.append(rect(X(cross_t), 50, X(12.4) - X(cross_t), 360, BULL, extra='fill-opacity="0.07"'))
    b.append(t(X(0) + 14, 384, "SELLERS IN CONTROL", 14, 700, BEAR, "start", "mono", 0.12))
    b.append(t(X(12.4) - 10, 384, "BUYERS IN CONTROL", 14, 700, BULL, "end", "mono", 0.12))
    b.append(ln(X(0), Y(100), X(12.4), Y(100), OPENC, 1.5, "7 5"))
    b.append(t(X(0) + 4, Y(100) - 10, "OPEN", 13, 700, OPENC, "start", "mono", 0.12))
    pts = " ".join(f"{X(a):.1f},{Y(p):.1f}" for a, p in path)
    b.append(f'<polyline points="{pts}" fill="none" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
    # extreme
    b.append(circ(X(4), Y(90), 8, BEAR))
    b.append(badge(X(4), Y(90) + 34, "1", BEAR, BG, 12))
    b.append(t(X(4) + 20, Y(90) + 40, "EXTREME (the low)", 16, 800, INK))
    # reclaim
    b.append(circ(X(cross_t), Y(100), 9, LEVEL))
    b.append(ln(X(cross_t) - 6, Y(100) - 8, X(cross_t) - 40, Y(100) - 60, LEVEL, 1.5))
    b.append(badge(X(cross_t) - 210, Y(100) - 117, "2", LEVEL, BG, 12))
    b.append(t(X(cross_t) - 46, Y(100) - 110, "RECLAIM", 20, 800, LEVEL, "end"))
    b.append(t(X(cross_t) - 46, Y(100) - 86, "takes back the open:", 16, 400, INK, "end"))
    b.append(t(X(cross_t) - 46, Y(100) - 64, "control changes hands", 16, 700, INK, "end"))
    # expansion
    b.append(badge(X(12), Y(118) - 22, "3", BULL, BG, 12))
    b.append(t(X(12) - 20, Y(118) - 16, "EXPANSION", 16, 800, BULL, "end"))
    b.append(t(X(12) - 20, Y(118) + 4, "price runs away from the open", 14, 400, INK, "end"))
    # the resulting candle: same open, low, high, close as the path
    o, h, l, c = path[0][1], max(p for _, p in path), min(p for _, p in path), path[-1][1]
    b.append(candle(1065, 64, o, h, l, c, Y))
    b.append(ln(960, Y(100), 1170, Y(100), OPENC, 1.5, "7 5"))
    b.append(t(1065, 432, "same open, low, high, close", 13, 400, DIM, "middle"))
    check(7, "extreme (90) comes before the reclaim (t=%.2f)" % cross_t, 4.0 < cross_t)
    check(7, "price is below the open from the start until the reclaim", all(p <= 100 for tt, p in path if 0 < tt < cross_t))
    check(7, "after the reclaim price expands to new highs (118 > open)", h == 118 and h > 100)
    check(7, "right-hand candle OHLC equals the path (o100 h118 l90 c116.5), with a top wick", (o, h, l, c) == (100, 118, 90, 116.5) and h > c)
    return svg(W, H, "".join(b))


# ---- lead / follower shared drawing ---------------------------------------
LEAD = (100, 130, 96, 126)


def pair(fol, Y, live, xl=300, xf=520, wd=90, show_low=True, x_end=1180, high_below=False):
    b = []
    b.append(ln(xl - 70, Y(LEAD[1]), x_end, Y(LEAD[1]), LEVEL, 2.5, "9 6"))
    b.append(t(x_end, Y(LEAD[1]) + (22 if high_below else -10), "LEAD HIGH", 14, 800, LEVEL, "end", "mono", 0.1))
    if show_low:
        b.append(ln(xl - 70, Y(LEAD[2]), x_end, Y(LEAD[2]), LEVEL, 2.5, "9 6"))
        b.append(t(x_end, Y(LEAD[2]) + 22, "LEAD LOW", 14, 800, LEVEL, "end", "mono", 0.1))
    b.append(candle(xl, wd, *LEAD, Y))
    b.append(candle(xf, wd, *fol, Y, live=live))
    return "".join(b)


def s8():
    W, H = 1200, 450
    b = [frame(0, 0, 820, 450), frame(850, 0, 350, 450, "KEY LEVELS IN THIS MODULE")]
    Y = P(88, 136, 60, 420)
    fol = (126, 128.5, 114, 118)
    b.append(pair(fol, Y, True, 240, 470, 96, True, 790))
    b.append(ln(240 + 48, Y(126), 470 - 48, Y(126), OPENC, 1.5, "7 5"))
    b.append(ln(470 + 48, Y(126), 790, Y(126), OPENC, 1.5, "7 5"))
    b.append(t(790, Y(126) + 20, "FOLLOWER OPEN = LEAD CLOSE", 13, 700, OPENC, "end", "mono", 0.1))
    b.append(t(240, Y(96) + 52, "LEAD", 24, 900, INK, "middle", "head"))
    b.append(t(240, Y(96) + 74, "the previous 4HR candle", 14, 400, DIM, "middle"))
    b.append(chip(240, 30, "FINISHED", DIM, 13, anchor="middle"))
    b.append(t(470, Y(114) + 52, "FOLLOWER", 24, 900, INK, "middle", "head"))
    b.append(t(470, Y(114) + 74, "the current 4HR candle", 14, 400, DIM, "middle"))
    b.append(chip(470, 30, "ALIVE · LIVING ITS STAGES", TREND, 13, anchor="middle"))
    items = [("LEAD HIGH &amp; LOW", LEVEL, "on the chart"), ("FOLLOWER OPEN", OPENC, "on the chart"),
             ("WEEKLY OPEN / HIGH / LOW", INK, "this week"), ("PDH / PDL", INK, "previous day high / low"),
             ("DAILY OPEN", INK, "the price where today opened")]
    for k, (s, col, sub) in enumerate(items):
        y = 78 + k * 64
        if col == INK:
            b.append(circ(904, y, 5, INK))
        else:
            b.append(ln(878, y, 930, y, col, 2.5, "9 6" if col == LEVEL else "7 5"))
        b.append(t(944, y + 6, s, 16, 700, INK))
        b.append(t(944, y + 28, sub, 13, 400, DIM))
    check(8, "follower is still inside the lead's range (alive, not decided)", fol[1] <= LEAD[1] and fol[2] >= LEAD[2])
    check(8, "follower opens where the lead closed (126)", fol[0] == LEAD[3])
    return svg(W, H, "".join(b))


def readout(x, y, rows, verdict, vcol, w=340):
    """HUD state readout panel"""
    h = 52 + len(rows) * 40 + 64
    b = [frame(x, y, w, h, "STATE READOUT")]
    for k, (ok, s) in enumerate(rows):
        yy = y + 62 + k * 40
        col = FAINT if ok is None else BULL if ok else BEAR
        b.append(circ(x + 30, yy - 5, 11, col))
        b.append(t(x + 30, yy, "•" if ok is None else "✓" if ok else "✗", 14, 800, BG, "middle"))
        b.append(t(x + 52, yy, s, 16, 700, INK))
    b.append(chip(x + w / 2, y + h - 34, verdict, vcol, 18, h=38, fill_op=0.18, anchor="middle", w=w - 40))
    return "".join(b)


def s9():
    W, H = 1200, 450
    b = [frame(0, 0, 820, 450)]
    Y = P(90, 146, 30, 425)
    fol = (126, 142, 120, 138)
    b.append(pair(fol, Y, False, 210, 450, 90, True, 790, high_below=True))
    b.append(t(210, Y(96) + 22, "LEAD", 14, 800, DIM, "middle", "mono", 0.14))
    b.append(t(450, Y(120) + 22, "FOLLOWER", 14, 800, DIM, "middle", "mono", 0.14))
    # follower life markers
    b.append(badge(390, Y(120), "1", INK, BG, 11)); b.append(t(374, Y(120) + 5, "low first", 12, 700, DIM, "end", "mono"))
    b.append(badge(390, Y(142), "2", INK, BG, 11)); b.append(t(374, Y(142) + 5, "then high", 12, 700, DIM, "end", "mono"))
    # the close above the lead high
    b.append(ln(500, Y(138), 560, Y(138), INK, 2))
    b.append(t(570, Y(138) + 6, "CLOSE", 18, 800, INK))
    b.append(t(570, Y(138) + 28, "above the lead high", 15, 400, INK))
    b.append(t(570, Y(138) + 48, "= ACCEPTANCE", 15, 800, BULL, "start", "mono"))
    b.append(t(410, 440, "Down moves are the mirror: a close BELOW the lead low.", 13, 400, DIM, "middle"))
    b.append(readout(850, 40, [(True, "Same life as the lead"), (None, "Traded above the lead high"), (True, "Closed above the lead high")], "CONTINUATION", BULL))
    check(9, "follower close 138 > lead high 130", fol[3] > LEAD[1])
    check(9, "follower lives the lead's life: bullish, opens, makes its low, then its high", fol[3] > fol[0] and fol[2] < fol[0])
    return svg(W, H, "".join(b))


def s10():
    W, H = 1200, 450
    b = [frame(0, 0, 820, 450)]
    Y = P(90, 142, 30, 425)
    fol = (126, 136, 121, 128)
    b.append(pair(fol, Y, False, 210, 450, 90, True, 790))
    b.append(t(210, Y(96) + 22, "LEAD", 14, 800, DIM, "middle", "mono", 0.14))
    b.append(t(450, Y(121) + 22, "FOLLOWER", 14, 800, DIM, "middle", "mono", 0.14))
    b.append(rect(436, Y(136) - 6, 28, Y(130) - Y(136) + 6, "none", LEVEL, 2, 4, 'stroke-dasharray="4 3"'))
    b.append(ln(470, Y(134), 560, Y(139.5), DIM, 1.5))
    b.append(t(570, Y(139.5) - 4, "WICK above the lead high", 18, 800, INK))
    b.append(t(570, Y(139.5) + 18, "= a VISIT, not acceptance", 15, 800, LEVEL, "start", "mono"))
    b.append(ln(500, Y(128), 560, Y(118), INK, 2))
    b.append(t(570, Y(118) + 6, "CLOSE back inside", 18, 800, INK))
    b.append(t(570, Y(118) + 28, "below the lead high", 15, 400, INK))
    b.append(readout(850, 0, [(True, "Same life as the lead"), (None, "Traded above the lead high"), (False, "Closed above the lead high")], "CORRECTIVE", LEVEL))
    # item 7: visit vs acceptance at ANY key level
    b.append(frame(850, 262, 340, 188, "AT ANY KEY LEVEL"))
    Ym = P(92, 116, 300, 420)
    b.append(ln(870, Ym(105), 1170, Ym(105), LEVEL, 2, "7 5"))
    vis = (100, 110, 96, 102); acc = (101, 112, 99, 109)
    b.append(candle(950, 30, *vis, Ym)); b.append(candle(1090, 30, *acc, Ym))
    b.append(t(950, 440, "VISIT", 13, 800, LEVEL, "middle", "mono", 0.08))
    b.append(t(1090, 440, "ACCEPTANCE = the CLOSE", 13, 800, BULL, "middle", "mono"))
    check(10, "mini panel: visit wick through 105 (high 110) and close back inside (102)", vis[1] > 105 and vis[3] < 105)
    check(10, "mini panel: acceptance closes beyond 105 (109)", acc[3] > 105)
    check(10, "follower high 136 > lead high 130 (it visits above)", fol[1] > LEAD[1])
    check(10, "follower close 128 <= lead high 130 (no acceptance)", fol[3] <= LEAD[1])
    return svg(W, H, "".join(b))


def s11():
    W, H = 1200, 450
    b = [frame(0, 0, 560, 450, "4HR CHART"), frame(580, 0, 620, 450, "INSIDE THE FOLLOWER: 1HR CHART")]
    Y = P(90, 136, 50, 400)
    fol = (126, 129, 108, 114)
    b.append(rect(80, Y(LEAD[1]), 470, Y(LEAD[2]) - Y(LEAD[1]), LEVEL, extra='fill-opacity="0.07"'))
    b.append(pair(fol, Y, False, 190, 380, 80, True, 540))
    b.append(t(190, Y(96) + 26, "LEAD", 14, 800, DIM, "middle", "mono", 0.14))
    b.append(t(380, Y(108) + 26, "FOLLOWER", 14, 800, DIM, "middle", "mono", 0.14))
    b.append(t(470, Y(113) + 4, "LEAD'S", 13, 700, LEVEL, "middle", "mono", 0.1))
    b.append(t(470, Y(113) + 22, "RANGE", 13, 700, LEVEL, "middle", "mono", 0.1))
    # 1HR candles that build the follower
    hrs = [(126, 129, 118, 119), (119, 124, 112, 122), (122, 125, 108, 111), (111, 117, 109, 114)]
    Y2 = P(90, 136, 50, 400)
    b.append(rect(600, Y2(LEAD[1]), 580, Y2(LEAD[2]) - Y2(LEAD[1]), LEVEL, extra='fill-opacity="0.07"'))
    b.append(ln(600, Y2(LEAD[1]), 1180, Y2(LEAD[1]), LEVEL, 2.5, "9 6"))
    b.append(ln(600, Y2(LEAD[2]), 1180, Y2(LEAD[2]), LEVEL, 2.5, "9 6"))
    b.append(t(1180, Y2(LEAD[1]) - 10, "LEAD HIGH", 13, 800, LEVEL, "end", "mono", 0.1))
    b.append(t(1180, Y2(LEAD[2]) + 22, "LEAD LOW", 13, 800, LEVEL, "end", "mono", 0.1))
    b.append(badge(700 - 38, Y2(129), "1", INK, BG, 11)); b.append(badge(700 + 2 * 95 - 38, Y2(108), "2", INK, BG, 11))
    for k, cdl in enumerate(hrs):
        b.append(candle(700 + k * 95, 44, *cdl, Y2))
        b.append(t(700 + k * 95, Y2(cdl[2]) + 22, f"1HR #{k + 1}", 12, 700, FAINT, "middle", "mono"))
    b.append(t(1080, Y2(124), "chops up", 15, 700, INK, "middle"))
    b.append(t(1080, Y2(124) + 20, "and down", 15, 700, INK, "middle"))
    b.append(t(1080, Y2(124) + 40, "inside the range", 15, 700, INK, "middle"))
    b.append(badge(330, Y(129), "1", INK, BG, 11)); b.append(badge(330, Y(108), "2", INK, BG, 11))
    b.append(t(280, 422, "The lead lived LOW then HIGH.", 15, 700, INK, "middle"))
    b.append(t(280, 442, "The follower lived HIGH then LOW: out of harmony.", 15, 700, INK, "middle"))
    agg = (hrs[0][0], max(x[1] for x in hrs), min(x[2] for x in hrs), hrs[-1][3])
    check(11, "the four 1HR candles add up to the 4HR follower (o126 h129 l108 c114)", agg == fol)
    check(11, "follower stays inside the lead's range (129 <= 130, 108 >= 96)", fol[1] <= LEAD[1] and fol[2] >= LEAD[2])
    check(11, "follower lives the wrong life: lead bullish, follower bearish", LEAD[3] > LEAD[0] and fol[3] < fol[0])
    check(11, "follower makes its high (1HR #1) before its low (1HR #3)",
          [x[1] for x in hrs].index(fol[1]) < [x[2] for x in hrs].index(fol[2]))
    return svg(W, H, "".join(b))


def s12():
    W, H = 1200, 470
    b = []
    cw, gap = 282, 24
    steps = [("READ THE LEAD", "Bullish or bearish?", "Mark its high and low."),
             ("READ THE FOLLOWER", "Which life is it living?", "The same as the lead?"),
             ("THE CLOSE TEST", "Did it CLOSE beyond", "the lead's high or low?"),
             ("CALL THE STATE", "Continuation", "or corrective?")]
    for i, (name, a, c2) in enumerate(steps):
        x0 = i * (cw + gap)
        b.append(frame(x0, 0, cw, 360))
        b.append(badge(x0 + 30, 32, i + 1, LEVEL))
        b.append(t(x0 + 52, 38, name, 17, 900, INK, "start", "head"))
        Y = P(90, 140, 70, 270)
        cx = x0 + cw / 2
        if i == 0:
            b.append(candle(cx, 50, *LEAD, Y))
            b.append(ln(x0 + 30, Y(130), x0 + cw - 30, Y(130), LEVEL, 2, "8 5"))
            b.append(ln(x0 + 30, Y(96), x0 + cw - 30, Y(96), LEVEL, 2, "8 5"))
            b.append(t(x0 + cw - 30, Y(130) - 8, "HIGH", 11, 700, LEVEL, "end", "mono"))
            b.append(t(x0 + cw - 30, Y(96) + 18, "LOW", 11, 700, LEVEL, "end", "mono"))
        elif i == 1:
            f = (126, 140, 120, 136)
            b.append(candle(cx, 50, *f, Y))
            b.append(ln(x0 + 30, Y(126), x0 + cw - 30, Y(126), OPENC, 1.5, "6 5"))
            b.append(t(x0 + cw - 30, Y(126) + 18, "OPEN", 11, 700, OPENC, "end", "mono"))
            b.append(badge(cx - 50, Y(120), "1", INK, BG, 10)); b.append(badge(cx - 50, Y(140), "2", INK, BG, 10))
        elif i == 2:
            b.append(ln(x0 + 20, Y(130), x0 + cw - 20, Y(130), LEVEL, 2, "8 5"))
            b.append(t(x0 + cw - 20, Y(130) - 8, "LEAD HIGH", 11, 700, LEVEL, "end", "mono"))
            ok = (126, 140, 121, 137); no = (126, 137, 121, 128)
            b.append(candle(cx - 55, 40, *ok, Y)); b.append(candle(cx + 55, 40, *no, Y))
            b.append(t(cx - 55, Y(121) + 26, "CLOSED ABOVE", 11, 800, BULL, "middle", "mono"))
            b.append(t(cx + 55, Y(121) + 26, "ONLY A VISIT", 11, 800, LEVEL, "middle", "mono"))
            check(12, "close test: left close 137 > 130, right close 128 <= 130 with high 137 > 130",
                  ok[3] > 130 and no[3] <= 130 and no[1] > 130)
        else:
            b.append(chip(cx, 120, "CONTINUATION", BULL, 16, h=36, anchor="middle", w=230))
            b.append(t(cx, 160, "same life + close beyond", 13, 400, DIM, "middle"))
            b.append(chip(cx, 215, "CORRECTIVE", LEVEL, 16, h=36, anchor="middle", w=230))
            b.append(t(cx, 255, "anything else: wait at the", 13, 400, DIM, "middle"))
            b.append(t(cx, 273, "key levels for the reclaim", 13, 400, DIM, "middle"))
        b.append(t(cx, 318, a, 16, 700, INK, "middle"))
        b.append(t(cx, 340, c2, 16, 400, DIM, "middle"))
        if i < 3:
            b.append(ln(x0 + cw + 3, 180, x0 + cw + gap - 3, 180, DIM, 2, extra='marker-end="url(#arr)"'))
    # homework band
    b.append(rect(0, 380, 1200, 90, "#131E2E", TREND, 1.2, 6))
    b.append(chip(20, 425, "HOMEWORK", TREND, 15, h=34, fill_op=0.2))
    b.append(t(160, 418, "The State Walk", 22, 900, INK, "start", "head"))
    b.append(t(160, 446, "Label 10 lead/follower pairs on a 4HR chart: continuation or corrective.", 18, 400, INK))
    return svg(W, H, "".join(b))


def s13():
    W, H = 1200, 470
    b = [frame(0, 0, 1200, 404, "QUIZ · 5 QUESTIONS")]
    qs = ["1. A trendline shows ________.", "    A level is where ________ happen.",
          "2. In a bullish candle, which comes first:", "    the LOW or the HIGH?",
          "3. What is a reclaim?", "",
          "4. Pictures A, B and C: which one shows", "    the CONTINUATION state?",
          "5. Which picture shows only a VISIT", "    to the lead high?"]
    y = 62
    for k, q in enumerate(qs):
        if q:
            b.append(t(30, y, q.replace("    ", ""), 19, 700 if not q.startswith("    ") else 700, INK if not q.startswith("    ") else INK, "start", extra=('dx="22"' if q.startswith("    ") else "")))
        y += 27 if k % 2 == 0 else 37
    pics = [((126, 129, 110, 115), "A"), ((126, 140, 123, 135), "B"), ((126, 135, 122, 127), "C")]
    for j, (fol, lab) in enumerate(pics):
        x0 = 640 + j * 182
        b.append(frame(x0, 40, 170, 300))
        Y = P(90, 144, 90, 310)
        b.append(t(x0 + 16, 76, lab, 24, 900, LEVEL, "start", "head"))
        b.append(ln(x0 + 10, Y(130), x0 + 160, Y(130), LEVEL, 2, "7 5"))
        b.append(t(x0 + 10, Y(130) - 8, "LEAD HIGH", 10, 700, LEVEL, "start", "mono"))
        b.append(candle(x0 + 55, 34, *LEAD, Y)); b.append(candle(x0 + 118, 34, *fol, Y))
        b.append(t(x0 + 55, Y(96) + 20, "LEAD", 10, 700, DIM, "middle", "mono", 0.1))
        b.append(t(x0 + 118, Y(fol[2]) + 20, "FOLLOWER", 10, 700, DIM, "middle", "mono", 0.1))
    A, B_, C = pics[0][0], pics[1][0], pics[2][0]
    check(13, "quiz A: wrong life (bearish after a bullish lead) and inside the lead's range", A[3] < A[0] and A[1] <= LEAD[1] and A[2] >= LEAD[2])
    check(13, "quiz B: same life (bullish) and close 135 > lead high 130", B_[3] > B_[0] and B_[3] > LEAD[1])
    check(13, "quiz C: visit (high 135 > 130, close 127 <= 130)", C[1] > LEAD[1] and C[3] <= LEAD[1])
    b.append(t(30, 388, "ANSWERS (cover this line)  1 direction / decisions · 2 the low · 3 a shift of control: after its extreme, price takes back the open · 4 B · 5 C", 12, 400, FAINT, "start", "mono"))
    b.append(t(600, 458, "MATH. PATIENCE. DISCIPLINE.", 44, 900, LEVEL, "middle", "head", 0.06))
    return svg(W, H, "".join(b))


slide(1, None, s1(), None)
slide(2, "Trendline vs Level", s2(), "A trendline shows DIRECTION. A level is where DECISIONS happen. Two different tools.")
slide(3, "Anatomy of a Bullish Candle", anatomy(True), "Bullish: it OPENS at the bottom of the body and CLOSES at the top.")
slide(4, "Anatomy of a Bearish Candle", anatomy(False), "Bearish: it OPENS at the top of the body and CLOSES at the bottom.")
slide(5, "Order of Operations: Bullish", order(True), "The law: bullish candles make their LOW before their HIGH.", kicker="A BULLISH CANDLE'S LIFE: 5 STEPS, ALWAYS IN THIS ORDER")
slide(6, "Order of Operations: Bearish", order(False), "The law: bearish candles make their HIGH before their LOW.", kicker="A BEARISH CANDLE'S LIFE: 5 STEPS, ALWAYS IN THIS ORDER")
slide(7, "Reclaim = A Shift of Control", s7(), "On a high timeframe (the 4HR), a reclaim is price taking back the open after its extreme. Control changes hands.")
slide(8, "Lead Candle &amp; Follower Candle", s8(), "The LEAD's life is finished. The FOLLOWER is alive, living its stages. Read the follower against the lead.")
slide(9, "Continuation State", s9(), "Continuation: the follower lives the lead's life AND closes above the lead high. That close is acceptance.")
slide(10, "Corrective State: The Visit", s10(), "A wick through a level is a visit. Only a CLOSE beyond the level is acceptance.")
slide(11, "Corrective State: Out of Harmony", s11(), "A correction is not a reversal. Your job: wait at the key levels (slide 8) for the reclaim.")
slide(12, "The State Walk", s12(), "Every time: Read the Lead, Read the Follower, do the Close Test, Call the State.", takeaway_label="CHECKLIST")
slide(13, "Check Yourself", s13(), None)

# ---------------------------------------------------------------- verify
check(0, "every candle drawn (%d) has its open and close inside its high-low range; bad: %s" % (ALL_CANDLES[0], BAD_CANDLES), not BAD_CANDLES)
bad = [c for c in CHECKS if not c[2]]
for c in CHECKS:
    print(("PASS " if c[2] else "FAIL ") + f"slide {c[0]:>2}: {c[1]}")
print(f"{len(CHECKS) - len(bad)}/{len(CHECKS)} doctrine checks passed")
if bad:
    sys.exit("doctrine check failed: deck not written")


# ---------------------------------------------------------------- html
def font(name):
    return base64.b64encode(open(os.path.join(HERE, "fonts", name), "rb").read()).decode()


css = f"""
@font-face{{font-family:'Archivo';src:url(data:font/woff2;base64,{font('archivo.woff2')}) format('woff2');font-weight:100 900;font-stretch:62% 125%}}
@font-face{{font-family:'Atkinson Hyperlegible';src:url(data:font/woff2;base64,{font('atk400.woff2')}) format('woff2');font-weight:400}}
@font-face{{font-family:'Atkinson Hyperlegible';src:url(data:font/woff2;base64,{font('atk700.woff2')}) format('woff2');font-weight:700}}
:root{{--head:'Archivo','Inter',sans-serif;--body:'Atkinson Hyperlegible','Inter',sans-serif;--mono:'JetBrains Mono','DejaVu Sans Mono',monospace}}
@page{{size:1280px 720px;margin:0}}
*{{box-sizing:border-box}}
html,body{{margin:0;background:{BG}}}
.slide{{width:1280px;height:720px;position:relative;overflow:hidden;background:{BG};color:{INK};
  background-image:linear-gradient({LINE}55 1px,transparent 1px),linear-gradient(90deg,{LINE}55 1px,transparent 1px);
  background-size:40px 40px;page-break-after:always;break-after:page;font-family:var(--body)}}
.slide::before{{content:'';position:absolute;inset:0;background:radial-gradient(1200px 500px at 70% -10%,#13314A55,transparent 60%);pointer-events:none}}
.hdr{{position:absolute;left:40px;right:40px;top:22px;display:flex;align-items:center;justify-content:space-between;
  font:700 12px/1 var(--mono);letter-spacing:.18em;color:{DIM};text-transform:uppercase}}
.brand{{display:flex;align-items:center;gap:10px;color:{INK}}}
.brand b{{font:900 15px/1 var(--head);letter-spacing:.14em;font-stretch:112%}}
.hdr .mod{{color:{FAINT}}}
.hdr .pg{{color:{TREND}}}
h1{{position:absolute;left:40px;top:52px;margin:0;font:900 44px/1.05 var(--head);font-stretch:112%;letter-spacing:-.01em;color:{INK}}}
.dia{{position:absolute;left:40px;top:122px}}
.take{{position:absolute;left:40px;right:40px;bottom:22px;height:58px;display:flex;align-items:center;gap:18px;
  border:1px solid {LINE};border-left:4px solid {LEVEL};background:#0D1522ee;border-radius:6px;padding:0 20px}}
.take .k{{font:700 12px/1 var(--mono);letter-spacing:.2em;color:{LEVEL};white-space:nowrap}}
.take .v{{font:700 21px/1.2 var(--body);color:{INK}}}
.cover .dia{{top:70px}}
.kick{{position:absolute;right:40px;top:104px;font:700 12px/1 var(--mono);letter-spacing:.16em;color:{TREND}}}
.foot{{position:absolute;left:40px;bottom:24px;font:400 12px/1.4 var(--mono);color:{FAINT};letter-spacing:.06em}}
"""

logo = (f'<svg width="22" height="22" viewBox="0 0 22 22"><line x1="6" y1="2" x2="6" y2="20" stroke="{BULL}" stroke-width="2"/>'
        f'<rect x="3" y="6" width="6" height="10" fill="{BULL}" rx="1"/><line x1="16" y1="2" x2="16" y2="20" stroke="{BEAR}" stroke-width="2"/>'
        f'<rect x="13" y="4" width="6" height="9" fill="{BEAR}" rx="1"/></svg>')

pages = []
for s in SLIDES:
    hdr = (f'<div class="hdr"><div class="brand">{logo}<b>THE GOOD PEOPLE</b></div>'
           f'<div class="mod">The Life of a Candle &amp; The Two States</div><div class="pg">{s["n"]:02d} / {TOTAL:02d}</div></div>')
    h1 = f'<h1>{s["title"]}</h1>' if s["title"] else ""
    tsz = 21 if not s["take"] or len(s["take"]) <= 100 else 18.5
    take = (f'<div class="take"><span class="k">{s["tlabel"]}</span><span class="v" style="font-size:{tsz}px">{s["take"]}</span></div>' if s["take"] else "")
    if s["kicker"]:
        take += f'<div class="kick">{s["kicker"]}</div>'
    foot = ('<div class="foot">Education only: this module teaches you to READ price. It is not trade advice.</div>' if s["n"] == 1 else "")
    cls = "slide cover" if s["n"] == 1 else "slide"
    pages.append(f'<section class="{cls}">{hdr}{h1}{s["dia"]}{take}{foot}</section>')

html = (f'<!doctype html><html><head><meta charset="utf-8"><title>The Life of a Candle</title><style>{css}</style></head>'
        f'<body>{"".join(pages)}</body></html>')
open(OUT, "w").write(html)
print("wrote", OUT)
