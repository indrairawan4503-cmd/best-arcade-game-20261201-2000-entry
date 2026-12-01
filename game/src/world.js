// The game's rules and state, with no drawing and no browser in it: the spark, its three
// lanes, the scrolling gates, wall teeth and ember chains, spawning, collisions, score,
// sparks (lives) and waves. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import {
  CONDUIT, DISTANCE_POINTS_PER_PX, EMBER, GATE, LANE_HEIGHT, LIVES, POOL_SIZE,
  SPAWN, SPEED, SPARK, TEETH, WAVE,
} from './config.js';

export const KIND_GATE = 0;
export const KIND_TEETH = 1;
export const KIND_EMBER = 2;

export const EVENT_HIT = 1;
export const EVENT_EMBER = 2;
export const EVENT_OVER = 4;
export const EVENT_GRAZE = 8;
export const EVENT_GATE = 16;
export const EVENT_WAVE = 32;

/** Y centre of a lane, in playfield coordinates. */
export function laneCenter(lane) {
  return CONDUIT.top + LANE_HEIGHT * (lane + 0.5);
}

function overlapsX(entity, x, radius) {
  return entity.x < x + radius && entity.x + entity.width > x - radius;
}

export function createWorld(random) {
  const spark = { lane: 1, y: laneCenter(1), invulnerable: 0 };
  const entities = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    entities.push({ active: false, kind: KIND_EMBER, x: 0, width: 0, lane: 0, gapLane: 0, passed: false, grazed: false });
  }
  const floaters = [];
  for (let index = 0; index < 4; index += 1) {
    floaters.push({ text: '', ttl: 0 });
  }
  const state = {
    spark, entities, floaters,
    score: 0, chain: 0, lives: LIVES, wave: 1, elapsed: 0,
    spawnTimer: 0.6, distance: 0, death: '', waveFlash: 0,
  };

  function reset() {
    spark.lane = 1;
    spark.y = laneCenter(1);
    spark.invulnerable = 0;
    for (const entity of entities) entity.active = false;
    for (const floater of floaters) floater.ttl = 0;
    state.score = 0;
    state.chain = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.spawnTimer = 0.7;
    state.distance = 0;
    state.death = '';
    state.waveFlash = 0;
  }

  function speed() {
    return Math.min(SPEED.max, SPEED.base + SPEED.perWave * (state.wave - 1));
  }

  function freeEntity() {
    for (let index = 0; index < entities.length; index += 1) {
      if (!entities[index].active) return entities[index];
    }
    return null;
  }

  function addFloater(text) {
    for (const floater of floaters) {
      if (floater.ttl <= 0) {
        floater.text = text;
        floater.ttl = 1.1;
        return;
      }
    }
    floaters[0].text = text;
    floaters[0].ttl = 1.1;
  }

  function spawnGate(x, gapLane) {
    const gate = freeEntity();
    if (gate === null) return;
    gate.active = true;
    gate.kind = KIND_GATE;
    gate.x = x;
    gate.width = GATE.width;
    gate.gapLane = gapLane;
    gate.passed = false;
  }

  function spawnTeeth(x, lane) {
    const teeth = freeEntity();
    if (teeth === null) return;
    teeth.active = true;
    teeth.kind = KIND_TEETH;
    teeth.x = x;
    teeth.width = TEETH.width;
    teeth.lane = lane;
    teeth.grazed = false;
    teeth.passed = false;
  }

  function spawnEmber(x, lane) {
    const ember = freeEntity();
    if (ember === null) return;
    ember.active = true;
    ember.kind = KIND_EMBER;
    ember.x = x;
    ember.width = EMBER.radius * 2;
    ember.lane = lane;
    ember.passed = false;
  }

  /** An ember chain: 3–6 orbs in one lane, edge lanes more likely (they pay double). */
  function spawnEmberChain(x) {
    const edge = random() < 0.42;
    const lane = edge ? (random() < 0.5 ? 0 : 2) : 1;
    const count = 3 + Math.floor(random() * 4);
    for (let index = 0; index < count; index += 1) {
      spawnEmber(x + index * 48, lane);
    }
  }

  function spawnPattern() {
    const x = 1320;
    const roll = random();
    const wave = state.wave;
    if (roll < 0.3) {
      // Gate, often with an ember chain threaded through its gap lane as a reward.
      const gap = Math.floor(random() * CONDUIT.lanes);
      spawnGate(x, gap);
      if (random() < 0.6) {
        const count = 3 + Math.floor(random() * 3);
        for (let index = 0; index < count; index += 1) {
          spawnEmber(x + 70 + index * 48, gap);
        }
      }
      if (wave >= WAVE.twinGateFrom && random() < 0.45) {
        let second = Math.floor(random() * CONDUIT.lanes);
        if (second === gap) second = (gap + 1) % CONDUIT.lanes;
        spawnGate(x + 170, second);
      }
    } else if (roll < 0.58) {
      // Teeth in one lane (two lanes from wave 2), never all three at once.
      const lane = Math.floor(random() * CONDUIT.lanes);
      spawnTeeth(x, lane);
      if (wave >= WAVE.doubleTeethFrom && random() < 0.35) {
        const other = (lane + 1 + Math.floor(random() * 2)) % CONDUIT.lanes;
        spawnTeeth(x + 90, other);
      }
    } else if (roll < 0.82) {
      spawnEmberChain(x);
    } else {
      // Teeth first, then an ember chain in the safe lane behind them.
      const lane = Math.floor(random() * CONDUIT.lanes);
      spawnTeeth(x, lane);
      const safe = (lane + 1 + Math.floor(random() * 2)) % CONDUIT.lanes;
      const count = 3 + Math.floor(random() * 3);
      for (let index = 0; index < count; index += 1) {
        spawnEmber(x + 130 + index * 48, safe);
      }
    }
  }

  function spawnInterval() {
    return Math.max(SPAWN.minInterval, SPAWN.interval * SPAWN.intervalScale ** (state.wave - 1));
  }

  function hit(reason) {
    state.lives -= 1;
    state.death = `${reason} — WAVE ${state.wave}`;
    state.chain = 0;
    spark.invulnerable = SPARK.invulnerable;
    // Clear the danger just ahead so the respawn is fair, never a second instant hit.
    for (const entity of entities) {
      if (entity.active && entity.kind !== KIND_EMBER && entity.x > SPARK.x - 40 && entity.x < SPARK.x + 340) {
        entity.active = false;
      }
    }
  }

  /**
   * One fixed step. `targetLane` is the lane the spark is steering to (0, 1 or 2). With
   * `harmless` set (the title screen's backdrop) things scroll but nothing touches the
   * spark and nothing scores.
   */
  function step(dt, targetLane, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wave = Math.min(WAVE.max, 1 + Math.floor(state.elapsed / WAVE.seconds));
    if (wave !== state.wave) {
      state.wave = wave;
      state.waveFlash = 1.6;
      events |= EVENT_WAVE;
    }
    if (state.waveFlash > 0) state.waveFlash = Math.max(0, state.waveFlash - dt);
    for (const floater of floaters) {
      if (floater.ttl > 0) floater.ttl = Math.max(0, floater.ttl - dt);
    }

    // The spark slides toward its lane fast enough to feel instant, same frame as the key.
    spark.lane = Math.max(0, Math.min(CONDUIT.lanes - 1, targetLane));
    const targetY = laneCenter(spark.lane);
    const dy = targetY - spark.y;
    const move = SPARK.laneSpeed * dt;
    spark.y += Math.abs(dy) <= move ? dy : Math.sign(dy) * move;
    if (spark.invulnerable > 0) spark.invulnerable = Math.max(0, spark.invulnerable - dt);

    const scroll = speed() * dt;
    if (!harmless) {
      state.distance += scroll;
      state.score += scroll * DISTANCE_POINTS_PER_PX;
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnPattern();
      state.spawnTimer += spawnInterval();
    }

    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      if (!entity.active) continue;
      entity.x -= scroll;
      if (entity.x < -140) {
        entity.active = false;
        continue;
      }
      if (harmless) continue;
      if (entity.kind === KIND_EMBER) {
        const ey = laneCenter(entity.lane);
        if (Math.abs(entity.x - SPARK.x) < SPARK.radius + EMBER.radius + 6 && Math.abs(ey - spark.y) < 42) {
          entity.active = false;
          state.chain += 1;
          const mult = Math.min(state.chain, EMBER.chainCap);
          const edge = entity.lane === 0 || entity.lane === CONDUIT.lanes - 1;
          const points = EMBER.points * (edge ? EMBER.edgeMultiplier : 1) * mult;
          state.score += points;
          if (edge) addFloater(`WALL-HUGGER x${EMBER.edgeMultiplier}  +${points}`);
          else if (mult > 1) addFloater(`CHAIN x${mult}  +${points}`);
          events |= EVENT_EMBER;
        } else if (entity.x + EMBER.radius < SPARK.x - SPARK.radius && !entity.passed) {
          entity.passed = true;
          state.chain = 0; // an ember that slips past uncollected breaks the chain
        }
        continue;
      }
      if (entity.kind === KIND_GATE) {
        if (!entity.passed && entity.x + entity.width < SPARK.x - SPARK.radius) {
          entity.passed = true;
          state.score += GATE.passPoints;
          addFloater(`GATE CLEAR  +${GATE.passPoints}`);
          events |= EVENT_GATE;
        }
        if (spark.invulnerable === 0 && overlapsX(entity, SPARK.x, SPARK.radius) && spark.lane !== entity.gapLane) {
          entity.active = false;
          hit('CLIPPED THE GATE');
          events |= EVENT_HIT;
          if (state.lives === 0) {
            events |= EVENT_OVER;
            break;
          }
        }
        continue;
      }
      // Teeth.
      if (!entity.grazed && entity.x + entity.width < SPARK.x - SPARK.radius) {
        entity.grazed = true;
        if (Math.abs(spark.lane - entity.lane) === 1) {
          state.score += TEETH.grazePoints;
          addFloater(`GRAZE  +${TEETH.grazePoints}`);
          events |= EVENT_GRAZE;
        }
      }
      if (spark.invulnerable === 0 && overlapsX(entity, SPARK.x, SPARK.radius) && spark.lane === entity.lane) {
        entity.active = false;
        hit('THE TEETH GOT YOU');
        events |= EVENT_HIT;
        if (state.lives === 0) {
          events |= EVENT_OVER;
          break;
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
