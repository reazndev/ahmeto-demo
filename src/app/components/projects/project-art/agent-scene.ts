import { Rng, hashString, mulberry32, valueNoise } from '@shared/pixel';
import { ArtScene, Hue, POP, ditherLevel, rampPalette } from './art-scene';

type ToolKind = 'list' | 'read' | 'write' | 'run';
type CallPhase = 'think' | 'dispatch' | 'exec' | 'return';

interface Point {
  x: number;
  y: number;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface ToolNode {
  kind: ToolKind;
  box: Box;
  trace: Point[];
  glow: number;
}

interface AgentCall {
  node: number;
  phase: CallPhase;
  progress: number;
}

interface TokenLine {
  segments: { len: number; accent: boolean }[];
}

const GLYPHS_5: Record<ToolKind, string[]> = {
  list: ['#.###', '.....', '#.###', '.....', '#.###'],
  read: ['####.', '#...#', '#.###', '#...#', '#####'],
  write: ['...##', '..##.', '.##..', '##...', '#....'],
  run: ['#....', '###..', '#####', '###..', '#....'],
};

const GLYPHS_3: Record<ToolKind, string[]> = {
  list: ['###', '...', '###'],
  read: ['##.', '#.#', '###'],
  write: ['..#', '.#.', '#..'],
  run: ['#..', '###', '#..'],
};

/**
 * A CLI agent core inside a framed sandbox boundary: a prompt terminal with streaming token bars
 * and a blinking cursor, wired to four workspace tool nodes (list, read, write, run). Tool calls
 * pulse out along the circuit traces, light up the target node, and return results to the prompt.
 * Hover speeds up the agent loop and dispatches extra tool calls.
 */
export class AgentScene extends ArtScene {
  readonly palette;
  private readonly rng: Rng;
  private readonly noise: (x: number, y: number) => number;
  private sandbox: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private core: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private nodes: ToolNode[] = [];
  private calls: AgentCall[] = [];
  private lines: TokenLine[] = [];
  private compact = false;
  private streamFrac = 0.6;
  /** Background clock: only advances while hovered, so the ambient dither is still at rest. */
  private bgTime = 0;

  constructor(seed: string, hue: Hue = 'green', pop: Hue | string = '--ink') {
    super();
    const s = hashString(seed);
    this.palette = rampPalette(hue, pop);
    this.rng = mulberry32(s);
    this.noise = valueNoise(s);
  }

