// Aurora House — canvas renderer. Broadcast-style top-down sheet: hack on
// the left, house on the right, crowd and aurora banners around the ice.
'use strict';
(function () {
  var C = AuroraCurling.CONFIG, S = C.sheet;
  var P = AuroraCurling.physics;
  var Y_RANGE = 9.6; // world y shown, boards at +/- sheet.halfWidth

  // Deterministic pseudo-random for ice texture (stable between frames).
  function seeded(seed) {
    var t = seed;
    return function () { t = (t * 16807) % 2147483647; return (t - 1) / 2147483646; };
  }
  var rng = seeded(20261228);
  var pebble = [], scratches = [], crowd = [], stars = [];
  for (var i = 0; i < 900; i++) pebble.push({ x: rng() * 96, y: (rng() * 2 - 1) * 7.4, r: 0.5 + rng() * 1.3, a: 0.05 + rng() * 0.13 });
  for (i = 0; i < 130; i++) scratches.push({ x: rng() * 96, y: (rng() * 2 - 1) * 7.2, len: 1.5 + rng() * 6, ang: (rng() - 0.5) * 0.35, a: 0.05 + rng() * 0.1 });
  for (i = 0; i < 520; i++) crowd.push({ x: rng(), y: rng(), hue: Math.floor(rng() * 360), r: 2.2 + rng() * 2.4 });
  for (i = 0; i < 90; i++) stars.push({ x: rng(), y: rng(), r: 0.6 + rng() * 1.5, a: 0.3 + rng() * 0.7 });

  function layout(w, h) {
    var sheet = { x: 22, y: h * 0.235, w: w - 44, h: h * 0.53 };
    return { w: w, h: h, sheet: sheet, sx: sheet.w / 96, sy: sheet.h / (Y_RANGE * 2) };
  }
  function toScreen(L, x, y) {
    return { x: L.sheet.x + x * L.sx, y: L.sheet.y + (y + Y_RANGE) * L.sy };
  }
  function toWorld(L, px, py) {
    return { x: (px - L.sheet.x) / L.sx, y: (py - L.sheet.y) / L.sy - Y_RANGE };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawArena(ctx, L, time) {
    var w = L.w, h = L.h;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1633'); bg.addColorStop(0.45, '#12244d'); bg.addColorStop(1, '#081126');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // Aurora ribbons over the far stand.
    for (var band = 0; band < 3; band++) {
      ctx.beginPath();
      var baseY = 16 + band * 17;
      for (var x = 0; x <= w; x += 14) {
        var y = baseY + Math.sin(x * 0.008 + time * 0.35 + band * 1.7) * 11 + Math.sin(x * 0.021 - time * 0.2) * 5;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ['rgba(64,255,170,0.34)', 'rgba(80,200,255,0.26)', 'rgba(190,120,255,0.2)'][band];
      ctx.lineWidth = 13 - band * 3; ctx.lineCap = 'round'; ctx.stroke();
    }
    stars.forEach(function (s) {
      ctx.fillStyle = 'rgba(255,255,255,' + (s.a * 0.75) + ')';
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h * 0.17, s.r, 0, 7); ctx.fill();
    });
    drawStand(ctx, L, 0, L.sheet.y - 14, time, true);
    drawStand(ctx, L, L.sheet.y + L.sheet.h + 14, h, time, false);
  }

  function drawStand(ctx, L, y0, y1, time, isTop) {
    var hgt = y1 - y0;
    if (hgt < 26) return;
    ctx.fillStyle = isTop ? 'rgba(16,30,64,0.88)' : 'rgba(13,25,55,0.92)';
    ctx.fillRect(0, y0, L.w, hgt);
    crowd.forEach(function (p, idx) {
      if ((idx % 2 === 0) !== isTop) return;
      var bob = Math.sin(time * 2.2 + idx * 1.37) * 1.1;
      ctx.fillStyle = 'hsla(' + p.hue + ',38%,' + (36 + (idx % 5) * 5) + '%,0.6)';
      ctx.beginPath();
      ctx.arc(p.x * L.w, y0 + 8 + p.y * Math.max(8, hgt - 34) + bob, p.r, 0, 7);
      ctx.fill();
    });
    // Banner strip along the boards.
    var by = isTop ? y1 - 21 : y0 + 3;
    ctx.fillStyle = '#0d2b5c'; ctx.fillRect(0, by, L.w, 19);
    ctx.font = '700 12px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    var words = isTop
      ? ['AURORA HOUSE', 'CURLING CLUB', 'EST. 2026', 'SWEEP HARD', 'AURORA HOUSE', 'CURLING CLUB']
      : ['CRIMSON vs AMBER', 'SIX ENDS', 'HAMMER LAST', 'CRIMSON vs AMBER', 'SIX ENDS', 'HAMMER LAST'];
    words.forEach(function (word, i) {
      ctx.fillStyle = i % 2 ? '#ffd25e' : '#bfe3ff';
      ctx.fillText(word, 26 + i * (L.w / words.length), by + 10);
    });
  }

  function drawIce(ctx, L) {
    var sh = L.sheet;
    // Boards.
    ctx.fillStyle = '#123a75';
    roundRect(ctx, sh.x - 9, sh.y - 9, sh.w + 18, sh.h + 18, 14); ctx.fill();
    ctx.fillStyle = '#f4b942';
    roundRect(ctx, sh.x - 4, sh.y - 4, sh.w + 8, sh.h + 8, 10); ctx.fill();
    var ice = ctx.createLinearGradient(sh.x, sh.y, sh.x + sh.w, sh.y + sh.h);
    ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#eef7ff'); ice.addColorStop(1, '#d7e9fa');
    ctx.fillStyle = ice;
    roundRect(ctx, sh.x, sh.y, sh.w, sh.h, 8); ctx.fill();
    ctx.save();
    roundRect(ctx, sh.x, sh.y, sh.w, sh.h, 8); ctx.clip();
    // Long reflection sheen.
    var sheen = ctx.createLinearGradient(0, sh.y, 0, sh.y + sh.h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.5)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(0.8, 'rgba(140,190,240,0.16)');
    ctx.fillStyle = sheen; ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
    pebble.forEach(function (p) {
      var q = toScreen(L, p.x, p.y);
      ctx.fillStyle = 'rgba(120,165,215,' + p.a + ')';
      ctx.beginPath(); ctx.arc(q.x, q.y, p.r, 0, 7); ctx.fill();
    });
    scratches.forEach(function (s) {
      var a = toScreen(L, s.x, s.y), b = toScreen(L, s.x + Math.cos(s.ang) * s.len, s.y + Math.sin(s.ang) * s.len);
      ctx.strokeStyle = 'rgba(255,255,255,' + s.a + ')'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    // Decorative near house at the hack end (real sheets have two).
    ctx.globalAlpha = 0.32;
    ellipse(ctx, L, 13, 0, 6, 6, '#2b6cb8');
    ellipse(ctx, L, 13, 0, 4, 4, '#f7fbff');
    ellipse(ctx, L, 13, 0, 2, 2, '#c8102e');
    ellipse(ctx, L, 13, 0, 0.62, 0.62, '#f7fbff');
    ctx.globalAlpha = 1;
    // Lane tint bands + centre watermark so the long ice reads as a rink.
    for (var lane = 0; lane < 4; lane++) {
      ctx.fillStyle = lane % 2 ? 'rgba(120,175,235,0.07)' : 'rgba(255,255,255,0.05)';
      var laneTop = toScreen(L, 0, -S.halfWidth + lane * (S.halfWidth / 2));
      ctx.fillRect(sh.x, laneTop.y, sh.w, (S.halfWidth / 2) * L.sy);
    }
    ctx.fillStyle = 'rgba(30,80,150,0.13)';
    ctx.font = '900 44px system-ui, sans-serif'; ctx.textAlign = 'center';
    var wm = toScreen(L, 44, 0);
    ctx.fillText('A U R O R A', wm.x, wm.y + 15);
    ctx.textAlign = 'left';
    drawHouse(ctx, L);
    drawLines(ctx, L);
    ctx.restore();
  }

  function ellipse(ctx, L, x, y, rx, ry, fill) {
    var c = toScreen(L, x, y);
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rx * L.sx, ry * L.sy, 0, 0, 7); ctx.fill();
  }

  function drawHouse(ctx, L) {
    ellipse(ctx, L, S.houseX, 0, 6, 6, '#2b6cb8');       // 12-foot
    ellipse(ctx, L, S.houseX, 0, 4, 4, '#f7fbff');       // 8-foot
    ellipse(ctx, L, S.houseX, 0, 2, 2, '#c8102e');       // 4-foot
    ellipse(ctx, L, S.houseX, 0, 0.62, 0.62, '#f7fbff'); // button
    var c = toScreen(L, S.houseX, 0);
    ctx.strokeStyle = 'rgba(20,50,100,0.55)'; ctx.lineWidth = 1.4;
    [6, 4, 2].forEach(function (r) {
      ctx.beginPath(); ctx.ellipse(c.x, c.y, r * L.sx, r * L.sy, 0, 0, 7); ctx.stroke();
    });
  }

  function drawLines(ctx, L) {
    var sh = L.sheet;
    function vline(x, color, width, dash) {
      var a = toScreen(L, x, -S.halfWidth), b = toScreen(L, x, S.halfWidth);
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    function hline(y, color, width) {
      var a = toScreen(L, 1, y), b = toScreen(L, 95, y);
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    hline(0, 'rgba(30,80,150,0.5)', 1.6);                 // centre line
    hline(-S.halfWidth, 'rgba(30,80,150,0.65)', 2);
    hline(S.halfWidth, 'rgba(30,80,150,0.65)', 2);
    vline(S.nearHogX, 'rgba(200,16,46,0.75)', 3);
    vline(S.farHogX, 'rgba(200,16,46,0.9)', 4);           // far hog line
    vline(S.teeX, 'rgba(30,80,150,0.55)', 2);
    vline(S.backX, 'rgba(30,80,150,0.8)', 3);
    // Free-guard zone shading between far hog and tee.
    var fgA = toScreen(L, S.farHogX, -S.halfWidth), fgB = toScreen(L, S.teeX, S.halfWidth);
    ctx.fillStyle = 'rgba(255,210,94,0.10)';
    ctx.fillRect(fgA.x, fgA.y, fgB.x - fgA.x, fgB.y - fgA.y);
    // Hack.
    var hack = toScreen(L, S.hackX, 0);
    ctx.fillStyle = '#33475f';
    roundRect(ctx, hack.x - 5, hack.y - 16, 10, 32, 4); ctx.fill();
    ctx.fillStyle = '#0e1c30';
    roundRect(ctx, hack.x - 2.5, hack.y - 12, 5, 10, 2); ctx.fill();
    roundRect(ctx, hack.x - 2.5, hack.y + 2, 5, 10, 2); ctx.fill();
    // Labels.
    ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,48,96,0.85)';
    [['HACK', S.hackX], ['HOG LINE', S.farHogX], ['TEE', S.teeX], ['BACK', S.backX]].forEach(function (pair) {
      var p = toScreen(L, pair[1], -S.halfWidth);
      ctx.fillText(pair[0], p.x, Math.max(sh.y + 11, p.y - 5));
    });
    ctx.fillStyle = 'rgba(146,96,8,0.9)';
    var fgLabel = toScreen(L, (S.farHogX + S.teeX) / 2, S.halfWidth);
    ctx.fillText('FREE-GUARD ZONE', fgLabel.x, fgLabel.y + 13);
    ctx.textAlign = 'left';
  }

  function drawBrushTrail(ctx, L, trail) {
    if (!trail || trail.length < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // Polished ribbon: wide soft pass, then a bright core.
    [[11, 'rgba(140,195,250,0.26)'], [6, 'rgba(215,240,255,0.4)'], [2.5, 'rgba(255,255,255,0.65)']].forEach(function (pass) {
      ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0];
      ctx.beginPath();
      trail.forEach(function (p, i) {
        var q = toScreen(L, p.x, p.y);
        if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      });
      ctx.stroke();
    });
  }

  function drawStone(ctx, L, stone, state, time) {
    var p = toScreen(L, stone.x, stone.y);
    var r = Math.max(9, C.stoneRadius * L.sy * 0.92);
    var team = C.teams[stone.team];
    // Shadow + reflection.
    ctx.fillStyle = 'rgba(30,60,110,0.3)';
    ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + r * 0.72, r * 0.95, r * 0.34, 0, 0, 7); ctx.fill();
    // Granite body.
    var body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
    body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#c9d4e2'); body.addColorStop(1, '#7e90a8');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,90,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
    // Team ring.
    ctx.strokeStyle = team.color; ctx.lineWidth = r * 0.3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.8, 0, 7); ctx.stroke();
    ctx.strokeStyle = team.light; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.63, 0, 7); ctx.stroke();
    // Handle, rotating with the stone's spin.
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(stone.angle);
    ctx.fillStyle = 'rgba(20,35,60,0.35)';
    roundRect(ctx, -r * 0.52, -r * 0.2 + 2, r * 1.04, r * 0.4, r * 0.2); ctx.fill();
    var handle = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.2);
    handle.addColorStop(0, team.light); handle.addColorStop(0.5, team.color); handle.addColorStop(1, team.dark);
    ctx.fillStyle = handle;
    roundRect(ctx, -r * 0.52, -r * 0.2, r * 1.04, r * 0.4, r * 0.2); ctx.fill();
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath(); ctx.arc(-r * 0.38, 0, r * 0.11, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.38, 0, r * 0.11, 0, 7); ctx.fill();
    ctx.restore();
    // Counting-stone number badge (end summary).
    var badge = state.countingBadges && state.countingBadges[stone.id];
    if (badge) {
      ctx.fillStyle = '#0d2b5c';
      ctx.beginPath(); ctx.arc(p.x + r * 0.85, p.y - r * 0.85, 10, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd25e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(badge), p.x + r * 0.85, p.y - r * 0.85 + 0.5);
      ctx.textAlign = 'left';
    }
  }

  function drawBroom(ctx, x, y, angle, color, scale) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    // Shaft.
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-34, -30); ctx.stroke();
    // Head with bristles.
    ctx.fillStyle = color;
    roundRect(ctx, -13, -5, 26, 9, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(240,220,170,0.95)'; ctx.lineWidth = 1.6;
    for (var i = -11; i <= 11; i += 3.2) {
      ctx.beginPath(); ctx.moveTo(i, 4); ctx.lineTo(i + 1.5, 11); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSweepers(ctx, L, state, time) {
    var stone = state.deliveryStone;
    if (!stone || stone.out) return;
    var p = toScreen(L, stone.x, stone.y);
    var r = Math.max(9, C.stoneRadius * L.sy * 0.92);
    var team = C.teams[stone.team];
    var wiggle = state.sweepActive ? Math.sin(time * 17) * 9 : Math.sin(time * 2.4) * 2.5;
    // Two brooms working just ahead of the stone.
    drawBroom(ctx, p.x + r + 13 + wiggle, p.y - r * 0.75, 0.5, team.color, 1);
    drawBroom(ctx, p.x + r + 13 - wiggle, p.y + r * 0.85, -0.5, team.dark, 1);
    // Ice spray while sweeping hard.
    if (state.sweepActive) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2 + time * 9;
        var dist = r + 8 + ((i * 37 + Math.floor(time * 30)) % 16);
        ctx.beginPath();
        ctx.arc(p.x + r + Math.cos(a) * dist * 0.7, p.y + Math.sin(a) * dist * 0.55, 1.7, 0, 7);
        ctx.fill();
      }
    }
  }

  function drawAim(ctx, L, state, time) {
    if (!state.previewPath || state.previewPath.length < 2) return;
    var team = C.teams[state.turnTeam || 'player'];
    state.previewPath.forEach(function (p, i) {
      if (i % 2) return;
      var q = toScreen(L, p.x, p.y);
      var fade = 1 - i / state.previewPath.length;
      ctx.fillStyle = team.color;
      ctx.globalAlpha = 0.25 + fade * 0.65;
      ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // Skip's broom planted on the target.
    var target = toScreen(L, state.aim.x, state.aim.y);
    var pulse = 1 + Math.sin(time * 4) * 0.12;
    ctx.strokeStyle = team.color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(target.x, target.y, 15 * pulse, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(target.x, target.y, 3, 0, 7);
    ctx.fillStyle = team.color; ctx.fill();
    drawBroom(ctx, target.x, target.y - 4, 0.25, team.color, 1.05);
    // Stone waiting in the hack.
    var hack = toScreen(L, S.hackX, 0);
    drawStone(ctx, L, { team: state.turnTeam || 'player', x: S.hackX, y: 0, angle: state.aim.curlDir * 0.5, id: 'hack' }, state, time);
    ctx.fillStyle = 'rgba(16,48,96,0.8)';
    ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('READY', hack.x, hack.y + 30);
    ctx.textAlign = 'left';
  }

  function drawCallout(ctx, L, state) {
    if (!state.callout) return;
    var anchor = toScreen(L, S.houseX - 4, -S.halfWidth);
    ctx.font = '800 17px system-ui, sans-serif';
    var w = ctx.measureText(state.callout).width + 30;
    var x = Math.min(L.w - w - 14, anchor.x - w / 2), y = Math.max(8, anchor.y - 52);
    ctx.fillStyle = 'rgba(8,22,48,0.92)';
    roundRect(ctx, x, y, w, 34, 17); ctx.fill();
    ctx.strokeStyle = '#ffd25e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state.callout, x + w / 2, y + 18);
    ctx.textAlign = 'left';
  }

  function drawTitlePlate(ctx, L) {
    var w = Math.min(560, L.w * 0.72), x = (L.w - w) / 2, y = 6;
    ctx.fillStyle = 'rgba(6,18,42,0.88)';
    roundRect(ctx, x, y, w, 74, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(120,255,200,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.fillText('AURORA HOUSE', L.w / 2, y + 36);
    ctx.fillStyle = '#ffd25e';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('C U R L I N G   C L U B   ·   S I X   E N D S   ·   H A M M E R   L A S T', L.w / 2, y + 61);
    ctx.textAlign = 'left';
  }

  function draw(ctx, w, h, state, time) {
    var L = layout(w, h);
    drawArena(ctx, L, time);
    drawIce(ctx, L);
    drawBrushTrail(ctx, L, state.brushTrail);
    if (state.phase === 'aim') drawAim(ctx, L, state, time);
    // Stones sorted so lower ones overlap naturally.
    state.stones.filter(function (s) { return !s.out; })
      .slice().sort(function (a, b) { return a.y - b.y; })
      .forEach(function (s) { drawStone(ctx, L, s, state, time); });
    if (state.phase === 'running') drawSweepers(ctx, L, state, time);
    // Collision spark particles.
    (state.particles || []).forEach(function (p) {
      var q = toScreen(L, p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color || '#ffffff';
      ctx.beginPath(); ctx.arc(q.x, q.y, p.r || 2.4, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    drawCallout(ctx, L, state);
    if (state.showTitle) drawTitlePlate(ctx, L);
    return L;
  }

  AuroraCurling.render = { draw: draw, layout: layout, toScreen: toScreen, toWorld: toWorld };
})();
