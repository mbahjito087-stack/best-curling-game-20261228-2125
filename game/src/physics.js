// Aurora House — stone physics: friction, curl, collisions, line rules.
// Pure functions over plain stone objects so the AI can simulate shots
// through exactly the same code the live game uses.
'use strict';
(function () {
  var C = AuroraCurling.CONFIG;
  var S = C.sheet;

  function makeStone(team, x, y) {
    return {
      team: team, x: x, y: y, vx: 0, vy: 0,
      angle: Math.random() * Math.PI * 2, spin: 0,
      curlDir: 0, moving: false, touched: false, thrown: false,
      out: false, id: Math.random().toString(36).slice(2, 9)
    };
  }

  function cloneStones(stones) {
    return stones.map(function (s) {
      return { team: s.team, x: s.x, y: s.y, vx: s.vx, vy: s.vy, angle: s.angle,
               spin: s.spin, curlDir: s.curlDir, moving: s.moving,
               touched: s.touched, thrown: s.thrown, out: s.out, id: s.id };
    });
  }

  function speedOf(s) { return Math.hypot(s.vx, s.vy); }

  // Advance every stone by dt seconds. sweep = {active, team} applies the
  // brooms to that team's moving stones: less friction, straighter line.
  // Returns collision events [{a, b, impact}] for sound/particles.
  function stepStones(stones, dt, sweep) {
    var events = [];
    var i, s, sp;
    for (i = 0; i < stones.length; i++) {
      s = stones[i];
      if (s.out || !s.moving) continue;
      sp = speedOf(s);
      if (sp < 0.045) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      var swept = sweep && sweep.active && s.team === sweep.team;
      var decel = C.frictionDecel * (swept ? C.sweep.frictionFactor : 1);
      // Curl: lateral acceleration perpendicular to travel, stronger as the
      // stone slows (the classic late break). Sweeping straightens it.
      if (s.curlDir !== 0 && sp > 0.3) {
        var lat = C.curlStrength * (3.2 / (sp + 2.4)) * (swept ? C.sweep.curlFactor : 1);
        var px = -s.vy / sp, py = s.vx / sp; // left-hand perpendicular
        s.vx += px * lat * s.curlDir * dt;
        s.vy += py * lat * s.curlDir * dt;
      }
      var newSp = Math.max(0, sp - decel * dt);
      if (newSp === 0) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      var scale = newSp / sp;
      s.vx *= scale; s.vy *= scale;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle += s.spin * dt * Math.min(1, sp / 6);
      // Out of play: side boards, or fully past the back line.
      if (Math.abs(s.y) > S.halfWidth + 0.4 || s.x - C.stoneRadius > S.backX + 1.6 || s.x < -2) {
        s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
      }
    }
    // Elastic stone-stone collisions (equal mass, exchange normal velocity).
    for (i = 0; i < stones.length; i++) {
      for (var j = i + 1; j < stones.length; j++) {
        var a = stones[i], b = stones[j];
        if (a.out || b.out) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var minDist = C.stoneRadius * 2;
        var d2 = dx * dx + dy * dy;
        if (d2 >= minDist * minDist || d2 === 0) continue;
        var d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        var overlap = (minDist - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        var rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        var impulse = rel * (1 + C.restitution) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = speedOf(a) > 0.045;
        b.moving = speedOf(b) > 0.045;
        a.touched = true; b.touched = true;
        // A struck stone picks up a whisper of the shooter's curl.
        if (b.curlDir === 0) b.curlDir = a.curlDir;
        if (a.curlDir === 0) a.curlDir = b.curlDir;
        events.push({ a: a, b: b, impact: rel, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
    return events;
  }

  function anyMoving(stones) {
    return stones.some(function (s) { return s.moving && !s.out; });
  }

  // Simulate a delivery to rest. Used for the aim preview and the AI.
  function simulateShot(stones, team, angle, speed, curlDir, sweepTeam) {
    var sim = cloneStones(stones);
    var shooter = makeStone(team, S.hackX, 0);
    shooter.vx = Math.cos(angle) * speed;
    shooter.vy = Math.sin(angle) * speed;
    shooter.curlDir = curlDir;
    shooter.spin = curlDir * 1.4;
    shooter.moving = true; shooter.thrown = true;
    sim.push(shooter);
    var path = [{ x: shooter.x, y: shooter.y }];
    var dt = 1 / 90, guard = 0, hitSomething = false;
    while (anyMoving(sim) && guard < 90 * 40) {
      var ev = stepStones(sim, dt, sweepTeam ? { active: true, team: sweepTeam } : null);
      if (ev.length) hitSomething = true;
      if (guard % 9 === 0 && !shooter.out) path.push({ x: shooter.x, y: shooter.y });
      guard++;
    }
    path.push({ x: shooter.x, y: shooter.y });
    return { stones: sim, shooter: shooter, path: path, hitSomething: hitSomething };
  }

  function distanceToButton(s) { return Math.hypot(s.x - S.houseX, s.y - S.houseY); }
  function inHouse(s) { return !s.out && distanceToButton(s) <= S.houseRadius + C.stoneRadius; }
  function isGuard(s) {
    return !s.out && s.x > S.farHogX && s.x < S.teeX && !inHouse(s);
  }

  // Official counting: only the team with the closest stone scores, one
  // point per stone closer than the opponent's best. Must touch the house.
  function scoreEnd(stones) {
    var live = stones.filter(inHouse).sort(function (a, b) {
      return distanceToButton(a) - distanceToButton(b);
    });
    if (!live.length) return { team: null, points: 0, counting: [] };
    var winner = live[0].team;
    var oppBest = Infinity;
    live.forEach(function (s) {
      if (s.team !== winner) oppBest = Math.min(oppBest, distanceToButton(s));
    });
    var counting = live.filter(function (s) {
      return s.team === winner && distanceToButton(s) < oppBest;
    });
    return { team: winner, points: counting.length, counting: counting };
  }

  // Settle a finished delivery: hog-line and back-line removals.
  // Returns human-readable notes about stones removed.
  function settleDelivery(stones, shooter) {
    var notes = [];
    stones.forEach(function (s) {
      if (s.out) return;
      if (s.x - C.stoneRadius > S.backX) { s.out = true; notes.push('past the back line'); }
      else if (Math.abs(s.y) > S.halfWidth) { s.out = true; notes.push('out the side'); }
    });
    if (shooter && !shooter.out && !shooter.touched && shooter.x < S.farHogX) {
      shooter.out = true;
      notes.push('hogged — never crossed the far hog line');
    }
    return notes;
  }

  // Speed needed to stop near targetX on clean ice (draw weight helper).
  function speedToReach(targetX, extra) {
    var dist = Math.max(1, targetX - S.hackX) + (extra || 0);
    return Math.sqrt(2 * C.frictionDecel * dist);
  }

  AuroraCurling.physics = {
    makeStone: makeStone, cloneStones: cloneStones, stepStones: stepStones,
    anyMoving: anyMoving, simulateShot: simulateShot, distanceToButton: distanceToButton,
    inHouse: inHouse, isGuard: isGuard, scoreEnd: scoreEnd,
    settleDelivery: settleDelivery, speedToReach: speedToReach, speedOf: speedOf
  };
})();
