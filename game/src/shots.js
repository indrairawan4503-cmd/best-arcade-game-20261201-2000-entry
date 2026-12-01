// The screenshot scenes behind ?shot=cover|play|risk|gameover. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (look ahead at what reaches the spark soon, pick the lane that stays alive
// and gathers the most embers), so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { CONDUIT, SPARK } from './config.js';
import { EVENT_GRAZE, EVENT_OVER, KIND_GATE, KIND_TEETH, laneCenter } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 13;
const PLAY_SECONDS = 24;
const RISK_LIMIT_SECONDS = 60;
const END_LIMIT_SECONDS = 600;
/** How far ahead, in seconds, the autopilot checks each lane: the cover/play pilots look
 * well ahead and keep all their sparks; the game-over pilot looks only a moment ahead,
 * so it is caught out once the conduit speeds up, as a hurried player is. */
const HORIZON_GOOD = 0.85;
const HORIZON_RISK = 0.45;
const HORIZON_END = 0.22;
/** Sample the future at the world's own step: a coarser sample misses the one step in
 * which an obstacle still overlaps the spark, and the pilot switches into a live lane. */
const SAMPLE = 1 / 60;
/** How long, in seconds, a lane switch takes to complete at full slide speed. */
const SWITCH_SECONDS = 0.12;

function laneIsSafeAt(state, lane, when) {
  const sparkX = SPARK.x;
  const speed = 330 + 26 * (state.wave - 1);
  for (let index = 0; index < state.entities.length; index += 1) {
    const entity = state.entities[index];
    if (!entity.active) continue;
    const xAt = entity.x - speed * when;
    // The world's own overlap test, at this future moment — including right now
    // (when = 0), so the pilot never switches into a lane whose obstacle still
    // overlaps the spark.
    if (xAt + entity.width <= sparkX - SPARK.radius || xAt >= sparkX + SPARK.radius) continue;
    if (entity.kind === KIND_GATE && lane !== entity.gapLane) return false;
    if (entity.kind === KIND_TEETH && lane === entity.lane) return false;
  }
  return true;
}

/** Of the lanes, the one that stays alive longest and gathers the most embers soon. */
function autopilot(state, horizon) {
  let bestLane = state.spark.lane;
  let bestScore = -Infinity;
  for (let lane = 0; lane < CONDUIT.lanes; lane += 1) {
    let safeFor = horizon;
    for (let t = 0; t <= horizon; t += SAMPLE) {
      if (!laneIsSafeAt(state, lane, t)) {
        safeFor = t;
        break;
      }
    }
    // A lane switch costs a moment: a lane that is only briefly safe is worth less.
    const switchCost = lane === state.spark.lane ? 0 : SWITCH_SECONDS;
    let embers = 0;
    for (let index = 0; index < state.entities.length; index += 1) {
      const entity = state.entities[index];
      if (entity.active && entity.kind !== KIND_GATE && entity.kind !== KIND_TEETH && entity.lane === lane) embers += 1;
    }
    const score = safeFor - switchCost + embers * 0.05;
    if (score > bestScore) {
      bestScore = score;
      bestLane = lane;
    }
  }
  return bestLane;
}

function runFor(world, seconds, horizon) {
  const STEP = 1 / 60;
  for (let index = 0; index < seconds / STEP; index += 1) {
    const lane = autopilot(world.state, horizon);
    if (world.step(STEP, lane, false) & EVENT_OVER) return true;
  }
  return world.state.lives === 0;
}

/** Run until the first graze (a near-miss frame, floater still on screen) or death. */
function runForGraze(world, seconds, horizon) {
  const STEP = 1 / 60;
  for (let index = 0; index < seconds / STEP; index += 1) {
    const lane = autopilot(world.state, horizon);
    const events = world.step(STEP, lane, false);
    if (events & EVENT_GRAZE) return 'graze';
    if (events & EVENT_OVER) return 'over';
  }
  return world.state.lives === 0 ? 'over' : 'time';
}

/**
 * Set `world` to the named scene (cover, play, risk or gameover; any other name is the
 * title backdrop) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'cover') {
    runFor(world, COVER_SECONDS, HORIZON_GOOD);
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'play') {
    const died = runFor(world, PLAY_SECONDS, HORIZON_GOOD);
    if (died) {
      // A mid-action shot must never show zero sparks: retry a shorter run.
      world.reset();
      runFor(world, 16, HORIZON_GOOD);
    }
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'risk') {
    // A shorter look-ahead threads the teeth closely: stop on the first graze, so the
    // frame catches the near-miss and its +25 floater. If the pilot dies instead, fall
    // back to a clean mid-run frame so the shot never shows zero sparks in play.
    const outcome = runForGraze(world, RISK_LIMIT_SECONDS, HORIZON_RISK);
    if (outcome === 'over') {
      world.reset();
      runFor(world, PLAY_SECONDS, HORIZON_GOOD);
    }
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'gameover') {
    runFor(world, END_LIMIT_SECONDS, HORIZON_END);
    return { screen: SCREEN_OVER, best: Math.floor(world.state.score) };
  }
  for (let index = 0; index < 5 * 60; index += 1) world.step(1 / 60, 1, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

// Keep the lane-centre helper used by the renderer's tests reachable from this module.
export { laneCenter };
