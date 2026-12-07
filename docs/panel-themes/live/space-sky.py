#!/usr/bin/env python3
# SPACE (Deep Field) frame and floor generator.  python3 space-sky.py space-art.json
#
# THIS FILE IS THE CANON OF THE DRAWING, the way bush.py is for the forest
# (docs/panel-themes/two-themes.md, 5-11).  Every <circle> and every <path> in the theme's CSS
# comes out of here; nothing in the stylesheet is hand-placed except the soft light, which is
# CSS gradients because SVG here carries no filter.
#
# WHAT IS DRAWN, AND THE RULES IT KEEPS
#   the sky      three edges x three depths = nine tiles.  A depth is a SPEED, which is the only
#                way depth reads on a still field; the three share one direction (the sky wheels)
#   the corners  a crescent moon (top left) and the ringed planet (top right), 72x40 each
#   the ground   one 160x34 regolith tile, one 224x26 far ridge, a dome, a dish mount, a dish
#
#   SEAMS. Every tile is periodic along the axis it repeats on: a mark whose disc crosses the
#   boundary is drawn again at the other end, and the density function is itself periodic over the
#   tile period.  So 1.7 repeats and 3.3 repeats look the same.
#   DENSITY ACROSS THE BAND. The field thins toward the card (1.0 at the outer edge, 0.42 at the
#   inner one).  A real sky does not thin, but a frame has to read as a frame: uniform density to
#   x23 put as many marks against the text edge as against the outside, and the band stopped
#   reading as an edge at all.
#   NOT ONE BRACE AND NOT ONE DOUBLE QUOTE.  themes/registry.js blanks the strings in a
#   declaration block and then counts braces, and either character costs the whole sheet its
#   place.  So # is written %23, attributes are single-quoted, there is no <style> and no filter,
#   and every value is a presentation attribute.
#   MARKS ARE GROUPED BY FILL AND OPACITY.  A <g> carrying fill and fill-opacity lets a star cost
#   28 bytes instead of 62, which is the difference between a 30KB theme and a 70KB one.
import json
import math
import random
import sys


def fmt(v):
    # 0.5 -> .5, 112.0 -> 112.  Two decimals is 1/4 of a device pixel at dpr 2
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    if s.startswith('0.'):
        s = s[1:]
    elif s.startswith('-0.'):
        s = '-' + s[2:]
    return s or '0'


def svg(w, h, body):
    return ("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='%d' height='%d' "
            "viewBox='0 0 %d %d'>%s</svg>" % (w, h, w, h, body))


def group(fill, opacity, marks):
    if not marks:
        return ''
    return "<g fill='%s' fill-opacity='%s'>%s</g>" % (fill.replace('#', '%23'), fmt(opacity),
                                                      ''.join(marks))


def circle(x, y, r):
    return "<circle cx='%s' cy='%s' r='%s'/>" % (fmt(x), fmt(y), fmt(r))


# --- the sky ------------------------------------------------------------------------------------
#
# A DEPTH IS A COLOUR, A SIZE AND A COUNT, and the three depths are one sky.  far is the deep
# field (many, tiny, dim), mid is the stars you would name, near is local dust and the three or
# four brightest points.  Every colour is the theme's own: --sp-far, --sp-mid, --sp-lit.
DEPTHS = {
    'far': dict(fill='#6a73a8', alphas=(.34, .46, .58), rr=(.32, .62)),
    'mid': dict(fill='#aab3e2', alphas=(.55, .70, .86), rr=(.55, .95)),
    'near': dict(fill='#eef0ff', alphas=(.78, .92, 1.0), rr=(.85, 1.5)),
}


def density(t, period, seed):
    # Periodic over the tile, and it is the thing that makes a field read as a field: two sines of
    # different wavelength multiplied, raised to a power, so there are clusters, thin places and
    # near-empty ones rather than an even sprinkle.
    rnd = random.Random(seed)
    p1 = rnd.uniform(0, math.tau)
    p2 = rnd.uniform(0, math.tau)
    a = .5 + .5 * math.sin(math.tau * t / period + p1)
    b = .5 + .5 * math.sin(2 * math.tau * t / period + p2)
    return .18 + .82 * (a ** 1.7) * (.55 + .45 * b)