  protected override build(): void {
    const { cols, rows } = this;
    this.compact = rows < 40 || cols < 64;

    // Sandbox frame: represents the restricted workspace boundary.
    const marginY = rows < 40 ? 2 : 5;
    const maxW = this.compact ? cols - 4 : Math.min(cols - 12, Math.round(cols * 0.8));
    const sbW = Math.max(36, Math.min(cols - 4, maxW));
    const sbX0 = Math.floor((cols - sbW) / 2);
    this.sandbox = {
      x0: sbX0,
      y0: marginY,
      x1: sbX0 + sbW - 1,
      y1: rows - marginY - 1,
    };

    const sbInnerW = this.sandbox.x1 - this.sandbox.x0 - 1;
    const sbInnerH = this.sandbox.y1 - this.sandbox.y0 - 1;

    // Tool node dimensions.
    const narrow = cols < 50;
    const nodeW = this.compact ? 7 : 11;
    const nodeH = this.compact ? 7 : 9;
    const nodePadX = narrow ? 1 : this.compact ? 2 : Math.max(4, Math.floor(sbInnerW * 0.06));
    const nodePadY = this.compact ? 2 : Math.max(3, Math.floor(sbInnerH * 0.1));

    // Central agent prompt terminal.
    const availCenterW = sbInnerW - (nodePadX + nodeW) * 2 - 4;
    const minCoreW = narrow ? 12 : 14;
    const coreW = Math.max(minCoreW, Math.min(this.compact ? 22 : 42, Math.floor(availCenterW * 0.72)));
    const coreH = Math.max(12, Math.min(this.compact ? 14 : 22, Math.floor(sbInnerH * 0.56)));
    const cx = Math.floor((this.sandbox.x0 + this.sandbox.x1) / 2);
    const cy = Math.floor((this.sandbox.y0 + this.sandbox.y1) / 2);
    const coreX0 = cx - Math.floor(coreW / 2);
    const coreY0 = cy - Math.floor(coreH / 2);
    this.core = {
      x0: coreX0,
      y0: coreY0,
      x1: coreX0 + coreW - 1,
      y1: coreY0 + coreH - 1,
    };

    // Place the 4 tool nodes symmetrically inside the sandbox: list, read (left), write, run (right).
    const leftX0 = this.sandbox.x0 + 1 + nodePadX;
    const rightX0 = this.sandbox.x1 - nodePadX - nodeW;
    const topY0 = this.sandbox.y0 + 1 + nodePadY;
    const botY0 = this.sandbox.y1 - nodePadY - nodeH;

    const specs: { kind: ToolKind; x0: number; y0: number; side: -1 | 1; portY: number }[] = [
      { kind: 'list', x0: leftX0, y0: topY0, side: -1, portY: this.core.y0 + Math.floor(coreH * 0.3) },
      { kind: 'read', x0: leftX0, y0: botY0, side: -1, portY: this.core.y0 + Math.floor(coreH * 0.7) },
      { kind: 'write', x0: rightX0, y0: topY0, side: 1, portY: this.core.y0 + Math.floor(coreH * 0.3) },
      { kind: 'run', x0: rightX0, y0: botY0, side: 1, portY: this.core.y0 + Math.floor(coreH * 0.7) },
    ];

    this.nodes = specs.map(({ kind, x0, y0, side, portY }) => {
      const box: Box = { x0, y0, x1: x0 + nodeW - 1, y1: y0 + nodeH - 1 };
      const sx = side < 0 ? this.core.x0 - 1 : this.core.x1 + 1;
      const tx = side < 0 ? box.x1 + 1 : box.x0 - 1;
      const ty = Math.floor((box.y0 + box.y1) / 2);
      return {
        kind,
        box,
        trace: this.buildTrace(sx, portY, tx, ty),
        glow: 0,
      };
    });

    // Seed initial token lines and an in-flight call so even a static frame reads clearly.
    const maxLines = this.maxTokenLines();
    this.lines = Array.from({ length: maxLines }, () => this.makeTokenLine());
    this.streamFrac = 0.65;
    this.calls = [{ node: Math.floor(this.rng() * 4), phase: 'dispatch', progress: 0.5 }];
  }

  protected override step(dt: number): boolean {
    // Hover accelerates the agent loop slightly beyond the base ArtScene time scaling.
    const cadence = 1 + this.energy * 0.8;
    this.bgTime += dt * this.energy;

    for (const node of this.nodes) {
      node.glow = Math.max(0, node.glow - dt * 2.2);
    }

    // Stream tokens on the active prompt line.
    this.streamFrac = Math.min(1, this.streamFrac + dt * (0.9 + this.energy * 1.4));

    // When hovered, allow a second concurrent tool call for a busier agent loop.
    const desiredCalls = this.energy > 0.35 ? 2 : 1;
    if (this.calls.length < desiredCalls && this.rng() < dt * 2.5) {
      const busy = new Set(this.calls.map((c) => c.node));
      const free = [0, 1, 2, 3].filter((i) => !busy.has(i));
      const pick = free.length ? free[Math.floor(this.rng() * free.length)] : Math.floor(this.rng() * 4);
      this.calls.push({ node: pick, phase: 'dispatch', progress: 0 });
    }

    for (let i = this.calls.length - 1; i >= 0; i--) {
      const c = this.calls[i];
      if (c.phase === 'think') {
        c.progress += dt * 1.4 * cadence;
        if (c.progress >= 1) {
          c.phase = 'dispatch';
          c.progress = 0;
        }
      } else if (c.phase === 'dispatch') {
        c.progress += dt * 1.9 * cadence;
        if (c.progress >= 1) {
          c.phase = 'exec';
          c.progress = 0;
          this.nodes[c.node].glow = 1;
        }
      } else if (c.phase === 'exec') {
        this.nodes[c.node].glow = 1;
        c.progress += dt * 1.6 * cadence;
        if (c.progress >= 1) {
          c.phase = 'return';
          c.progress = 0;
        }
      } else if (c.phase === 'return') {
        c.progress += dt * 2.1 * cadence;
        if (c.progress >= 1) {
          this.pushTokenLine();
          if (this.calls.length > desiredCalls) {
            this.calls.splice(i, 1);
            continue;
          }
          c.node = this.nextNode(c.node);
          c.phase = 'think';
          c.progress = 0;
        }
      }
    }

    this.draw();
    return true;
  }

