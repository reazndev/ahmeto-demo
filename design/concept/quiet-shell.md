# Concept: "Quiet Shell"

**Base: Terminal Minimal** (storyboard 01). Professional, calm, and already matches `design.md`. Three things are borrowed from the other directions, each used *once* so the page stays chill:

| From | What we take | Where |
| --- | --- | --- |
| Editorial (02) | One serif-italic line per page for a human, warm moment | Hero tagline + footer sign-off |
| Bento (06) | Live "status" tiles: what I'm building, GitHub activity, away/online | A 2×2 strip under About |
| Animated scroll (04) | Pebble reacts as you scroll: peeks, lands, sleeps at the end | Section transitions only, slow, honours reduced motion |

Left out: the game world, the retro desktop and stickers (kept for a hidden easter egg later), and full-page serif.

**Pebble's job:** a quiet companion, never the main act. Max one Pebble visible at a time.

| Moment | State | Size |
| --- | --- | --- |
| First load (≤1 s) | loading: leaf spins over `▪ ▪ ▪` | hero |
| Hero | logo, idle bob, blinks, eyes follow the cursor | hero (live 3D + pixel shader) |
| Section enters view | peeking over the section's hairline divider | ~48 px sprite |
| Project row hover | thinking, inside the row's icon tile | ~40 px sprite |
| Contact sent | happy jump + green sparkles | ~64 px sprite |
| Footer / page end / 404 | sleeping, `zzz` | ~64 px sprite |
| Favicon / nav logo | logo | 16 / 24 px hand-pixelled |

---

## Image-gen prompts

Paste the **shared block** first in every prompt.

### Shared block
```
Design concept for a personal developer portfolio called "Quiet Shell". Mood: calm, quiet, professional, a little playful — a well-configured terminal at night. Dark near-black background #101012 (neutral, not blue), surfaces #222325, hairline borders #444547, muted #727376, secondary text #abacaf, primary text #eff0f2. Accents used sparingly on text and small marks only: sage green #85c08d (primary: links, prompt, cursor), soft blue #81b4ea (secondary). Typography: JetBrains Mono for nav, labels, metadata and tags (lowercase); Geist sans for headings and body; one serif italic line only in the hero and footer. Layout: a single narrow centered column (~45% of the desktop width) with 1px vertical rails on both sides running full height, hairline horizontal dividers like a table; sections open with a plain heading, no kicker labels, no section numbers. Square-ish corners (0–4px radius), no gradients in the UI, no glassmorphism, no neon. Mascot "Pebble": a small rounded river-stone character, pale grey-blue #bcc8da, two tiny dark dot eyes, one small sage-green leaf on top, rendered as soft airbrushed 3D shading converted into chunky pixel art with ordered Bayer dithering; only one Pebble visible per screen. Real content: Ahmet Faruk Ilhan, 18, IMS student (3rd year) from Aargau, Switzerland, backend-focused (Python, C#, Go), interested in cybersecurity.
```

### 1. Full desktop page (long screenshot)
```
[shared block] One tall full-page desktop screenshot of the site, 1440px wide, showing every section top to bottom inside the narrow railed column, with the dark empty page margins visible on both sides (very faint dot grid there). Sections:
1) Sticky mono nav bar: "<Ahmet/>" wordmark (brackets grey, name green) left; "about  skills  projects  open-source  learning" right, lowercase; small "en/de" toggle.
2) Hero: large Pebble (logo state) on the left, on the right "<Ahmet/>" big, a serif italic line "I build things that should just run.", a mono typing line "// building things▌" with a green block cursor, two small buttons "view projects ↓" (green outline) and "github ↗".
3) "About" heading: short paragraph, then a 2×2 strip of status tiles with hairline borders: "currently building · codex-claude-transfer", "github · contribution heat-map in green squares", "status · ● online", "learning · boot.dev 6 courses". Pebble peeking over the section divider at the top-right.
4) "Skills" heading: fastfetch-style key → value list in mono ("languages → Python, C#, Go, JS", "tools → Docker, Git, FastAPI, SQLite", "interests → backend, security, CV") with a row of small colour-block swatches below.
5) "Projects" heading: section header band on #222325, then table-like rows: small square icon tile, title, one-line description, mono metadata ("go · cli · 85★"), "↗" at the right. Rows: Codex Claude Transfer, Regal-Erkennung (Baden Hackt 2026), Portfolio Site, CLI Agent, LB-259 Machine Learning. The first row is hovered: slightly lighter background, tiny Pebble in thinking state inside its icon tile.
6) "Open Source" heading: compact list of merged PRs: "nushell/nushell #18666", "pygments/pygments #3180", "go-git/go-git #2248", "lingui/js-lingui #2621", "toml-rs/toml #1194", each with a small green "merged" tag.
7) "Learning" heading: a thin timeline of Boot.dev courses with dates.
8) Footer: serif italic "thanks for scrolling.", small sleeping Pebble with pixel zzz, mono links (email, github), "© 2026".
Crisp, realistic UI screenshot, perfect alignment, lots of breathing room.
```

### 2. Hero close-up (above the fold)
```
[shared block] Desktop viewport 1440×900, above the fold only. The narrow railed column centered. Hero: a large pixel-art Pebble (logo state) softly lit, slight idle bob suggested by a faint motion line, eyes looking toward the mouse cursor which hovers nearby. Next to it the wordmark "<Ahmet/>", serif italic line "I build things that should just run.", mono line "// building things▌" with a blinking green block cursor. Below, two quiet buttons. Above the hero, the mono nav. Behind the hero, very subtle: a sparse dithered pixel field in dark grey fading out downward (like distant pixels), no colour. Calm, premium, minimal.
```

### 3. Mobile (3 screens side by side)
```
[shared block] Three iPhone screens side by side on a dark background. Screen 1: hero — Pebble on top, "<Ahmet/>", serif line, typing line, nav collapsed into a mono "≡ menu". Screen 2: projects list as full-width rows with icon tiles, Pebble peeking over the section divider. Screen 3: open menu as a full-screen terminal-style list ("> about", "> skills", "> projects", "> contact") with a green prompt. Full-width layout with 16px gutters, rails become the screen edges.
```

### 4. UI kit / component sheet
```
[shared block] A clean design-system sheet on #101012 showing components with small mono labels: colour swatches with hex codes; type scale (mono, sans, serif italic); nav bar default and active state; section label "About" heading; section header band; project row in default / hover / focus states; tag chips (active filled, ghost outline, with small square ports on the sides); buttons (green outline, plain, text link "view all ↓"); status tiles; a key → value list; a toast "✓ message sent". Plus a Pebble sprite sheet row: logo, loading, peeking, thinking, happy, sleeping — each at 64px and 24px, and a 16px favicon. Organised grid, generous spacing, Figma-like presentation.
```

### 5. Interaction storyboard (motion spec)
```
[shared block] Storyboard sheet, 6 panels in a 3x2 grid, 16:9, thin borders, small handwritten green annotations with arrows, caption under each panel. 01 first load: loading Pebble, leaf spins, "▪ ▪ ▪", page fades in under 1 second. 02 hero idle: Pebble bobs and blinks, eyes follow the cursor. 03 scroll into About: Pebble sprite slides up and peeks over the divider, status tiles fade in one by one. 04 project hover: row lightens, Pebble thinking appears in the icon tile, "↗" nudges right. 05 contact sent: toast "✓ message sent", Pebble jumps happy with green sparkles. 06 page end: Pebble yawns and falls asleep in the footer, zzz drifts up; note "reduced motion: static frames".
```