def star_tile(w, h, axis, depth, count, seed, glints=0):
    """axis 'y': repeats vertically, density runs down the band, x is across it. 'x' is the mirror."""
    rnd = random.Random(seed)
    d = DEPTHS[depth]
    period = h if axis == 'y' else w
    across = w if axis == 'y' else h
    buckets = [[] for _ in d['alphas']]
    pts = []
    guard = 0
    while len(pts) < count and guard < count * 400:
        guard += 1
        t = rnd.uniform(0, period)
        if rnd.random() > density(t, period, seed):
            continue
        u = rnd.uniform(0, across)
        # the field thins toward the card: the inner edge of a side band is x=across
        if rnd.random() > (1.0 - .58 * (u / across)):
            continue
        pts.append((t, u, rnd.uniform(*d['rr']), rnd.randrange(len(buckets))))
    for t, u, r, b in pts:
        copies = [t]
        if t - r < 0:
            copies.append(t + period)
        if t + r > period:
            copies.append(t - period)
        for tc in copies:
            x, y = (u, tc) if axis == 'y' else (tc, u)
            buckets[b].append(circle(x, y, r))
    body = ''.join(group(d['fill'], a, buckets[i]) for i, a in enumerate(d['alphas']))
    # THE GLINTS, and only the near depth gets them. Four spikes on a handful of points is what
    # says "this one is bright" without making the disc bigger, and a bigger disc is the one thing
    # a 23px band has no room for.
    if glints:
        spikes = []
        chosen = [p for p in pts if p[2] > sum(d['rr']) / 2][:glints]
        for t, u, r, _b in chosen:
            x, y = (u, t) if axis == 'y' else (t, u)
            L = 2.6 + r
            spikes.append("<path d='M%s,%s L%s,%s L%s,%s L%s,%s Z M%s,%s L%s,%s L%s,%s L%s,%s Z'/>"
                          % (fmt(x), fmt(y - L), fmt(x + .3), fmt(y), fmt(x), fmt(y + L), fmt(x - .3), fmt(y),
                             fmt(x - L), fmt(y), fmt(x), fmt(y - .3), fmt(x + L), fmt(y), fmt(x), fmt(y + .3)))
        body += group('#eef0ff', .5, spikes)
    return svg(w, h, body)


# --- the sky BEHIND the card (the scene) --------------------------------------------------------
#
# THE SAME IDIOM AND THE SAME DEPTHS as the side bands above, with exactly two differences, and
# both of them are because this field is a SKY rather than an EDGE:
#
#   1. THE DENSITY CLUSTERS ON BOTH AXES, with the horizontal period fixed at 110 rather than at
#      the tile width.  A side band is 23px across and has no room for a cluster to run sideways,
#      so `density` above is periodic down the band only.  Here the tile is 330 wide and a 170px
#      sidebar sees about the middle 148px of it, so a field clustered down one axis alone gives
#      every narrow window the SAME horizontal distribution.  110 divides 330 three times, so the
#      horizontal wave is periodic over the tile and the seam stays invisible.
#   2. NO INWARD THINNING.  `density` above multiplies by (1 - .58 * u/across) so a band fades
#      toward the card and goes on reading as an edge.  A sky does not thin: the same factor here
#      would put a bright left half and an empty right half behind every card.
#
# WHY TWO TILES AND NOT ONE.  Both are 330 wide and they differ in height, so the repeat a reader
# can SEE is the bright one's: 330x480 alone was rendered at 2000px tall and the left-hand cluster
# came back at y~530, 1010 and 1490, which was legible as a repeat.  It is the bright stars that
# give it away, so `near` moved to a tile of its own at 1120px -- longer than almost any sidebar --
# and the two dim depths kept the short tile nobody can trace.  The composite period is
# lcm(480, 1120) = 3360px.
SCENE_W = 330
SCENE_XPERIOD = 110