  protected draw(): void {
    const { cols, rows } = this;
    const time = this.bgTime;
    const sb = this.sandbox;

    // 1. Ambient background outside the sandbox + clean dark interior inside it.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const inside = x > sb.x0 && x < sb.x1 && y > sb.y0 && y < sb.y1;
        if (inside) {
          // Subtle faint grid dots inside the sandbox workspace.
          const dot = (x - sb.x0) % 4 === 0 && (y - sb.y0) % 4 === 0;
          this.grid.set(x, y, dot ? 1 : 0);
        } else {
          const n = this.noise(x * 0.08 + time * 0.12, y * 0.1 - time * 0.06);
          this.grid.set(x, y, ditherLevel((n - 0.15) * 0.55, x, y, 2));
        }
      }
    }

    // 2. Sandbox boundary frame (dashed border with crisp corner brackets).
    this.drawSandboxFrame(sb);

    // 3. Circuit traces connecting the central agent core to the 4 tool nodes.
    const activeNodes = new Set(this.calls.filter((c) => c.phase !== 'think').map((c) => c.node));
    for (let i = 0; i < this.nodes.length; i++) {
      const { trace } = this.nodes[i];
      const traceColor = activeNodes.has(i) ? 3 : 2;
      for (const p of trace) this.grid.set(p.x, p.y, traceColor);
      // Small terminal pads where traces meet the core and tool node.
      if (trace.length > 0) {
        const first = trace[0];
        const last = trace[trace.length - 1];
        this.grid.set(first.x, first.y, activeNodes.has(i) ? 4 : 3);
        this.grid.set(last.x, last.y, activeNodes.has(i) ? 4 : 3);
      }
    }

    // 4. Pulses traveling along the traces (dispatch outward, return inward).
    for (const c of this.calls) {
      if (c.phase !== 'dispatch' && c.phase !== 'return') continue;
      const trace = this.nodes[c.node].trace;
      if (trace.length === 0) continue;
      const t = c.phase === 'dispatch' ? c.progress : 1 - c.progress;
      const idx = Math.min(trace.length - 1, Math.max(0, Math.floor(t * trace.length)));
      const dir = c.phase === 'dispatch' ? -1 : 1;
      const ti = idx + dir;
      if (ti >= 0 && ti < trace.length) this.grid.set(trace[ti].x, trace[ti].y, 4);
      this.grid.set(trace[idx].x, trace[idx].y, 5);
    }

    // 5. Four tool nodes (list, read, write, run).
    for (const node of this.nodes) {
      this.drawToolNode(node);
    }

