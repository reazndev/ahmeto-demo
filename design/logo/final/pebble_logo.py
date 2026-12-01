"""Pebble logo: a hand-tuned pixel grid, written out as SVG and PNGs.

Run: python3 design/logo/final/pebble_logo.py   (from the repo root, or anywhere)
"""
import os, struct, zlib, sys

HERE = os.path.dirname(os.path.abspath(__file__))

# Palette (from src/app/shared/pebble/pebble-pose.ts and the site tokens).
C = {
    'o': '#22232a',  # outline (slightly lifted from the page bg so it reads on #101012 and on light)
    'H': '#bcc8da',  # body highlight
    'L': '#acb8c9',  # body light
    'M': '#91a1ab',  # body mid
    'S': '#788692',  # body shadow
    'e': '#101012',  # eyes
    'g': '#85c08d',  # leaf
    'd': '#6a9e72',  # leaf shadow / stem
}

# 24 x 24, placed by hand ('.' = transparent). The body fills the grid: an egg, narrow crown,
# widest low, a flat-ish base. A thin stem goes up from the crown, bends back over, and the leaf
# hangs off its end.
# Light from the upper right, so a shadow crescent hugs the lower-left edge, thin at the side and
# thicker at the base. Smiling eyes (^ ^), no mouth, like the companion.
GRID = [
    '............dgg.........',
    '...........d..gggg......',
    '...........d...gggg.....',
    '...........d.....dg.....',
    '.........oooooo.........',
    '.......ooHHHHHHoo.......',
    '......oHHHHHHHHHHo......',
    '.....oHHHHHHHHHHHHo.....',
    '....oHHHHHHHHHHHHHHo....',
    '....oHHHHHHHHHHHHHHo....',
    '...oHHHHHHHHHHHHHHHHo...',
    '...oLHHHHHHHHHHHHHHHo...',
    '..oLHHHHHeHHHHeHHHHHHo..',
    '.oMLHHHHeHeHHeHeHHHHHHo.',
    '.oSMLHHHHHHHHHHHHHHHHHo.',
    '.oSMMLHHHHHHHHHHHHHHHHo.',
    '.oSSMLHHHHHHHHHHHHHHHHo.',
    '.oSSMMLHHHHHHHHHHHHHHHo.',
    '.oSSMMLLHHHHHHHHHHHHLLo.',
    '..oSSMMLLLHHHHHHHHHLLo..',
    '..oSSSMMMLLLLLLLLLLLMo..',
    '...oSSSMMMMMMMMMMMMMo...',
    '....ooSSSSSSSSSSSSoo....',
    '......oooooooooooo......',
]

def grid():
    assert len(GRID) == 24 and all(len(r) == 24 for r in GRID), [len(r) for r in GRID]
    return GRID

def svg(rows, title='Pebble'):
    # One <rect> per horizontal run of the same colour; crispEdges keeps the pixels sharp.
    out = []
    for y, row in enumerate(rows):
        x = 0
        while x < len(row):
            ch = row[x]
            if ch == '.':
                x += 1
                continue
            run = 1
            while x + run < len(row) and row[x + run] == ch:
                run += 1
            out.append(f'<rect x="{x}" y="{y}" width="{run}" height="1" fill="{C[ch]}"/>')
            x += run
    body = '\n  '.join(out)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
            f'shape-rendering="crispEdges" role="img" aria-label="{title}">\n'
            f'  <title>{title}</title>\n  {body}\n</svg>\n')

def png(rows, scale, path, bg=None, pad=0):
    size = 24 * scale + 2 * pad
    def rgb(h):
        return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            gx, gy = (x - pad) // scale, (y - pad) // scale
            ch = rows[gy][gx] if 0 <= gx < 24 and 0 <= gy < 24 and x >= pad and y >= pad else '.'
            if ch == '.':
                raw += bytes(rgb(bg) + (255,)) if bg else b'\x00\x00\x00\x00'
            else:
                raw += bytes(rgb(C[ch]) + (255,))
    def chunk(t, d):
        c = t + d
        return struct.pack('>I', len(d)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)) \
        + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(data)

if __name__ == '__main__':
    rows = grid()
    with open(os.path.join(HERE, 'pebble-logo.svg'), 'w') as f:
        f.write(svg(rows))
    png(rows, 16, os.path.join(HERE, 'preview-dark.png'), bg='#101012')
    png(rows, 16, os.path.join(HERE, 'preview-light.png'), bg='#eff0f2')
    # Site assets: the SVG (header + modern favicon), a crisp 32px PNG (1 art-pixel = 1px, 4px
    # padding) and the 180px apple-touch icon on the page background (7px per art-pixel).
    public = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'public'))
    if os.path.isdir(public) and '--site' in sys.argv:
        with open(os.path.join(public, 'pebble-logo.svg'), 'w') as f:
            f.write(svg(rows))
        png(rows, 1, os.path.join(public, 'favicon-32.png'), pad=4)
        png(rows, 7, os.path.join(public, 'apple-touch-icon.png'), bg='#101012', pad=6)
    print('ok')