def scene_wave(t, period, p1, p2):
    # density above, with the phases handed in rather than drawn from a Random of its own: one
    # field needs four of them (two per axis) and they have to come off the same stream
    a = .5 + .5 * math.sin(math.tau * t / period + p1)
    b = .5 + .5 * math.sin(2 * math.tau * t / period + p2)
    return .18 + .82 * (a ** 1.7) * (.55 + .45 * b)


def scene_field(w, h, depth, count, seed, glints=0, xperiod=None):
    """One depth of the scene's sky.  Returns (svg body, star count)."""
    rnd = random.Random(seed)
    d = DEPTHS[depth]
    xp = xperiod or w
    ph = [rnd.uniform(0, math.tau) for _ in range(4)]
    buckets = [[] for _ in d['alphas']]
    pts = []
    guard = 0
    while len(pts) < count and guard < count * 400:
        guard += 1
        x = rnd.uniform(0, w)
        y = rnd.uniform(0, h)
        # the two axes multiply, and the horizontal one keeps a floor of .45: at .0 a vertical thin
        # place and a horizontal one would cross and leave a hole the size of a quarter of the tile
        if rnd.random() > scene_wave(y, h, ph[0], ph[1]) * (.45 + .55 * scene_wave(x, xp, ph[2], ph[3])):
            continue
        pts.append((x, y, rnd.uniform(*d['rr']), rnd.randrange(len(buckets))))
    # A MARK WHOSE DISC CROSSES AN EDGE IS DRAWN AGAIN AT THE OTHER ONE, on both axes now, so the
    # corners need the cross product rather than two lists
    for x, y, r, b in pts:
        xs = [x] + ([x + w] if x - r < 0 else []) + ([x - w] if x + r > w else [])
        ys = [y] + ([y + h] if y - r < 0 else []) + ([y - h] if y + r > h else [])
        for xc in xs:
            for yc in ys:
                buckets[b].append(circle(xc, yc, r))
    body = ''.join(group(d['fill'], a, buckets[i]) for i, a in enumerate(d['alphas']))
    if glints:
        spikes = []
        for x, y, r, _b in [p for p in pts if p[2] > sum(d['rr']) / 2][:glints]:
            L = 2.6 + r
            spikes.append("<path d='M%s,%s L%s,%s L%s,%s L%s,%s Z M%s,%s L%s,%s L%s,%s L%s,%s Z'/>"
                          % (fmt(x), fmt(y - L), fmt(x + .3), fmt(y), fmt(x), fmt(y + L), fmt(x - .3), fmt(y),
                             fmt(x - L), fmt(y), fmt(x), fmt(y - .3), fmt(x + L), fmt(y), fmt(x), fmt(y + .3)))
        body += group('#eef0ff', .5, spikes)
    return body, len(pts)


def scene_dim(h=480):
    """The two quiet depths, on the short tile.  Nobody can trace a repeat of these."""
    bodies, n = [], 0
    for depth, count, seed in (('far', 150, 5101), ('mid', 60, 5102)):
        b, c = scene_field(SCENE_W, h, depth, count, seed, xperiod=SCENE_XPERIOD)
        bodies.append(b)
        n += c
    return svg(SCENE_W, h, ''.join(bodies)), n


def scene_lit(h=1120):
    """The bright depth, on the long tile, because this is the one a repeat is read off."""
    body, n = scene_field(SCENE_W, h, 'near', 52, 5203, glints=5, xperiod=SCENE_XPERIOD)
    return svg(SCENE_W, h, body), n


