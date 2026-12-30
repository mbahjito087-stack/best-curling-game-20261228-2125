// Aurora House — Curling Club: match flow, input, sweeping, scoring.
// Crimson (you) vs Amber (AI skip), six ends, six stones each, hammer last.
'use strict';
(function () {
  var C = AuroraCurling.CONFIG, S = C.sheet;
  var P = AuroraCurling.physics, AI = AuroraCurling.ai;
  var R = AuroraCurling.render, AU = AuroraCurling.audio;

  var canvas = document.getElementById('rink');
  var ctx = canvas.getContext('2d');
  var wrap = document.getElementById('rink-wrap');
  var els = {
    endPill: document.getElementById('end-pill'),
    scoreboard: document.getElementById('scoreboard'),
    stonesLeft: document.getElementById('stones-left'),
    banner: document.getElementById('turn-banner'),
    message: document.getElementById('message'),
    weight: document.getElementById('weight'),
    weightReadout: document.getElementById('weight-readout'),
    throwBtn: document.getElementById('throw-btn'),
    sweepBtn: document.getElementById('sweep-btn'),
    sweepMeter: document.getElementById('sweep-meter'),
    curlLeft: document.getElementById('curl-left'),
    curlRight: document.getElementById('curl-right'),
    overlay: document.getElementById('overlay'),
    overlayCard: document.getElementById('overlay-card')
  };

  var state = {
    stones: [], phase: 'aim', turnTeam: 'player', deliveryStone: null,
    aim: { x: S.houseX, y: -1.1, angle: 0, speed: C.weight.draw, curlDir: 1 },
    previewPath: [], brushTrail: [], particles: [], callout: '',
    countingBadges: {}, showTitle: false, sweepActive: false,
    end: 1, hammer: 'ai', thrown: { player: 0, ai: 0 },
    endScores: { player: [], ai: [] }, totals: { player: 0, ai: 0 },
    difficulty: 'pro', paused: false, frozenScene: false,
    sweepPower: 100, sweepHeld: false, aiShotLabel: '', lastShotKind: 'draw'
  };
  var protectedSnapshot = [];
  var calloutTimer = 0;
  var sceneMode = new URLSearchParams(location.search).get('scene');

  function other(team) { return team === 'player' ? 'ai' : 'player'; }
  function teamName(team) { return C.teams[team].name; }
  function throwNumber() { return state.thrown.player + state.thrown.ai + 1; }
  function isPlayerTurn() { return state.turnTeam === 'player'; }

  function setMessage(html) { els.message.innerHTML = html; }

  // ---------------- scoreboard ----------------
  function renderScoreboard() {
    var endsShown = Math.max(C.endsInMatch, state.end, state.endScores.player.length);
    var html = '<tr><th></th>';
    for (var e = 1; e <= endsShown; e++) html += '<th>' + (e > C.endsInMatch ? 'X' + (e - C.endsInMatch) : e) + '</th>';
    html += '<th>TOTAL</th></tr>';
    ['player', 'ai'].forEach(function (team) {
      html += '<tr><td class="team"><span class="dot ' + (team === 'player' ? 'crimson' : 'amber') + '"></span>' +
        teamName(team) + (state.hammer === team ? ' <span class="hammer" title="Hammer — throws last">🔨</span>' : '') + '</td>';
      for (var i = 0; i < endsShown; i++) {
        var v = state.endScores[team][i];
        html += '<td>' + (v === undefined ? '·' : v) + '</td>';
      }
      html += '<td class="total">' + state.totals[team] + '</td></tr>';
    });
    els.scoreboard.innerHTML = html;
    els.endPill.innerHTML = state.end > C.endsInMatch
      ? 'EXTRA END <b>' + (state.end - C.endsInMatch) + '</b> — tied match'
      : 'END <b>' + state.end + '</b> / ' + C.endsInMatch;

    var pips = '';
    ['player', 'ai'].forEach(function (team) {
      pips += '<div class="row"><span>' + teamName(team) + '</span>';
      for (var i = 0; i < C.stonesPerTeam; i++) {
        pips += '<span class="pip ' + (team === 'player' ? 'crimson' : 'amber') +
          (i < state.thrown[team] ? ' spent' : '') + '"></span>';
      }
      pips += '</div>';
    });
    els.stonesLeft.innerHTML = pips;
  }

  function renderBanner() {
    if (state.phase === 'over') {
      els.banner.innerHTML = 'Match over<small>See the result card.</small>';
      els.banner.style.background = '#0d2b5c';
    } else if (state.phase === 'between') {
      els.banner.innerHTML = 'End ' + state.end + ' complete<small>Counting the house…</small>';
      els.banner.style.background = '#0d2b5c';
    } else if (isPlayerTurn()) {
      els.banner.innerHTML = (state.phase === 'running' ? 'Your stone is running!' : 'Your stone, skip') +
        '<small>' + (state.phase === 'running'
          ? 'Hold SPACE / mouse to sweep it home.'
          : 'Stone ' + (state.thrown.player + 1) + ' of 6 · ' +
            (state.hammer === 'player' ? 'you have the hammer 🔨' : 'Amber has the hammer')) + '</small>';
      els.banner.style.background = 'linear-gradient(180deg,#e02344,#a30d27)';
    } else {
      els.banner.innerHTML = 'Amber to throw' +
        '<small>' + (state.aiShotLabel ? 'Calling: ' + state.aiShotLabel : 'The Amber skip is reading the ice…') + '</small>';
      els.banner.style.background = 'linear-gradient(180deg,#f0aa1e,#b97a08)';
    }
    var canThrow = state.phase === 'aim' && isPlayerTurn() && !state.paused;
    els.throwBtn.disabled = !canThrow;
    els.sweepBtn.disabled = !(state.phase === 'running' && state.deliveryStone &&
      state.deliveryStone.team === 'player');
    document.querySelectorAll('#shot-calls button').forEach(function (b) { b.disabled = !canThrow; });
    els.weight.disabled = !canThrow;
  }

  function refreshHud() { renderScoreboard(); renderBanner(); }

  // ---------------- aiming ----------------
  function weightLabel(speed) {
    if (speed < 12.3) return 'Guard weight';
    if (speed < 14.6) return 'Draw weight';
    if (speed < 16.4) return 'Firm draw / hit-and-stick';
    if (speed < 19.4) return 'Takeout weight';
    return 'Peel weight — full send';
  }

  function updatePreview() {
    if (state.phase !== 'aim') { state.previewPath = []; return; }
    var sim = P.simulateShot(state.stones, state.turnTeam,
      state.aim.angle, state.aim.speed, state.aim.curlDir);
    state.previewPath = sim.path;
  }

  function syncAimControls() {
    els.weight.value = state.aim.speed;
    els.weightReadout.textContent = weightLabel(state.aim.speed) +
      ' · ' + state.aim.speed.toFixed(1);
    els.curlLeft.classList.toggle('active', state.aim.curlDir < 0);
    els.curlRight.classList.toggle('active', state.aim.curlDir > 0);
  }

  function setAimFromPoint(x, y) {
    state.aim.x = Math.max(28, Math.min(94, x));
    state.aim.y = Math.max(-7.2, Math.min(7.2, y));
    state.aim.angle = Math.atan2(state.aim.y, state.aim.x - S.hackX);
    updatePreview();
  }

  function setAimFromShot(shot, targetX, targetY) {
    state.aim.angle = shot.angle;
    state.aim.speed = Math.max(C.weight.min, Math.min(C.weight.max, shot.speed));
    state.aim.curlDir = shot.curlDir;
    state.aim.x = targetX;
    state.aim.y = Math.tan(shot.angle) * (targetX - S.hackX);
    if (targetY !== undefined && Math.abs(state.aim.y) > 7.2) state.aim.y = targetY;
    syncAimControls();
    updatePreview();
  }

  function bestStone(team, inHouseOnly) {
    return state.stones.filter(function (s) {
      return !s.out && s.team === team && (!inHouseOnly || P.inHouse(s));
    }).sort(function (a, b) { return P.distanceToButton(a) - P.distanceToButton(b); })[0];
  }

  // Shot-call presets: set broom + weight the way a skip would call it.
  function callShot(kind) {
    if (state.phase !== 'aim' || !isPlayerTurn()) return;
    state.lastShotKind = kind;
    var curl = state.aim.curlDir;
    if (kind === 'draw') {
      setAimFromShot(AI.aimDraw(state.stones, 'player', S.houseX, 0, curl), S.houseX, 0);
      setMessage('<b>Draw called.</b> Broom on the button — sweeping will carry it further and straighten the curl.');
    } else if (kind === 'guard') {
      setAimFromShot(AI.aimDraw(state.stones, 'player', S.houseX - 12.5, 0, curl), S.houseX - 12.5, 0);
      setMessage('<b>Guard called.</b> Park it in the free-guard zone — Amber cannot remove it before the 5th stone of the end.');
    } else if (kind === 'takeout') {
      var target = bestStone('ai', true) || bestStone('ai', false);
      if (target) {
        setAimFromShot(AI.aimTakeout(state.stones, 'player', target, curl, 30), target.x, target.y);
        setMessage('<b>Takeout called</b> on the Amber stone nearest the button. Hit it square — thin contact rolls you out.');
      } else {
        setAimFromShot({ angle: 0, speed: C.weight.takeout, curlDir: curl }, S.houseX, 0);
        setMessage('<b>Takeout weight</b> down the centre line. No Amber stone to hit yet — this will run through the house.');
      }
    } else if (kind === 'freeze') {
      var anchor = bestStone('player', true) || bestStone('ai', true);
      if (anchor) {
        setAimFromShot(AI.aimDraw(state.stones, 'player', anchor.x - 1.3, anchor.y, curl), anchor.x - 1.3, anchor.y);
        setMessage('<b>Freeze called.</b> Die right against the stone in the house — almost impossible to remove cleanly.');
      } else {
        setAimFromShot(AI.aimDraw(state.stones, 'player', S.houseX - 2.5, 0, curl), S.houseX - 2.5, 0);
        setMessage('<b>Freeze</b> needs a stone to freeze onto — drawing to the top of the house instead.');
      }
    }
    document.querySelectorAll('#shot-calls button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.shot === kind);
    });
  }

  // ---------------- delivery ----------------
  function throwStone(team, angle, speed, curlDir, label) {
    var stone = P.makeStone(team, S.hackX, 0);
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.curlDir = curlDir;
    stone.spin = curlDir * 1.5;
    stone.moving = true; stone.thrown = true;
    // Free-guard snapshot: opponent guards protected before stone 5.
    protectedSnapshot = throwNumber() < 5
      ? state.stones.filter(function (s) { return s.team !== team && P.isGuard(s); })
          .map(function (s) { return { id: s.id, x: s.x, y: s.y }; })
      : [];
    state.stones.push(stone);
    state.deliveryStone = stone;
    state.phase = 'running';
    state.brushTrail = [];
    state.sweepPower = 100;
    state.callout = label || '';
    calloutTimer = 0;
    AU.unlock(); AU.releaseWhoosh();
    refreshHud();
  }

  function playerThrow() {
    if (state.phase !== 'aim' || !isPlayerTurn() || state.paused) return;
    throwStone('player', state.aim.angle, state.aim.speed, state.aim.curlDir, '');
    setMessage('Stone away! <b>Hold SPACE or the mouse</b> to sweep — brooms carry it further and hold the line straighter.');
  }

  function scheduleAiTurn() {
    state.aiShotLabel = '';
    refreshHud();
    setTimeout(function () {
      if (state.phase !== 'aim' || isPlayerTurn() || state.frozenScene) return;
      if (state.paused) { scheduleAiTurn(); return; }
      var shot = AI.chooseShot(state.stones, 'ai',
        C.stonesPerTeam - state.thrown.ai, state.hammer === 'ai',
        state.difficulty, throwNumber());
      state.aiShotLabel = shot.label;
      state.lastShotKind = shot.kind;
      setAimFromShot(shot, S.houseX, 0);
      state.callout = 'Amber calls: ' + shot.label;
      refreshHud();
      setTimeout(function () {
        if (state.phase !== 'aim' || isPlayerTurn()) return;
        throwStone('ai', shot.angle, shot.speed, shot.curlDir, shot.label + '!');
      }, 950);
    }, 850);
  }

  function predictDeliveryStop() {
    var clone = P.cloneStones(state.stones);
    var idx = state.stones.indexOf(state.deliveryStone);
    var guard = 0;
    while (P.anyMoving(clone) && guard++ < 90 * 40) P.stepStones(clone, 1 / 90, null);
    return clone[idx];
  }

  function updateCallout() {
    var stone = state.deliveryStone;
    if (!stone || stone.out) { state.callout = ''; return; }
    var stop = predictDeliveryStop();
    if (!stop) return;
    if (stone.team === 'ai') {
      state.callout = state.aiShotLabel ? state.aiShotLabel + '!' : '';
      return;
    }
    if (stop.x < S.farHogX && !stone.touched) state.callout = 'Hogging — sweep! 🧹';
    else if (state.lastShotKind === 'takeout') state.callout = stone.touched ? 'Contact!' : 'On line…';
    else if (stop.x < S.houseX - 4.5) state.callout = 'Hard! Sweep! 🧹';
    else if (stop.x > S.houseX + 4.5) state.callout = 'Leave it — it\'s heavy!';
    else state.callout = 'Line\'s good — easy…';
  }

  function spawnSparks(x, y, impact) {
    for (var i = 0; i < Math.min(16, 4 + impact * 2); i++) {
      var a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3;
      state.particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.7 + Math.random() * 0.5, r: 1.6 + Math.random() * 1.8, color: '#ffffff' });
    }
  }

  function stepRunning(dt) {
    var stone = state.deliveryStone;
    // Who is sweeping? The player by holding; Amber's sweepers judge weight.
    var sweeping = false;
    if (stone && !stone.out && stone.moving) {
      if (stone.team === 'player') {
        sweeping = state.sweepHeld && state.sweepPower > 1;
        state.sweepPower = Math.max(0, Math.min(100, state.sweepPower +
          (sweeping ? -C.sweep.powerDrain : C.sweep.powerRegen) * dt));
      } else {
        var sp = P.speedOf(stone);
        sweeping = (state.lastShotKind === 'draw' || state.lastShotKind === 'guard' ||
          state.lastShotKind === 'freeze') && sp < 8.5 && stone.x < S.houseX - 5 && !stone.touched;
      }
    }
    state.sweepActive = sweeping;
    els.sweepMeter.style.width = state.sweepPower + '%';

    var sub = 3, events = [];
    for (var i = 0; i < sub; i++) {
      events = events.concat(P.stepStones(state.stones, dt / sub,
        sweeping ? { active: true, team: stone.team } : null));
    }
    events.forEach(function (ev) {
      AU.stoneClick(ev.impact);
      spawnSparks(ev.x, ev.y, ev.impact);
    });
    if (stone && sweeping && !stone.out) {
      var last = state.brushTrail[state.brushTrail.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.55) {
        state.brushTrail.push({ x: stone.x, y: stone.y });
      }
    }
    AU.setRumble(stone && stone.moving ? P.speedOf(stone) : 0);
    AU.setSwish(sweeping);
    calloutTimer += dt;
    if (calloutTimer > 0.45) { calloutTimer = 0; updateCallout(); }

    if (!P.anyMoving(state.stones)) finishDelivery();
  }

  function finishDelivery() {
    var stone = state.deliveryStone;
    var team = stone.team;
    var notes = P.settleDelivery(state.stones, stone);
    // Free-guard rule: a protected guard removed early is restored.
    var foul = false;
    protectedSnapshot.forEach(function (snap) {
      var guardStone = state.stones.filter(function (s) { return s.id === snap.id; })[0];
      if (guardStone && guardStone.out) {
        guardStone.out = false; guardStone.x = snap.x; guardStone.y = snap.y;
        guardStone.vx = 0; guardStone.vy = 0; foul = true;
      }
    });
    protectedSnapshot = [];
    state.thrown[team]++;
    state.sweepActive = false;
    AU.setRumble(0); AU.setSwish(false);

    var result = P.scoreEnd(state.stones);
    var standing = result.team
      ? teamName(result.team) + ' counting ' + result.points + ' right now.'
      : 'House is empty — nobody counting.';
    if (foul) {
      setMessage('⚠️ <b>Free-guard foul:</b> that guard was protected before the 5th stone, so it goes back. ' + standing);
    } else if (notes.length) {
      setMessage('Stone removed (' + notes[0] + '). ' + standing);
    } else if (team === 'player') {
      setMessage('Stone at rest. ' + standing);
    } else {
      setMessage('Amber\'s ' + (state.aiShotLabel || 'shot').toLowerCase() + ' is done. ' + standing);
    }
    state.callout = '';

    if (state.thrown.player >= C.stonesPerTeam && state.thrown.ai >= C.stonesPerTeam) {
      finishEnd();
      return;
    }
    state.turnTeam = other(team);
    state.phase = 'aim';
    state.deliveryStone = null;
    if (isPlayerTurn()) {
      callShot(state.lastShotKind === 'takeout' ? 'takeout' : 'draw');
    } else {
      updatePreview();
      scheduleAiTurn();
    }
    refreshHud();
  }

  // ---------------- end & match ----------------
  function finishEnd() {
    state.phase = 'between';
    state.deliveryStone = null;
    var result = P.scoreEnd(state.stones);
    state.countingBadges = {};
    result.counting.forEach(function (s, i) { state.countingBadges[s.id] = i + 1; });
    state.endScores.player[state.end - 1] = result.team === 'player' ? result.points : 0;
    state.endScores.ai[state.end - 1] = result.team === 'ai' ? result.points : 0;
    if (result.team) state.totals[result.team] += result.points;
    var steal = result.team && result.team !== state.hammer;
    var nextHammer = result.team ? other(result.team) : state.hammer;
    AU.scoreChime();
    refreshHud();

    var title, body;
    if (!result.team) {
      title = 'Blank end';
      body = 'No stone touched the house. ' + teamName(state.hammer) +
        ' keeps the hammer 🔨 for the next end — blanking with hammer is a classic pro move.';
    } else {
      title = teamName(result.team) + ' counts ' + result.points + (steal ? ' — a steal!' : '');
      body = (steal
        ? 'Scoring without the hammer: that is a <b>steal</b>, and it stings. '
        : 'The hammer did its job. ') +
        'Numbered stones are the counters. ' + teamName(nextHammer) +
        ' takes the hammer 🔨 next end.';
    }
    var matchDone = state.end >= C.endsInMatch && state.totals.player !== state.totals.ai;
    var tied = state.end >= C.endsInMatch && state.totals.player === state.totals.ai;
    showOverlay('<h2>' + title + '</h2>' +
      '<div class="big-score"><span style="color:#ff5a6e">' + state.totals.player +
      '</span> — <span style="color:#ffd25e">' + state.totals.ai + '</span></div>' +
      '<p>' + body + '</p>' +
      (tied ? '<p><b>Tied match!</b> One extra end decides it.</p>' : '') +
      '<button id="overlay-next">' + (matchDone ? 'See final result' : tied ? 'Play the extra end' : 'Next end →') + '</button>');
    state.hammer = nextHammer;
    document.getElementById('overlay-next').addEventListener('click', function () {
      hideOverlay();
      if (matchDone) finishMatch();
      else { state.end++; startEnd(); }
    });
  }

  function finishMatch() {
    state.phase = 'over';
    var won = state.totals.player > state.totals.ai;
    if (won) AU.winChime();
    showOverlay('<h2>' + (won ? '🏆 Crimson takes the match!' : 'Amber takes the match') + '</h2>' +
      '<div class="big-score"><span style="color:#ff5a6e">' + state.totals.player +
      '</span> — <span style="color:#ffd25e">' + state.totals.ai + '</span></div>' +
      '<p>' + (won
        ? 'Six ends, hammer managed, house owned. The Aurora House trophy stays with the skip.'
        : 'The Amber skip read the ice a touch better today. Run it back — rematch is free.') + '</p>' +
      '<button id="overlay-rematch">↺ Rematch</button>');
    document.getElementById('overlay-rematch').addEventListener('click', function () {
      hideOverlay(); resetMatch();
    });
    refreshHud();
  }

  function startEnd() {
    state.stones = [];
    state.thrown = { player: 0, ai: 0 };
    state.countingBadges = {};
    state.brushTrail = [];
    state.particles = [];
    state.callout = '';
    state.turnTeam = other(state.hammer);
    state.phase = 'aim';
    state.deliveryStone = null;
    setMessage('<b>End ' + state.end + '.</b> ' + teamName(state.hammer) +
      ' has the hammer 🔨 and throws last. ' +
      (isPlayerTurn() ? 'You open — a centre guard is a fine first call.' : 'Amber opens the end.'));
    if (isPlayerTurn()) callShot('draw'); else { updatePreview(); scheduleAiTurn(); }
    refreshHud();
  }

  function resetMatch() {
    state.end = 1;
    state.hammer = 'ai';
    state.endScores = { player: [], ai: [] };
    state.totals = { player: 0, ai: 0 };
    state.showTitle = false;
    startEnd();
  }

  // ---------------- overlays ----------------
  function showOverlay(html) {
    els.overlayCard.innerHTML = html;
    els.overlay.classList.add('open');
  }
  function hideOverlay() { els.overlay.classList.remove('open'); }

  function showHelp() {
    showOverlay('<h2>How to play</h2><ul>' +
      '<li><b>Goal:</b> after 6 ends, outscore Amber. Six stones each per end; the <b>hammer 🔨</b> throws last.</li>' +
      '<li><b>Aim:</b> mouse moves the skip\'s broom, wheel sets weight, <b>Q/E</b> picks curl. The dotted line previews the break.</li>' +
      '<li><b>Throw:</b> Space or the THROW button. Then <b>hold Space / mouse</b> to sweep — brooms carry the stone further and straighten it. Watch the sweep-power meter.</li>' +
      '<li><b>Scoring:</b> only the team closest to the button scores — one point per stone closer than Amber\'s best. Stones must touch the house.</li>' +
      '<li><b>Hammer:</b> the team that did <i>not</i> score gets hammer next end. Blank end: hammer stays. Scoring without hammer is a <b>steal</b>.</li>' +
      '<li><b>Hog line:</b> a thrown stone that stops short of the far hog line untouched is removed. Past the back line or out the side: also gone.</li>' +
      '<li><b>Free-guard zone:</b> guards between hog line and tee cannot be removed by the opponent before the 5th stone of the end — they are restored (simplified club rule).</li>' +
      '</ul><button id="overlay-close">Back to the ice</button>');
    document.getElementById('overlay-close').addEventListener('click', hideOverlay);
  }

  // ---------------- input ----------------
  var layoutCache = R.layout(960, 640);
  function canvasPoint(ev) {
    var rect = canvas.getBoundingClientRect();
    return { x: (ev.clientX - rect.left) * (canvas.width / rect.width) / (canvas.width / rect.width),
             px: ev.clientX - rect.left, py: ev.clientY - rect.top,
             w: rect.width, h: rect.height };
  }
  canvas.addEventListener('mousemove', function (ev) {
    if (state.phase !== 'aim' || !isPlayerTurn()) return;
    var pt = canvasPoint(ev);
    var world = R.toWorld(R.layout(pt.w, pt.h), pt.px, pt.py);
    setAimFromPoint(world.x, world.y);
  });
  canvas.addEventListener('wheel', function (ev) {
    if (state.phase !== 'aim' || !isPlayerTurn()) return;
    ev.preventDefault();
    state.aim.speed = Math.max(C.weight.min, Math.min(C.weight.max,
      state.aim.speed + (ev.deltaY < 0 ? 0.18 : -0.18)));
    syncAimControls(); updatePreview();
  }, { passive: false });
  canvas.addEventListener('pointerdown', function () {
    AU.unlock();
    if (state.phase === 'running') state.sweepHeld = true;
  });
  window.addEventListener('pointerup', function () { state.sweepHeld = false; });

  els.weight.addEventListener('input', function () {
    state.aim.speed = parseFloat(els.weight.value);
    syncAimControls(); updatePreview();
  });
  els.curlLeft.addEventListener('click', function () { state.aim.curlDir = -1; syncAimControls(); updatePreview(); });
  els.curlRight.addEventListener('click', function () { state.aim.curlDir = 1; syncAimControls(); updatePreview(); });
  els.throwBtn.addEventListener('click', playerThrow);
  els.sweepBtn.addEventListener('pointerdown', function () { state.sweepHeld = true; });
  els.sweepBtn.addEventListener('pointerup', function () { state.sweepHeld = false; });
  els.sweepBtn.addEventListener('pointerleave', function () { state.sweepHeld = false; });
  document.querySelectorAll('#shot-calls button').forEach(function (b) {
    b.addEventListener('click', function () { AU.unlock(); callShot(b.dataset.shot); });
  });
  document.querySelectorAll('#difficulty button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.difficulty = b.dataset.diff;
      document.querySelectorAll('#difficulty button').forEach(function (x) {
        x.classList.toggle('active', x === b);
      });
      setMessage('Amber skip set to <b>' + C.difficulties[state.difficulty].label + '</b>.');
    });
  });
  document.getElementById('help-btn').addEventListener('click', showHelp);
  document.getElementById('restart-btn').addEventListener('click', function () { hideOverlay(); resetMatch(); });
  var pauseBtn = document.getElementById('pause-btn');
  function togglePause() {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? '▶ Resume' : '⏸ Pause';
    if (state.paused) setMessage('Paused. The ice waits.');
    refreshHud();
  }
  pauseBtn.addEventListener('click', togglePause);
  var muteBtn = document.getElementById('mute-btn');
  muteBtn.addEventListener('click', function () {
    muteBtn.textContent = AU.toggleMute() ? '🔇 Muted' : '🔊 Sound';
  });

  window.addEventListener('keydown', function (ev) {
    var key = ev.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      ev.preventDefault(); AU.unlock();
      if (state.phase === 'aim' && isPlayerTurn() && !ev.repeat) playerThrow();
      state.sweepHeld = true;
    } else if (key === 'q') { state.aim.curlDir = -1; syncAimControls(); updatePreview(); }
    else if (key === 'e') { state.aim.curlDir = 1; syncAimControls(); updatePreview(); }
    else if (key === 'arrowleft') { ev.preventDefault(); setAimFromPoint(state.aim.x, state.aim.y - 0.35); }
    else if (key === 'arrowright') { ev.preventDefault(); setAimFromPoint(state.aim.x, state.aim.y + 0.35); }
    else if (key === 'arrowup') {
      ev.preventDefault();
      state.aim.speed = Math.min(C.weight.max, state.aim.speed + 0.15);
      syncAimControls(); updatePreview();
    } else if (key === 'arrowdown') {
      ev.preventDefault();
      state.aim.speed = Math.max(C.weight.min, state.aim.speed - 0.15);
      syncAimControls(); updatePreview();
    } else if (key === 'h') showHelp();
    else if (key === 'p') togglePause();
  });
  window.addEventListener('keyup', function (ev) {
    if (ev.key === ' ' || ev.key === 'Enter') state.sweepHeld = false;
  });

  // ---------------- demo scenes (real state, for screenshots) ----------------
  function placeStone(team, x, y, angle) {
    var s = P.makeStone(team, x, y);
    s.angle = angle || 0.6;
    state.stones.push(s);
    return s;
  }
  function demoBrushTrail(toX, toY) {
    var pts = [];
    for (var i = 0; i <= 26; i++) {
      var t = i / 26;
      pts.push({ x: 58 + (toX - 58) * t, y: -1.9 + (toY + 1.9) * t + Math.sin(t * 2.4) * 0.4 });
    }
    return pts;
  }
  function setupScene(name) {
    state.end = 4;
    state.hammer = 'player';
    state.endScores = { player: [2, 0, 1], ai: [0, 1, 0] };
    state.totals = { player: 3, ai: 1 };
    state.thrown = { player: 4, ai: 4 };
    state.turnTeam = 'player';
    state.phase = 'aim';
    placeStone('player', 70.5, 1.7, 0.4);          // centre guard
    placeStone('ai', 74.2, -2.7, 2.1);             // corner guard
    placeStone('ai', 79.6, 3.1, 1.2);
    placeStone('player', 81.0, -2.3, 2.8);
    placeStone('ai', 86.6, 2.1, 0.9);
    var shotRock = placeStone('player', 82.6, 1.15, 1.9); // shot rock
    state.brushTrail = demoBrushTrail(82.6, 0.4);
    state.callout = 'Crimson counting 2 — hammer in hand 🔨';
    if (name === 'cover') {
      state.showTitle = true;
      callShot('draw');
      state.callout = 'Draw to the button!';
    } else if (name === 'aim') {
      callShot('draw');
      state.callout = 'Skip\'s broom is down — draw weight';
      setMessage('<b>End 4, your stone.</b> Crimson counting 2 with hammer 🔨 in hand. Dotted line shows the curl — hold Space after release to sweep it home.');
    } else if (name === 'sweep') {
      state.frozenScene = true;
      state.phase = 'running';
      var running = placeStone('player', 75.2, -0.9, 1.1);
      running.moving = true; running.vx = 6.5; running.curlDir = 1;
      state.deliveryStone = running;
      state.sweepActive = true;
      state.sweepPower = 68;
      els.sweepMeter.style.width = '68%';
      state.brushTrail = demoBrushTrail(75.0, -0.95);
      state.callout = 'Hard! Sweep! 🧹';
      for (var i = 0; i < 22; i++) {
        state.particles.push({ x: 76.2 + Math.random() * 2.4, y: -0.9 + (Math.random() - 0.5) * 2.6,
          vx: 0, vy: 0, life: 0.55 + Math.random() * 0.45, r: 1.8 + Math.random() * 2, color: '#ffffff' });
      }
      setMessage('<b>Sweeping!</b> Brooms polish the ice ahead of the stone — it carries further and the curl straightens. Release to let it break.');
    } else if (name === 'score') {
      state.phase = 'between';
      state.endScores = { player: [2, 0, 1, 2], ai: [0, 1, 0, 0] };
      state.totals = { player: 5, ai: 1 };
      state.thrown = { player: 6, ai: 6 };
      state.hammer = 'ai'; // hammer passes to the team that did not score
      var result = P.scoreEnd(state.stones);
      result.counting.forEach(function (s, i) { state.countingBadges[s.id] = i + 1; });
      state.callout = 'Crimson counts 2! 🎉';
      els.overlay.style.justifyContent = 'flex-start';
      showOverlay('<h2>Crimson counts 2</h2>' +
        '<div class="big-score"><span style="color:#ff5a6e">5</span> — <span style="color:#ffd25e">1</span></div>' +
        '<p>Numbered stones are the counters — both closer than Amber\'s best. ' +
        'Amber takes the hammer 🔨 into end 5.</p>' +
        '<button id="overlay-next">Next end →</button>');
      document.getElementById('overlay-next').addEventListener('click', function () {
        hideOverlay(); els.overlay.style.justifyContent = ''; state.end = 5; state.hammer = 'ai'; startEnd();
      });
      setMessage('<b>End 4 counted.</b> Crimson 5 — 1 Amber. Two ends to play, Amber has hammer.');
    }
    if (name !== 'sweep' && name !== 'score') { /* aim scenes keep preview */ }
    refreshHud();
    syncAimControls();
  }

  // ---------------- main loop ----------------
  function resizeCanvas() {
    var rect = wrap.getBoundingClientRect();
    var dpr = Math.min(1.6, window.devicePixelRatio || 1);
    canvas.width = Math.max(320, Math.round(rect.width * dpr));
    canvas.height = Math.max(240, Math.round(rect.height * dpr));
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  var lastTime = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (!state.paused && !state.frozenScene && state.phase === 'running') stepRunning(dt);
    state.particles = state.particles.filter(function (p) {
      if (!state.frozenScene) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4; }
      return p.life > 0;
    });
    var rect = wrap.getBoundingClientRect();
    var dpr = canvas.width / Math.max(1, rect.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutCache = R.draw(ctx, rect.width, rect.height, state, now / 1000);
    requestAnimationFrame(frame);
  }

  if (sceneMode && ['cover', 'aim', 'sweep', 'score'].indexOf(sceneMode) >= 0) {
    setupScene(sceneMode);
  } else {
    resetMatch();
  }
  syncAimControls();
  requestAnimationFrame(frame);
})();
