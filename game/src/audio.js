// Starfall Defender — synthesized sound effects (Web Audio, no audio files).
// Every sound is built from oscillators and filtered noise at runtime.
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function tone(freqStart, freqEnd, duration, type, volume, delay) {
    if (!ensureContext() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
    gain.gain.setValueAtTime(volume || 0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise(duration, filterFreq, volume, delay) {
    if (!ensureContext() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(volume || 0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  // One public entry point per game event; each composes the primitives above.
  var sfx = {
    unlock: function () { ensureContext(); },
    shoot: function () { tone(880, 320, 0.09, 'square', 0.16); },
    enemyHit: function () { tone(220, 140, 0.07, 'triangle', 0.3); },
    explosion: function (big) {
      noise(big ? 0.5 : 0.28, big ? 900 : 1400, big ? 0.7 : 0.45);
      tone(big ? 160 : 200, 40, big ? 0.45 : 0.25, 'sawtooth', 0.4);
    },
    playerHit: function () {
      noise(0.4, 700, 0.7);
      tone(320, 50, 0.4, 'sawtooth', 0.5);
    },
    shieldBreak: function () { tone(1200, 300, 0.25, 'sine', 0.5); noise(0.15, 3000, 0.25); },
    pickupShield: function () { tone(520, 520, 0.08, 'sine', 0.4); tone(780, 780, 0.1, 'sine', 0.4, 0.08); },
    pickupLife: function () {
      tone(523, 523, 0.1, 'sine', 0.45);
      tone(659, 659, 0.1, 'sine', 0.45, 0.1);
      tone(784, 784, 0.16, 'sine', 0.45, 0.2);
    },
    comboUp: function () { tone(660, 990, 0.12, 'triangle', 0.3); },
    waveStart: function () {
      tone(330, 330, 0.12, 'square', 0.3);
      tone(440, 440, 0.12, 'square', 0.3, 0.12);
      tone(660, 660, 0.2, 'square', 0.3, 0.24);
    },
    waveClear: function () {
      tone(523, 523, 0.1, 'triangle', 0.35);
      tone(784, 784, 0.18, 'triangle', 0.35, 0.1);
    },
    gameOver: function () {
      tone(392, 392, 0.25, 'sawtooth', 0.4);
      tone(311, 311, 0.25, 'sawtooth', 0.4, 0.25);
      tone(233, 180, 0.5, 'sawtooth', 0.4, 0.5);
    },
    toggleMute: function () { muted = !muted; return muted; },
  };

  global.StarfallAudio = sfx;
})(window);