# --- the two corners ----------------------------------------------------------------------------
#
# HAND-PLACED AND NOT GENERATED, because two pieces are a composition rather than a field: the
# planet is the one thing on this panel a reader looks AT, and where its ring crosses its disc is
# the whole of whether it reads as a planet or as a sticker.
def moon_tl():
    # A CRESCENT IS CARVED AND NOT DRAWN. The lit disc first, then an offset disc in the card's own
    # colour over it: that second disc is why this piece may paint opaquely at all, and it may
    # because the shell's top band (y0..40) holds no glyph at any sidebar width.
    b = []
    b.append("<circle cx='21' cy='19' r='13.4' fill='%231b2045' fill-opacity='.9'/>")     # earthshine
    b.append("<circle cx='21' cy='19' r='13' fill='%238f97c4'/>")                          # the lit face
    b.append("<g fill='%237a82ad' fill-opacity='.55'>"                                     # maria
             "<ellipse cx='17.5' cy='14' rx='4.2' ry='3'/>"
             "<ellipse cx='14.4' cy='22.6' rx='3.1' ry='2.2'/>"
             "<ellipse cx='20.6' cy='25.4' rx='2.3' ry='1.5'/></g>")
    b.append("<g fill='%23b6bde0' fill-opacity='.5'>"                                      # crater rims
             "<circle cx='12.6' cy='17.4' r='1.5'/><circle cx='16.2' cy='27' r='1.1'/>"
             "<circle cx='11.1' cy='12.1' r='.9'/></g>")
    b.append("<circle cx='26.6' cy='14.6' r='12.2' fill='%2310132c'/>")                    # the terminator
    # the satellite, and it is the smallest thing in the frame on purpose: it gives the moon a scale
    b.append("<circle cx='52' cy='30.5' r='1.5' fill='%23cbd0f2' fill-opacity='.9'/>")
    b.append("<circle cx='52' cy='30.5' r='3.4' fill='%23aab3e2' fill-opacity='.14'/>")
    return svg(72, 40, ''.join(b))


def planet_tr():
    # THE RING IS THREE PIECES AND THAT IS THE WHOLE UPGRADE. A ring drawn as one ellipse over the
    # disc is a hoop lying on a ball; split into the arc BEHIND the disc, the disc, and the arc in
    # FRONT of it, with the planet's shadow falling across the front arc, it is a planet.
    cx, cy = 44.0, 21.0
    rx, ry, rot = 23.0, 7.0, -16.0

    def on_ring(deg, k=1.0):
        a = math.radians(deg)
        x, y = rx * k * math.cos(a), ry * k * math.sin(a)
        r = math.radians(rot)
        return (cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r))

    def arc(d0, d1, k, w, col, op):
        x0, y0 = on_ring(d0, k)
        x1, y1 = on_ring(d1, k)
        large = 1 if abs(d1 - d0) > 180 else 0
        sweep = 1 if d1 > d0 else 0
        return ("<path d='M%s,%s A%s,%s %s %d %d %s,%s' fill='none' stroke='%s' stroke-opacity='%s'"
                " stroke-width='%s' stroke-linecap='round'/>"
                % (fmt(x0), fmt(y0), fmt(rx * k), fmt(ry * k), fmt(rot), large, sweep,
                   fmt(x1), fmt(y1), col.replace('#', '%23'), fmt(op), fmt(w)))
    b = []
    b.append(arc(180, 360, 1.0, 2.2, '#9d8ed6', .5))       # the far side of the ring, behind the ball
    b.append(arc(180, 360, 1.12, 1.2, '#8678c2', .34))     # 1.12 and not 1.3: at 1.3 the outer ring
    #                                                        reached x75 and was cut by the 72px box
    b.append("<circle cx='44' cy='21' r='13' fill='%234d3f8f'/>")
    b.append("<circle cx='40.4' cy='17.6' r='10.4' fill='%237264bd' fill-opacity='.85'/>")   # the lit cap
    b.append("<circle cx='38.2' cy='15.4' r='6.2' fill='%238f80d6' fill-opacity='.7'/>")
    b.append("<g fill='%233b2f75' fill-opacity='.55'>"                                        # the bands
             "<ellipse cx='44' cy='25.6' rx='12.2' ry='2.1'/>"
             "<ellipse cx='44' cy='18.2' rx='12.6' ry='1.3'/></g>")
    b.append("<circle cx='49.6' cy='26.4' r='11.4' fill='%23241c52' fill-opacity='.62'/>")    # the limb
    b.append(arc(0, 180, 1.0, 2.4, '#c6b7ff', .82))        # the near side, over the ball
    b.append(arc(0, 180, 1.12, 1.3, '#a695e8', .5))
    # THE PLANET'S SHADOW FALLS AWAY FROM THE LIGHT, which here comes from the upper left (the lit
    # cap above), so it lands on the ring's lower RIGHT. 0deg is +x and 90deg is down the screen
    b.append(arc(12, 52, 1.0, 2.6, '#1a1540', .72))
    b.append(arc(16, 48, 1.12, 1.5, '#1a1540', .55))
    return svg(72, 40, ''.join(b))