    // 6. Central AI agent terminal core with header, prompt chevron, token bars, and cursor.
    this.drawCore();
  }

  private drawSandboxFrame(b: Box): void {
    const corner = this.compact ? 2 : 4;
    for (let x = b.x0; x <= b.x1; x++) {
      const isCorner = x - b.x0 <= corner || b.x1 - x <= corner;
      const dash = isCorner || (x - b.x0) % 3 !== 2;
      if (dash) {
        this.grid.set(x, b.y0, isCorner ? 4 : 2);
        this.grid.set(x, b.y1, isCorner ? 4 : 2);
      }
    }
    for (let y = b.y0; y <= b.y1; y++) {
      const isCorner = y - b.y0 <= corner || b.y1 - y <= corner;
      const dash = isCorner || (y - b.y0) % 3 !== 2;
      if (dash) {
        this.grid.set(b.x0, y, isCorner ? 4 : 2);
        this.grid.set(b.x1, y, isCorner ? 4 : 2);
      }
    }
  }

  private drawToolNode(node: ToolNode): void {
    const { x0, y0, x1, y1 } = node.box;
    const hot = node.glow > 0.35;
    const border = hot ? 5 : node.glow > 0 ? 4 : 3;

    // Clear interior and draw border.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        this.grid.set(x, y, edge ? border : 0);
      }
    }

    // Centered pixel glyph for list / read / write / run.
    const glyph = (this.compact ? GLYPHS_3 : GLYPHS_5)[node.kind];
    const gh = glyph.length;
    const gw = glyph[0].length;
    const gx0 = x0 + Math.floor((x1 - x0 + 1 - gw) / 2);
    const gy0 = y0 + Math.floor((y1 - y0 + 1 - gh) / 2);
    const glyphColor = hot ? 5 : 4;

    for (let dy = 0; dy < gh; dy++) {
      for (let dx = 0; dx < gw; dx++) {
        if (glyph[dy][dx] === '#') {
          this.grid.set(gx0 + dx, gy0 + dy, glyphColor);
        }
      }
    }
  }

  private drawCore(): void {
    const { x0, y0, x1, y1 } = this.core;
    const anyActive = this.calls.some((c) => c.phase === 'exec' || c.phase === 'return');

    // Clear interior and draw crisp terminal frame.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        this.grid.set(x, y, edge ? 4 : 0);
      }
    }

    // Title bar inside the terminal.
    const headerY = y0 + 1;
    if (headerY < y1) {
      for (let x = x0 + 1; x < x1; x++) {
        this.grid.set(x, headerY, 2);
      }
      // Three tiny window dots on the left.
      if (x0 + 2 < x1) this.grid.set(x0 + 2, headerY, 5);
      if (x0 + 4 < x1) this.grid.set(x0 + 4, headerY, 4);
      if (!this.compact && x0 + 6 < x1) this.grid.set(x0 + 6, headerY, 3);
      // Status indicator on the right (brightens while a tool runs).
      if (x1 - 2 > x0) {
        this.grid.set(x1 - 2, headerY, anyActive ? 5 : 3);
      }
    }

    // Prompt chevron '>' + streaming token bars + blinking cursor.
    const innerX0 = x0 + 2;
    const innerX1 = x1 - 2;
    const innerY0 = y0 + 3;
    const innerY1 = y1 - 2;
    const lineStep = 2;
    const maxW = innerX1 - innerX0 + 1;

    if (maxW < 4 || innerY0 > innerY1) return;

    const visible = this.lines.slice(-this.maxTokenLines());
    for (let i = 0; i < visible.length; i++) {
      const y = innerY0 + i * lineStep;
      if (y > innerY1) break;
      const isLast = i === visible.length - 1;

      // Prompt chevron '>' on the first line and active line.
      if (i === 0 || isLast) {
        this.grid.set(innerX0, y, isLast ? 5 : 4);
      }

      const startX = innerX0 + 2;
      const budget = innerX1 - startX;
      if (budget <= 1) continue;

      const limit = isLast ? Math.max(1, Math.floor(budget * this.streamFrac)) : budget;
      let cx = startX;

      for (const seg of visible[i].segments) {
        const endX = Math.min(startX + limit, cx + seg.len);
        const color = seg.accent ? (isLast ? 5 : 4) : 3;
        while (cx < endX) {
          this.grid.set(cx, y, color);
          cx++;
        }
        cx++; // 1px token gap
        if (cx >= startX + limit) break;
      }

      // Blinking cursor at the end of the active streaming line.
      if (isLast) {
        const blinkOn = Math.floor(this.time * 1.6) % 2 === 0;
        if (blinkOn) {
          const curX = Math.min(innerX1, cx);
          this.grid.set(curX, y, POP);
        }
      }
    }
  }

  private maxTokenLines(): number {
    const innerH = this.core.y1 - this.core.y0 - 4;
    return Math.max(2, Math.floor((innerH + 1) / 2));
  }

  private makeTokenLine(): TokenLine {
    const segments: { len: number; accent: boolean }[] = [];
    let total = 0;
    const cap = Math.max(6, this.core.x1 - this.core.x0 - 6);
    while (total < cap) {
      const len = 2 + Math.floor(this.rng() * (this.compact ? 3 : 5));
      if (total + len > cap) break;
      segments.push({ len, accent: this.rng() < 0.12 });
      total += len + 1;
    }
    return { segments };
  }

  private pushTokenLine(): void {
    this.lines.push(this.makeTokenLine());
    const max = this.maxTokenLines();
    if (this.lines.length > max) this.lines.shift();
    this.streamFrac = 0.15;
  }

  private nextNode(prev: number): number {
    const pick = Math.floor(this.rng() * 3);
    return pick >= prev ? pick + 1 : pick;
  }

  /** Orthogonal Z-path: horizontal to midpoint, vertical to ty, horizontal to tx. */
  private buildTrace(sx: number, sy: number, tx: number, ty: number): Point[] {
    const pts: Point[] = [];
    const midX = Math.floor((sx + tx) / 2);
    let x = sx;
    let y = sy;
    const push = () => pts.push({ x, y });
    while (x !== midX) (push(), (x += Math.sign(midX - x)));
    while (y !== ty) (push(), (y += Math.sign(ty - y)));
    while (x !== tx) (push(), (x += Math.sign(tx - x)));
    push();
    return pts;
  }
}
