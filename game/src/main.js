// Starfall Defender — bootstrap: canvas sizing, input, the game loop, HUD and
// overlays, and the deterministic ?shot= demo states used for screenshots.
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var api = window.StarfallGame.createGame();
  var game = api.game;

  var input = {
    keys: {},
    mouse: { active: false, x: 0, y: 0 },
  };

  var els = {
    score: document.getElementById('score-num'),
    combo: document.getElementById('combo-line'),
    lives: document.getElementById('lives-icons'),
    shield: document.getElementById('shield-line'),
    waveNum: document.getElementById('wave-num'),
    waveLeft: document.getElementById('wave-left'),
    banner: document.getElementById('banner'),
    start: document.getElementById('start'),
    startBest: document.getElementById('start-best'),
    over: document.getElementById('over'),
    overScore: document.getElementById('over-score'),
    overCause: document.getElementById('over-cause'),
    overBest: document.getElementById('over-best'),
    pause: document.getElementById('pause'),
  };

  function resize() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    api.resize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  function showStart() {
    els.start.style.display = 'flex';
    els.over.style.display = 'none';
    els.pause.style.display = 'none';
    els.startBest.textContent = game.best > 0 ? 'Best score: ' + game.best.toLocaleString('en-US') : '';
  }

  function showGameOver() {
    els.start.style.display = 'none';
    els.over.style.display = 'flex';
    els.pause.style.display = 'none';
    els.overScore.textContent = 'Final score: ' + game.score.toLocaleString('en-US');
    els.overCause.textContent = game.deathCause || 'Your ship was destroyed.';
    els.overBest.textContent = 'Best score: ' + game.best.toLocaleString('en-US') +
      (game.score >= game.best && game.score > 0 ? ' — new best!' : '');
  }

  function hideOverlays() {
    els.start.style.display = 'none';
    els.over.style.display = 'none';
    els.pause.style.display = 'none';
  }

  function launch() {
    if (window.StarfallAudio) window.StarfallAudio.unlock();
    api.startGame();
    hideOverlays();
    syncHud();
  }

  function restart() {
    launch();
  }

  document.getElementById('btn-start').addEventListener('click', launch);
  document.getElementById('btn-again').addEventListener('click', restart);

  window.addEventListener('keydown', function (ev) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(ev.code) !== -1) ev.preventDefault();
    input.keys[ev.code] = true;
    if (ev.code === 'KeyR' && (game.state === 'over' || game.state === 'playing' || game.state === 'paused')) {
      restart();
    }
    if (ev.code === 'KeyP') {
      if (game.state === 'playing') {
        game.state = 'paused';
        els.pause.style.display = 'flex';
      } else if (game.state === 'paused') {
        game.state = 'playing';
        els.pause.style.display = 'none';
      }
    }
    if (ev.code === 'Enter' && game.state === 'start') launch();
    if (ev.code === 'KeyM' && window.StarfallAudio) window.StarfallAudio.toggleMute();
  });
  window.addEventListener('keyup', function (ev) {
    input.keys[ev.code] = false;
  });

  canvas.addEventListener('mousemove', function (ev) {
    input.mouse.active = true;
    input.mouse.x = ev.clientX;
    input.mouse.y = ev.clientY;
  });
  canvas.addEventListener('mouseleave', function () {
    input.mouse.active = false;
  });
  canvas.addEventListener('mousedown', function (ev) {
    input.mouse.active = true;
    input.mouse.x = ev.clientX;
    input.mouse.y = ev.clientY;
    if (game.state === 'start') launch();
  });

  function syncHud() {
    els.score.textContent = game.score.toLocaleString('en-US');
    if (game.combo >= 2) {
      els.combo.textContent = 'COMBO x' + game.multiplier + '  ·  ' + game.combo + ' hits';
    } else {
      els.combo.textContent = '';
    }
    var icons = '';
    for (var i = 0; i < Math.max(0, game.lives); i++) icons += '\uD83D\uDE80';
    els.lives.textContent = icons || '—';
    els.shield.textContent = game.shield ? '🛡 SHIELD UP' : '';
    els.waveNum.textContent = game.wave;
    var left = game.enemies.length + game.spawnQueue.length;
    els.waveLeft.textContent = game.state === 'playing'
      ? (game.waveState === 'clear' ? 'Wave cleared!' : left + ' hostiles left')
      : '';
    var bannerText = '';
    if (game.state === 'playing' && game.waveState === 'intro') {
      bannerText = 'WAVE ' + game.wave;
    } else if (game.state === 'playing' && game.waveState === 'clear') {
      bannerText = 'WAVE CLEAR';
    }
    if (bannerText) {
      els.banner.innerHTML = bannerText + (game.waveState === 'clear' ? '<small>next wave incoming</small>' : '');
      els.banner.style.display = 'block';
    } else {
      els.banner.style.display = 'none';
    }
  }

  var last = performance.now();
  var lastState = game.state;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.shotMode) api.updateAmbient(dt);
    else if (game.state === 'playing') api.update(dt, input);
    else if (game.state === 'start' || game.state === 'over') api.update(dt, input);
    window.StarfallRender.render(ctx, game);
    syncHud();
    if (game.state !== lastState) {
      if (game.state === 'over') showGameOver();
      if (game.state === 'start') showStart();
      lastState = game.state;
    }
    requestAnimationFrame(frame);
  }

  // Deterministic screenshot states: ?shot=start|play|action|end&seed=N
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot) {
    var seed = parseInt(params.get('seed') || '1', 10) || 1;
    api.applyShotMode(shot, seed);
    if (shot === 'start') showStart();
    if (shot === 'end') showGameOver();
    if (shot === 'play' || shot === 'action') hideOverlays();
  } else {
    showStart();
  }

  // Hooks for automated play-testing and screenshots.
  window.STARFALL = {
    state: function () {
      return {
        state: game.state,
        score: game.score,
        best: game.best,
        combo: game.combo,
        multiplier: game.multiplier,
        lives: game.lives,
        wave: game.wave,
        waveState: game.waveState,
        enemies: game.enemies.length,
        enemyList: game.enemies.map(function (e) { return { x: Math.round(e.x), y: Math.round(e.y), type: e.type }; }),
        bullets: game.bullets.length,
        drops: game.drops.length,
        particles: game.particles.length,
        deathCause: game.deathCause,
      };
    },
    startGame: launch,
    restart: restart,
    debugDamage: function (cause) { api.damagePlayer(cause || 'A Dart slammed into your ship.'); },
    setState: function (patch) {
      if (typeof patch.score === 'number') game.score = patch.score;
      if (typeof patch.lives === 'number') game.lives = patch.lives;
      if (typeof patch.wave === 'number') game.wave = patch.wave;
    },
  };

  requestAnimationFrame(frame);
})();