# --- the ground ---------------------------------------------------------------------------------
#
# IT LIVES IN THE BOTTOM 34px and the top five of those are deliberately the darkest thing in the
# tile: that band is where the stat row's last line sits (themes/README.md, section 3), and on an
# airless world the horizon is a hard dark line rather than a glow, so the drawing wants there what
# the measurement wants there.
def regolith(w=160, h=34, seed=4411):
    # A FLAT FILL READS AS A SLAB AND NOT AS GROUND, which is what the first render of this tile
    # was: one value, one straight top edge, craters stamped into it. Three things fix it and all
    # three are in here -- a vertical ramp (dark at the viewer's feet, where no light reaches
    # across a plain), broad tonal patches an order of magnitude bigger than the craters, and
    # BOULDERS STANDING ABOVE THE HORIZON, which is the only thing that breaks a straight line
    # into a surface. The ramp is an SVG gradient and not a CSS layer under the tile, because the
    # tile's own body is opaque and would cover one.
    rnd = random.Random(seed)
    steps = 40
    def ground_y(x):
        return 5.0 + 3.0 * math.sin(math.tau * x / w) + 1.7 * math.sin(2 * math.tau * x / w + 1.1)
    top = [(w * i / steps, ground_y(w * i / steps)) for i in range(steps + 1)]
    path = 'M0,%s ' % fmt(top[0][1]) + ' '.join('L%s,%s' % (fmt(x), fmt(y)) for x, y in top[1:])
    body = ["<defs><linearGradient id='sg' x1='0' y1='0' x2='0' y2='1'>"
            "<stop offset='0' stop-color='%23272c52'/><stop offset='.55' stop-color='%231e2242'/>"
            "<stop offset='1' stop-color='%23141631'/></linearGradient></defs>"]
    # the boulders go UNDER the body where they stand on the plain, and over it where they break
    # the horizon: drawn first, the body's own edge then cuts them off at the ground line
    rocks = []
    for _ in range(9):
        cx = rnd.uniform(0, w)
        rw = rnd.uniform(2.8, 7.0)
        rh = rnd.uniform(2.4, 5.2)
        gy = ground_y(cx)
        for x in (cx, cx + w, cx - w):
            if -rw <= x <= w + rw:
                rocks.append("<path d='M%s,%s Q%s,%s %s,%s Q%s,%s %s,%s Z'/>"
                             % (fmt(x - rw), fmt(gy + 1), fmt(x - rw * .5), fmt(gy - rh),
                                fmt(x + rw * .3), fmt(gy - rh * .72), fmt(x + rw), fmt(gy - rh * .2),
                                fmt(x + rw), fmt(gy + 1)))
    body.append(group('#343a66', .95, rocks))
    body.append("<path d='%s L%d,%d L0,%d Z' fill='url(%%23sg)'/>" % (path, w, h, h))
    body.append("<path d='%s' fill='none' stroke='%%234a4f7e' stroke-opacity='.45' stroke-width='1.1'/>"
                % path)
    # broad tonal patches: 1/5 of the tile wide, a level and a half of difference, so the plain is
    # not one value anywhere you look
    patches = []
    for _ in range(9):
        cx = rnd.uniform(0, w)
        rx = rnd.uniform(14, 34)
        cy = rnd.uniform(ground_y(cx) + 4, h + 6)
        for x in (cx, cx + w, cx - w):
            if -rx <= x <= w + rx:
                patches.append("<ellipse cx='%s' cy='%s' rx='%s' ry='%s'/>"
                               % (fmt(x), fmt(cy), fmt(rx), fmt(rx * .22)))
    body.append(group('#394069', .22, patches))
    craters, rims = [], []
    for _ in range(7):
        cx = rnd.uniform(0, w)
        rx = rnd.uniform(5.5, 11)
        ry = rx * rnd.uniform(.26, .34)
        cy = rnd.uniform(ground_y(cx) + ry + 3.5, h - ry - 1.5)
        for x in (cx, cx + w, cx - w):
            if -rx * 1.4 <= x <= w + rx * 1.4:
                craters.append("<ellipse cx='%s' cy='%s' rx='%s' ry='%s'/>" % (fmt(x), fmt(cy), fmt(rx), fmt(ry)))
                rims.append("<path d='M%s,%s A%s,%s 0 0 1 %s,%s' fill='none' stroke='%%234f548a'"
                            " stroke-opacity='.4' stroke-width='.9'/>"
                            % (fmt(x - rx), fmt(cy), fmt(rx), fmt(ry), fmt(x + rx), fmt(cy)))
    body.append("<g fill='%2317193a' fill-opacity='.72'>" + ''.join(craters) + '</g>')
    body += rims
    lit, shade, dust = [], [], []
    for _ in range(26):
        cx = rnd.uniform(0, w)
        cy = rnd.uniform(ground_y(cx) + 1.2, h - 1)
        r = rnd.uniform(.5, 1.5)
        tgt = lit if rnd.random() < .45 else shade
        for x in (cx, cx + w, cx - w):
            if -2 <= x <= w + 2:
                tgt.append("<ellipse cx='%s' cy='%s' rx='%s' ry='%s'/>" % (fmt(x), fmt(cy), fmt(r), fmt(r * .72)))
    for _ in range(26):
        cx = rnd.uniform(0, w)
        cy = rnd.uniform(ground_y(cx) + 2, h)
        rx = rnd.uniform(3, 9)
        for x in (cx, cx + w, cx - w):
            if -rx <= x <= w + rx:
                dust.append("<ellipse cx='%s' cy='%s' rx='%s' ry='%s'/>" % (fmt(x), fmt(cy), fmt(rx), fmt(rx * .3)))
    body.append(group('#1d1f3e', .34, dust))
    body.append(group('#434878', .46, lit))
    body.append(group('#141730', .55, shade))
    return svg(w, h, ''.join(body))


