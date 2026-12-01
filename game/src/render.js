// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A neon conduit: glowing walls, dashed lane lines, speed streaks that scroll with
// the distance travelled, a comet spark with a flame trail, ember orbs, magenta gates and
// red wall teeth. Canvas text for the HUD and the panels. Text that holds a number is
// rebuilt only when the number changes, so a frame allocates nothing.
import { CONDUIT, FIELD, FONT, GATE, LANE_HEIGHT, LIVES, PALETTE, SPARK } from './config.js';
import { KIND_EMBER, KIND_GATE, KIND_TEETH, laneCenter } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const FLAME_SIZE = 22;
const FLAME_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function glowCircle(x, y, radius, color) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawFlame(x, y, size, lit) {
    context.beginPath();
    context.moveTo(x, y - size);
    context.bezierCurveTo(x + size * 0.7, y - size * 0.2, x + size * 0.45, y + size * 0.7, x, y + size * 0.7);
    context.bezierCurveTo(x - size * 0.45, y + size * 0.7, x - size * 0.7, y - size * 0.2, x, y - size);
    context.fillStyle = lit ? PALETTE.spark : '#3a2b4d';
    context.fill();
    if (lit) {
      context.beginPath();
      context.arc(x, y + size * 0.1, size * 0.32, 0, Math.PI * 2);
      context.fillStyle = PALETTE.sparkCore;
      context.fill();
    }
  }

  function drawConduit(state) {
    context.fillStyle = PALETTE.conduit;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Speed streaks: faint dashes whose x is a function of distance, so they scroll.
    context.fillStyle = 'rgba(167,139,250,0.13)';
    for (let index = 0; index < 26; index += 1) {
      const x = ((index * 173 + state.distance * 1.6) % 1400) - 60;
      const y = 140 + ((index * 97) % 480);
      context.fillRect(x, y, 46 + (index % 3) * 18, 3);
    }
    // Lane separators.
    context.strokeStyle = PALETTE.laneLine;
    context.lineWidth = 2;
    context.setLineDash([18, 22]);
    for (let lane = 1; lane < CONDUIT.lanes; lane += 1) {
      const y = CONDUIT.top + LANE_HEIGHT * lane;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
    context.setLineDash([]);
    // Walls: thick neon slabs with chevrons marching left (speed sensation).
    for (const edge of [CONDUIT.top, CONDUIT.bottom]) {
      const wallY = edge === CONDUIT.top ? 0 : CONDUIT.bottom;
      const wallH = edge === CONDUIT.top ? CONDUIT.top : FIELD.height - CONDUIT.bottom;
      context.fillStyle = PALETTE.wall;
      context.fillRect(0, wallY, FIELD.width, wallH);
      context.fillStyle = PALETTE.wallGlow;
      const glowY = edge === CONDUIT.top ? CONDUIT.top - 4 : CONDUIT.bottom;
      context.fillRect(0, glowY, FIELD.width, 4);
      context.fillStyle = 'rgba(123,47,247,0.55)';
      const offset = state.distance % 64;
      for (let x = -offset; x < FIELD.width; x += 64) {
        const cy = edge === CONDUIT.top ? CONDUIT.top - 26 : CONDUIT.bottom + 26;
        context.beginPath();
        context.moveTo(x + 18, cy - 12);
        context.lineTo(x + 34, cy);
        context.lineTo(x + 18, cy + 12);
        context.lineTo(x + 26, cy);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawEmber(entity, state) {
    const x = entity.x;
    const y = laneCenter(entity.lane);
    const edge = entity.lane === 0 || entity.lane === CONDUIT.lanes - 1;
    const pulse = 1 + 0.18 * Math.sin(state.elapsed * 6 + x * 0.05);
    glowCircle(x, y, 26 * pulse, edge ? 'rgba(255,46,136,0.55)' : 'rgba(255,94,58,0.55)');
    context.fillStyle = edge ? PALETTE.emberEdge : PALETTE.ember;
    context.beginPath();
    context.arc(x, y, 11 * pulse, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffe9d6';
    context.beginPath();
    context.arc(x - 3, y - 3, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawGate(entity) {
    const x = entity.x;
    const gapTop = CONDUIT.top + LANE_HEIGHT * entity.gapLane;
    const gapBottom = gapTop + LANE_HEIGHT;
    context.fillStyle = PALETTE.gate;
    context.fillRect(x, CONDUIT.top, GATE.width, gapTop - CONDUIT.top);
    context.fillRect(x, gapBottom, GATE.width, CONDUIT.bottom - gapBottom);
    // Glowing gap edges: the way through reads at a glance.
    context.fillStyle = PALETTE.good;
    context.fillRect(x - 2, gapTop - 3, GATE.width + 4, 5);
    context.fillRect(x - 2, gapBottom - 2, GATE.width + 4, 5);
    context.fillStyle = 'rgba(232,62,140,0.35)';
    context.fillRect(x - 5, CONDUIT.top, GATE.width + 10, gapTop - CONDUIT.top);
    context.fillRect(x - 5, gapBottom, GATE.width + 10, CONDUIT.bottom - gapBottom);
  }

  function drawTeeth(entity) {
    const x = entity.x;
    const top = CONDUIT.top + LANE_HEIGHT * entity.lane;
    const bottom = top + LANE_HEIGHT;
    const spikes = 4;
    const step = entity.width / spikes;
    context.fillStyle = PALETTE.teeth;
    for (let index = 0; index < spikes; index += 1) {
      const sx = x + index * step;
      // Spike from the lane's top edge pointing down.
      context.beginPath();
      context.moveTo(sx, top);
      context.lineTo(sx + step, top);
      context.lineTo(sx + step / 2, top + LANE_HEIGHT * 0.55);
      context.closePath();
      context.fill();
      // Spike from the lane's bottom edge pointing up.
      context.beginPath();
      context.moveTo(sx, bottom);
      context.lineTo(sx + step, bottom);
      context.lineTo(sx + step / 2, bottom - LANE_HEIGHT * 0.55);
      context.closePath();
      context.fill();
    }
    context.fillStyle = 'rgba(255,59,48,0.25)';
    context.fillRect(x, top, entity.width, LANE_HEIGHT);
  }

  function drawSpark(state) {
    const spark = state.spark;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (spark.invulnerable > 0 && Math.floor(spark.invulnerable * 10) % 2 === 0) return;
    const x = SPARK.x;
    const y = spark.y;
    // Flame trail: fading glow blobs behind the spark, swaying with distance.
    for (let index = 5; index >= 1; index -= 1) {
      const tx = x - index * 16;
      const ty = y + Math.sin(state.distance * 0.09 + index * 1.3) * 7;
      glowCircle(tx, ty, 26 - index * 3, `rgba(255,${140 + index * 10},32,${0.34 - index * 0.045})`);
    }
    glowCircle(x, y, 44, 'rgba(255,176,32,0.5)');
    context.fillStyle = PALETTE.spark;
    context.beginPath();
    context.arc(x, y, SPARK.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sparkCore;
    context.beginPath();
    context.arc(x - 2, y - 2, SPARK.radius * 0.55, 0, Math.PI * 2);
    context.fill();
  }

  function drawFloaters(state) {
    context.textBaseline = 'alphabetic';
    for (let index = 0; index < state.floaters.length; index += 1) {
      const floater = state.floaters[index];
      if (floater.ttl <= 0) continue;
      const alpha = Math.min(1, floater.ttl);
      context.globalAlpha = alpha;
      text(floater.text, SPARK.x + 90, state.spark.y - 34 - index * 26, 22, PALETTE.good, 'left', true);
      context.globalAlpha = 1;
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    // Score top centre, big and bold — the first thing the eye finds.
    text(scoreLabel(Math.floor(state.score)), FIELD.width / 2, 14, 36, PALETTE.text, 'center', true);
    // Wave top left.
    text(waveLabel(state.wave), 24, 18, 28, PALETTE.muted, 'left', true);
    // Sparks (lives) top right, counted as flames.
    const firstFlame = FIELD.width - 24 - LIVES * (FLAME_SIZE + FLAME_GAP) + FLAME_GAP;
    text('SPARKS', firstFlame - 14, 18, 28, PALETTE.muted, 'right', true);
    for (let life = 0; life < LIVES; life += 1) {
      drawFlame(firstFlame + life * (FLAME_SIZE + FLAME_GAP) + FLAME_SIZE / 2, 52, FLAME_SIZE / 2, life < state.lives);
    }
    // Chain multiplier under the score while it is alive.
    if (state.chain >= 2) {
      text(`CHAIN x${Math.min(state.chain, 5)}`, FIELD.width / 2, 56, 22, PALETTE.ember, 'center', true);
    }
    // Death reason, shown big for the first second after a hit.
    if (state.spark.invulnerable > 1 && state.death) {
      context.textBaseline = 'alphabetic';
      text(state.death, FIELD.width / 2, 150, 30, PALETTE.danger, 'center', true);
    }
    // Wave banner, fading out.
    if (state.waveFlash > 0) {
      context.globalAlpha = Math.min(1, state.waveFlash);
      text(`WAVE ${state.wave}`, FIELD.width / 2, 300, 64, PALETTE.text, 'center', true);
      text(state.wave >= 3 ? 'FASTER — WATCH THE TEETH' : 'SPEED UP', FIELD.width / 2, 348, 24, PALETTE.muted, 'center');
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt, sizes) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(21,10,38,0.94)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.wallGlow;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      const size = sizes && sizes[index] ? sizes[index] : 22;
      const color = sizes && sizes[index] ? PALETTE.spark : PALETTE.muted;
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, size, color, 'center', Boolean(sizes && sizes[index]));
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.spark, 'center', true);
  }

  const TITLE_LINES = [
    'Pilot a spark through a collapsing neon conduit.',
    'Switch lanes with ↑ ↓ or W S — or click a lane.',
    'Thread the gates, dodge the teeth, chain the embers.',
    'Embers hugging the walls pay double. Near misses pay too.',
    'R restarts instantly. P pauses. M mutes.',
    '',
  ];
  const PAUSED_LINES = ['The conduit waits for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the conduit, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawConduit(state);
    for (let index = 0; index < state.entities.length; index += 1) {
      const entity = state.entities[index];
      if (!entity.active) continue;
      if (entity.kind === KIND_EMBER) drawEmber(entity, state);
      else if (entity.kind === KIND_GATE) drawGate(entity);
      else if (entity.kind === KIND_TEETH) drawTeeth(entity);
    }
    drawSpark(state);
    drawFloaters(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('EMBER RUN', TITLE_LINES, 'Press Space or click to run');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = state.death;
      OVER_LINES[1] = finalLabel(Math.floor(state.score));
      OVER_LINES[2] = bestLabel(best);
      drawPanel('GAME OVER', OVER_LINES, 'Press R or Space to run again', [0, 40, 0]);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
