// Aurora House — WebAudio synth: stone rumble, granite clicks, broom swish,
// score chime. No audio files, everything generated.
'use strict';
(function () {
  var ctx = null, master = null, rumbleGain = null, swishGain = null, muted = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    // Looping filtered noise = stone rumble; gain follows stone speed.
    var noise = makeNoiseSource();
    var rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 240;
    rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    noise.connect(rumbleFilter); rumbleFilter.connect(rumbleGain); rumbleGain.connect(master);
    noise.start();
    // Second noise band = broom swish while sweeping.
    var swish = makeNoiseSource();
    var swishFilter = ctx.createBiquadFilter();
    swishFilter.type = 'bandpass'; swishFilter.frequency.value = 2600; swishFilter.Q.value = 0.7;
    swishGain = ctx.createGain(); swishGain.gain.value = 0;
    swish.connect(swishFilter); swishFilter.connect(swishGain); swishGain.connect(master);
    swish.start();
    return ctx;
  }

  function makeNoiseSource() {
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    return src;
  }

  function setRumble(speed) {
    if (!ctx || !rumbleGain) return;
    var target = Math.min(0.34, speed * 0.028);
    rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }
  function setSwish(active) {
    if (!ctx || !swishGain) return;
    swishGain.gain.setTargetAtTime(active ? 0.16 : 0, ctx.currentTime, 0.05);
  }

  // Granite-on-granite click, pitch/level from impact speed.
  function stoneClick(impact) {
    if (!ensureContext()) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 + impact * 160, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.07);
    gain.gain.setValueAtTime(Math.min(0.5, 0.1 + impact * 0.07), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.16);
  }

  function releaseWhoosh() {
    if (!ensureContext()) return;
    var t = ctx.currentTime;
    var src = makeNoiseSource();
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.35);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t); src.stop(t + 0.55);
  }

  function chime(notes) {
    if (!ensureContext()) return;
    notes.forEach(function (freq, i) {
      var t = ctx.currentTime + i * 0.13;
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(gain); gain.connect(master);
      osc.start(t); osc.stop(t + 0.75);
    });
  }

  AuroraCurling.audio = {
    unlock: ensureContext,
    setRumble: setRumble, setSwish: setSwish,
    stoneClick: stoneClick, releaseWhoosh: releaseWhoosh,
    scoreChime: function () { chime([659, 880, 1318]); },
    winChime: function () { chime([523, 659, 784, 1046, 1318]); },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    isMuted: function () { return muted; }
  };
})();