def ridge(w=224, h=26, seed=97):
    # TWO RIDGES, AND THEY ARE LIGHTER THAN THE SKY RATHER THAN DARKER. Drawn near-black first,
    # at #191c38, they were invisible: the sky this low in the card is already darkened to about
    # that value by the scene's bottom ramp, so a black ridge on a black sky is nothing at all.
    # A distant slope on an airless body is lit exactly as the near ground is; what separates the
    # two here is that the ridge is a notch darker than the regolith in front of it.
    rnd = random.Random(seed)

    def line(amp, base, colour, op, k):
        pts = []
        for i in range(29):
            x = w * i / 28
            y = base + amp * math.sin(math.tau * k * x / w + 0.4) + amp * .45 * math.sin(
                math.tau * 3 * k * x / w + 1.9) + rnd.uniform(-.6, .6)
            pts.append((x, y))
        d = 'M0,%d ' % h + 'L%s,%s ' % (fmt(0), fmt(pts[0][1])) + ' '.join(
            'L%s,%s' % (fmt(x), fmt(y)) for x, y in pts[1:]) + ' L%d,%d Z' % (w, h)
        return "<path d='%s' fill='%s' fill-opacity='%s'/>" % (d, colour.replace('#', '%23'), fmt(op))
    return svg(w, h, line(4.2, 9, '#23274b', 1, 1.0) + line(3.0, 15, '#1b1f3e', 1, 1.7))


