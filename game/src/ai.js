// Aurora House — the Amber skip. It reads the house, generates candidate
// draws / guards / takeouts / freezes, simulates each through the real
// physics, scores the resulting position, and throws the best one with an
// execution error set by the difficulty level.
'use strict';
(function () {
  var C = AuroraCurling.CONFIG, S = C.sheet;
  var P = AuroraCurling.physics;

  // How good is this position for `team`? Counting stones dominate, then
  // shot rock proximity, guards in front, and opponent stones removed.
  function evaluatePosition(stones, team) {
    var opp = team === 'player' ? 'ai' : 'player';
    var result = P.scoreEnd(stones);
    var value = 0;
    if (result.team === team) value += 30 + result.points * 22;
    if (result.team === opp) value -= 30 + result.points * 22;
    stones.forEach(function (s) {
      if (s.out) return;
      var d = P.distanceToButton(s);
      if (P.inHouse(s)) value += (s.team === team ? 1 : -1) * Math.max(0, 9 - d * 1.3);
      else if (P.isGuard(s)) value += (s.team === team ? 1 : -1) * 4.5;
      else if (s.x > S.farHogX && s.x < S.backX) value += (s.team === team ? 1 : -1) * 1.2;
    });
    return value;
  }

  // Aim helper: find angle+speed that stops a stone near (tx, ty), by
  // iterating the simulator and correcting for curl break.
  function aimDraw(stones, team, tx, ty, curlDir) {
    var speed = P.speedToReach(tx, 0.4);
    var angle = Math.atan2(ty, tx - S.hackX);
    for (var k = 0; k < 3; k++) {
      var sim = P.simulateShot(stones, team, angle, speed, curlDir);
      var errY = sim.shooter.y - ty;
      var errX = sim.shooter.x - tx;
      angle -= errY / Math.max(20, tx - S.hackX);
      speed -= errX * 0.055;
      if (sim.hitSomething) break;
    }
    return { angle: angle, speed: speed, curlDir: curlDir };
  }

  function aimTakeout(stones, team, target, curlDir, extraWeight) {
    var speed = Math.max(C.weight.takeout - 1.2, P.speedToReach(target.x, extraWeight || 26));
    var angle = Math.atan2(target.y, target.x - S.hackX);
    for (var k = 0; k < 3; k++) {
      var sim = P.simulateShot(stones, team, angle, speed, curlDir);
      // Correct by where the shooter was when it reached the target line.
      var near = sim.path.reduce(function (best, p) {
        return Math.abs(p.x - target.x) < Math.abs(best.x - target.x) ? p : best;
      }, sim.path[0]);
      var errY = near.y - target.y;
      if (Math.abs(errY) < 0.05) break;
      angle -= errY / Math.max(20, target.x - S.hackX);
    }
    return { angle: angle, speed: speed, curlDir: curlDir };
  }

  function buildCandidates(stones, team, stonesLeft, hasHammer) {
    var opp = team === 'player' ? 'ai' : 'player';
    var inHouse = stones.filter(P.inHouse);
    var oppBest = inHouse.filter(function (s) { return s.team === opp; })
      .sort(function (a, b) { return P.distanceToButton(a) - P.distanceToButton(b); })[0];
    var ownBest = inHouse.filter(function (s) { return s.team === team; })
      .sort(function (a, b) { return P.distanceToButton(a) - P.distanceToButton(b); })[0];
    var cands = [];
    function add(kind, label, shot) { if (shot) cands.push({ kind: kind, label: label, shot: shot }); }

    // Draws: button, both sides of the four-foot, behind cover.
    [[S.houseX, 0], [S.houseX - 1.6, 1.4], [S.houseX - 1.6, -1.4],
     [S.houseX + 1.8, 1.2], [S.houseX + 1.8, -1.2], [S.houseX - 3.4, 0]].forEach(function (t) {
      add('draw', 'Draw to the button', aimDraw(stones, team, t[0], t[1], t[1] >= 0 ? 1 : -1));
      add('draw', 'Draw, other turn', aimDraw(stones, team, t[0], t[1], t[1] >= 0 ? -1 : 1));
    });
    // Guards: centre and corner, protecting the house.
    [[S.houseX - 13, 0], [S.houseX - 15, 2.2], [S.houseX - 15, -2.2], [S.houseX - 10.5, 0]].forEach(function (t) {
      add('guard', 'Centre guard', aimDraw(stones, team, t[0], t[1], t[1] >= 0 ? 1 : -1));
    });
    // Takeouts on the opponent's counting stones, hit-and-roll variants.
    inHouse.filter(function (s) { return s.team === opp; }).slice(0, 3).forEach(function (t) {
      add('takeout', 'Takeout', aimTakeout(stones, team, t, t.y >= 0 ? -1 : 1, 30));
      add('takeout', 'Hit and roll', aimTakeout(stones, team, t, t.y >= 0 ? 1 : -1, 18));
      add('takeout', 'Peel', aimTakeout(stones, team, t, 1, 44));
    });
    // Freeze onto our own shot rock, or onto theirs to bury it.
    if (ownBest) add('freeze', 'Freeze on our stone',
      aimDraw(stones, team, ownBest.x - 1.25, ownBest.y, ownBest.y >= 0 ? 1 : -1));
    if (oppBest && !ownBest) add('freeze', 'Freeze on theirs',
      aimDraw(stones, team, oppBest.x - 1.25, oppBest.y, oppBest.y >= 0 ? 1 : -1));
    // Late-end logic: without hammer and nothing to hit, blanking is fine;
    // with hammer on the last stone, only the draw matters.
    if (stonesLeft === 1 && hasHammer) {
      cands = cands.filter(function (c) { return c.kind === 'draw' || c.kind === 'freeze'; });
    }
    return cands;
  }

  // Choose and return {angle, speed, curlDir, label, kind} for the AI throw.
  function chooseShot(stones, team, stonesLeft, hasHammer, difficultyKey, throwNumber) {
    var diff = C.difficulties[difficultyKey] || C.difficulties.pro;
    var cands = buildCandidates(stones, team, stonesLeft, hasHammer);
    // Respect the free-guard zone early: don't plan to remove a protected
    // guard before the fifth stone of the end.
    var protectedGuards = throwNumber < 5
      ? stones.filter(function (s) { return s.team !== team && P.isGuard(s); }) : [];
    var scored = cands.map(function (c) {
      var sim = P.simulateShot(stones, team, c.shot.angle, c.shot.speed, c.shot.curlDir);
      var settled = P.cloneStones(sim.stones);
      var shooter = settled[settled.length - 1];
      P.settleDelivery(settled, shooter);
      var value = evaluatePosition(settled, team);
      protectedGuards.forEach(function (g) {
        var after = settled.filter(function (s) { return s.id === g.id; })[0];
        if (!after || after.out) value -= 60; // foul: guard would be restored
      });
      if (shooter.out) value -= 6;
      return { cand: c, value: value };
    }).sort(function (a, b) { return b.value - a.value; });

    var pool = scored.slice(0, Math.min(scored.length, Math.max(1, Math.round(diff.candidates / 14))));
    var pick = pool[Math.floor(Math.random() * Math.min(pool.length, difficultyKey === 'club' ? 3 : 1))];
    var shot = pick.cand.shot;
    // Execution error: gaussian-ish, scaled by difficulty.
    function noise(scale) { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5 * scale; }
    return {
      angle: shot.angle + noise(diff.angleError),
      speed: Math.max(C.weight.min, shot.speed + noise(diff.speedError)),
      curlDir: shot.curlDir,
      label: pick.cand.label, kind: pick.cand.kind
    };
  }

  AuroraCurling.ai = { chooseShot: chooseShot, evaluatePosition: evaluatePosition, aimDraw: aimDraw, aimTakeout: aimTakeout };
})();