def dome(w=72, h=26):
    # A BASE, AND THE TWO BRIGHTEST MARKS ON THE WHOLE FLOOR ARE ITS TWO WINDOWS, 2px each.
    # Point marks are allowed to be bright (docs/panel-themes/spec.md, 6-3): 8px2 of ink cannot
    # cover the 1.5px stroke of an 11px glyph, and they are under the stat row's band anyway.
    b = []
    # THE CONTACT SHADOW GOES FIRST AND IT IS WHAT PUTS THE DOME ON THE GROUND rather than on
    # top of the picture. Long and to the right, because the light is from the upper left
    b.append("<ellipse cx='36' cy='25' rx='34' ry='3.4' fill='%230d0f22' fill-opacity='.55'/>")
    b.append("<path d='M6,26 L6,17 A17,15 0 0 1 40,17 L40,26 Z' fill='%232b2f58'/>")
    b.append("<path d='M6,17 A17,15 0 0 1 23,2 L23,26 L6,26 Z' fill='%233b4170' fill-opacity='.9'/>")
    b.append("<path d='M7.4,18.5 A16,14 0 0 1 20,3.2' fill='none' stroke='%236b71a4'"
             " stroke-opacity='.5' stroke-width='1'/>")
    b.append("<rect x='40' y='14' width='13' height='12' fill='%23232750'/>")
    b.append("<rect x='40' y='14' width='5' height='12' fill='%23343a66' fill-opacity='.85'/>")
    b.append("<path d='M53,26 L53,19 L61,16 L61,26 Z' fill='%231d2044'/>")
    b.append("<g fill='%23ffd48a' fill-opacity='.72'><rect x='44.4' y='17.6' width='2' height='2'/>"
             "<rect x='48.2' y='17.6' width='1.8' height='2'/></g>")
    b.append("<rect x='0' y='24' width='72' height='2' fill='%2317193a' fill-opacity='.6'/>")
    return svg(w, h, ''.join(b))


def dish_mount(w=76, h=24):
    b = []
    b.append("<ellipse cx='36' cy='23' rx='33' ry='3' fill='%230d0f22' fill-opacity='.5'/>")
    b.append("<path d='M30,24 L34,8 L37,8 L35,24 Z' fill='%232f3460'/>")        # the mast
    b.append("<path d='M46,24 L41,10 L43,10 L50,24 Z' fill='%23272b52'/>")      # a leg
    b.append("<path d='M20,24 L28,12 L30,13 L24,24 Z' fill='%23272b52'/>")
    b.append("<ellipse cx='34' cy='23.4' rx='13' ry='2.4' fill='%231a1d3c'/>")  # the pad
    b.append("<rect x='56' y='15' width='14' height='9' fill='%23232750'/>")    # a crate in shadow
    b.append("<rect x='56' y='15' width='14' height='1.4' fill='%234a4f7e' fill-opacity='.45'/>")
    return svg(w, h, ''.join(b))


def dish_bowl(w=26, h=15):
    # THE ONE THING THAT MOVES DOWN HERE, and it turns rather than blinks. A light that blinks on a
    # panel full of readings is a light that gets read as a reading; a dish that comes round is
    # 0.23px/s of shape and says the same thing.
    b = []
    b.append("<path d='M1.6,9.4 A12.6,8.6 0 0 1 24.4,9.4 Z' fill='%236d73a4'/>")
    b.append("<path d='M3.4,9.1 A10.8,7.2 0 0 1 22.6,9.1 Z' fill='%237e84b4' fill-opacity='.9'/>")
    b.append("<path d='M1.6,9.4 A12.6,8.6 0 0 1 13,1.1 L13,9.4 Z' fill='%238f95c4' fill-opacity='.55'/>")
    b.append("<path d='M13,9.4 L13,14.4' stroke='%232f3460' stroke-width='1.6'/>")
    b.append("<circle cx='13' cy='7.4' r='1.2' fill='%232b2f58'/>")
    b.append("<path d='M13,7.4 L13,2.2' stroke='%235a6094' stroke-opacity='.7' stroke-width='.8'/>")
    return svg(w, h, ''.join(b))


def chip_stars(seed=7788):
    """THE SHELF CELL IS 48x34 AND THE SCENE IS DRAWN IN IT AT THE PANEL'S OWN SCALE
    (styles.js, .th-chip::before: background-size is forced to 250x598). So a cell shows the
    scene's TOP LEFT CORNER at 1:1, which is why the panel's own star tiles cannot be used --
    their per-layer background-size is overwritten and one dot fills the cell. This SVG is
    250x598 with its stars drawn only in the 48x34 the cell can see: 1.1KB, and the cell reads as
    sky rather than as a navy rectangle."""
    rnd = random.Random(seed)
    buckets = {'#cfd5ff': [], '#9aa2d8': [], '#eef0ff': []}
    for _ in range(52):
        x, y = rnd.uniform(0, 48), rnd.uniform(0, 34)
        r = rnd.uniform(.35, .75)
        k = '#eef0ff' if r > .66 else ('#cfd5ff' if r > .5 else '#9aa2d8')
        buckets[k].append(circle(x, y, r))
    body = ''.join(group(k, .72 if k != '#9aa2d8' else .5, v) for k, v in buckets.items())
    return svg(250, 598, body)


def main():
    out = {}
    # the sky. Side tiles 23x240, top tile 160x40. The counts are per tile and the seeds differ on
    # every one of the nine, so no two edges carry the same field
    plan = [
        ('l_far', 23, 240, 'y', 'far', 190, 101, 0),
        ('l_mid', 23, 240, 'y', 'mid', 70, 202, 0),
        ('l_near', 23, 240, 'y', 'near', 24, 303, 3),
        ('r_far', 23, 240, 'y', 'far', 190, 404, 0),
        ('r_mid', 23, 240, 'y', 'mid', 70, 505, 0),
        ('r_near', 23, 240, 'y', 'near', 24, 606, 3),
        ('t_far', 160, 40, 'x', 'far', 160, 707, 0),
        ('t_mid', 160, 40, 'x', 'mid', 55, 808, 0),
        ('t_near', 160, 40, 'x', 'near', 18, 909, 2),
    ]
    counts = {}
    for key, w, h, axis, depth, n, seed, g in plan:
        uri = star_tile(w, h, axis, depth, n, seed, g)
        out[key] = uri
        counts[key] = uri.count('<circle')
    # the sky behind the card. Two tiles, and the height is the whole reason there are two
    for key, made in (('scene_dim', scene_dim()), ('scene_lit', scene_lit())):
        out[key] = made[0]
        counts[key] = made[0].count('<circle')
    out['moon'] = moon_tl()
    out['planet'] = planet_tr()
    out['ground'] = regolith()
    out['ridge'] = ridge()
    out['dome'] = dome()
    out['mount'] = dish_mount()
    out['bowl'] = dish_bowl()
    out['chip'] = chip_stars()
    dest = sys.argv[1] if len(sys.argv) > 1 else 'space-art.json'
    with open(dest, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=0)
    tot = 0
    for k in sorted(out):
        print('%-8s %6d bytes  %s' % (k, len(out[k]), ('%d marks' % counts[k]) if k in counts else ''))
        tot += len(out[k])
    print('total %d bytes, %d star marks' % (tot, sum(counts.values())))


if __name__ == '__main__':
    main()
