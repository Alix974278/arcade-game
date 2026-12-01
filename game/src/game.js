// Starfall Defender — game state and rules: waves, enemies, bullets, combo,
// drops, particles, collisions and scoring. No drawing here (see render.js),
// no input here (see main.js). All art and sound are synthesized at runtime.
(function (global) {
  'use strict';

  // Deterministic RNG for screenshot demo states; gameplay uses Math.random.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var ENEMY_TYPES = {
    dart:   { name: 'Dart',   hp: 1, score: 100, radius: 16, speed: 150, color: '#ff5d6c' },
    weaver: { name: 'Weaver', hp: 2, score: 150, radius: 18, speed: 105, color: '#c07bff' },
    diver:  { name: 'Diver',  hp: 1, score: 200, radius: 15, speed: 120, color: '#ff9f2e' },
  };

  function createGame() {
    var game = {
      width: 960,
      height: 640,
      state: 'start', // 'start' | 'playing' | 'paused' | 'over'
      time: 0,
      score: 0,
      best: 0,
      combo: 0,
      comboTimer: 0,
      multiplier: 1,
      lives: 3,
      wave: 1,
      waveState: 'intro', // 'intro' | 'fighting' | 'clear'
      waveTimer: 0,
      spawnQueue: [],
      spawnTimer: 0,
      shield: false,
      invulnerableUntil: 0,
      deathCause: '',
      player: { x: 480, y: 560, radius: 16, vx: 0, vy: 0, fireTimer: 0 },
      bullets: [],
      enemies: [],
      drops: [],
      particles: [],
      stars: [],
      flashes: [],
      rng: Math.random,
      shotMode: null,
    };

    try {
      game.best = Number(window.localStorage.getItem('starfall-best') || 0) || 0;
    } catch (e) { game.best = 0; }

    function saveBest() {
      if (game.score > game.best) {
        game.best = game.score;
        try { window.localStorage.setItem('starfall-best', String(game.best)); } catch (e) {}
      }
    }

    function buildStars() {
      game.stars = [];
      var rand = game.rng;
      for (var i = 0; i < 130; i++) {
        game.stars.push({
          x: rand() * game.width,
          y: rand() * game.height,
          z: 0.25 + rand() * 0.75,
          size: rand() < 0.85 ? 1 : 2,
          twinkle: rand() * Math.PI * 2,
        });
      }
    }

    function resetPlayer() {
      game.player.x = game.width / 2;
      game.player.y = game.height - 80;
      game.player.vx = 0;
      game.player.vy = 0;
      game.player.fireTimer = 0;
    }

    function startGame() {
      game.state = 'playing';
      game.time = 0;
      game.score = 0;
      game.combo = 0;
      game.comboTimer = 0;
      game.multiplier = 1;
      game.lives = 3;
      game.wave = 1;
      game.shield = false;
      game.invulnerableUntil = 0;
      game.deathCause = '';
      game.bullets = [];
      game.enemies = [];
      game.drops = [];
      game.particles = [];
      game.flashes = [];
      resetPlayer();
      beginWave(1);
    }

    function beginWave(n) {
      game.wave = n;
      game.waveState = 'intro';
      game.waveTimer = 1.6;
      game.spawnQueue = buildWaveQueue(n);
      game.spawnTimer = 0;
      if (global.StarfallAudio) global.StarfallAudio.waveStart();
    }

    // Wave composition: deeper waves add more ships and more weavers/divers.
    function buildWaveQueue(n) {
      var queue = [];
      var count = 6 + n * 2;
      var rand = game.rng;
      for (var i = 0; i < count; i++) {
        var roll = rand();
        var type = 'dart';
        if (n >= 2 && roll < 0.3) type = 'weaver';
        if (n >= 3 && roll >= 0.3 && roll < 0.55) type = 'diver';
        queue.push(type);
      }
      return queue;
    }

    function spawnEnemy(type) {
      var def = ENEMY_TYPES[type];
      var margin = 40;
      var x = margin + game.rng() * (game.width - margin * 2);
      var speedScale = 1 + (game.wave - 1) * 0.09;
      game.enemies.push({
        type: type,
        def: def,
        x: x,
        y: -30,
        baseX: x,
        t: 0,
        hp: def.hp,
        radius: def.radius,
        speed: def.speed * speedScale * (0.9 + game.rng() * 0.2),
        diveState: 'enter',
        diveTimer: 0.6 + game.rng() * 1.2,
        flash: 0,
      });
    }

    function fireBullet() {
      game.bullets.push({ x: game.player.x - 7, y: game.player.y - 18, vy: -640, radius: 4 });
      game.bullets.push({ x: game.player.x + 7, y: game.player.y - 18, vy: -640, radius: 4 });
      if (global.StarfallAudio) global.StarfallAudio.shoot();
    }

    function explode(x, y, color, count, power) {
      for (var i = 0; i < count; i++) {
        var angle = game.rng() * Math.PI * 2;
        var speed = (40 + game.rng() * 220) * power;
        game.particles.push({
          x: x, y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.4 + game.rng() * 0.5,
          maxLife: 0.9,
          size: 1.5 + game.rng() * 2.5,
          color: color,
        });
      }
      game.flashes.push({ x: x, y: y, radius: 10, life: 0.25, maxLife: 0.25, color: color });
    }

    function addScore(base) {
      var gained = base * game.multiplier;
      game.score += gained;
      game.combo += 1;
      game.comboTimer = 3;
      var next = Math.min(5, 1 + Math.floor(game.combo / 8));
      if (next > game.multiplier) {
        game.multiplier = next;
        if (global.StarfallAudio) global.StarfallAudio.comboUp();
      }
    }

    function maybeDrop(x, y) {
      var roll = game.rng();
      if (roll < 0.04) game.drops.push({ kind: 'life', x: x, y: y, vy: 70, radius: 13, t: 0 });
      else if (roll < 0.16) game.drops.push({ kind: 'shield', x: x, y: y, vy: 70, radius: 13, t: 0 });
    }

    function killEnemy(enemy, index) {
      explode(enemy.x, enemy.y, enemy.def.color, enemy.def.hp >= 2 ? 26 : 18, 1);
      if (global.StarfallAudio) global.StarfallAudio.explosion(enemy.def.hp >= 2);
      addScore(enemy.def.score);
      maybeDrop(enemy.x, enemy.y);
      game.enemies.splice(index, 1);
    }

    function hitPlayer(cause) {
      if (game.time < game.invulnerableUntil) return;
      game.combo = 0;
      game.comboTimer = 0;
      game.multiplier = 1;
      if (game.shield) {
        game.shield = false;
        game.invulnerableUntil = game.time + 1.2;
        explode(game.player.x, game.player.y, '#7fe7ff', 22, 1.1);
        if (global.StarfallAudio) global.StarfallAudio.shieldBreak();
        return;
      }
      game.lives -= 1;
      explode(game.player.x, game.player.y, '#ffd166', 40, 1.4);
      if (global.StarfallAudio) global.StarfallAudio.playerHit();
      if (game.lives <= 0) {
        game.deathCause = cause;
        gameOver();
      } else {
        game.invulnerableUntil = game.time + 2;
        resetPlayer();
      }
    }

    function gameOver() {
      game.state = 'over';
      saveBest();
      if (global.StarfallAudio) global.StarfallAudio.gameOver();
    }

    function updatePlayer(dt, input) {
      var p = game.player;
      var speed = 430;
      if (input.mouse.active) {
        // Mouse steers directly: the ship answers in the same frame.
        p.x = input.mouse.x;
        p.y = input.mouse.y;
      } else {
        var dx = (input.keys.ArrowRight || input.keys.KeyD ? 1 : 0) - (input.keys.ArrowLeft || input.keys.KeyA ? 1 : 0);
        var dy = (input.keys.ArrowDown || input.keys.KeyS ? 1 : 0) - (input.keys.ArrowUp || input.keys.KeyW ? 1 : 0);
        p.x += dx * speed * dt;
        p.y += dy * speed * dt;
      }
      var margin = 24;
      p.x = Math.max(margin, Math.min(game.width - margin, p.x));
      p.y = Math.max(game.height * 0.45, Math.min(game.height - margin, p.y));
      p.fireTimer -= dt;
      if (p.fireTimer <= 0) {
        fireBullet();
        p.fireTimer = 0.16;
      }
    }

    function updateEnemies(dt) {
      for (var i = game.enemies.length - 1; i >= 0; i--) {
        var e = game.enemies[i];
        e.t += dt;
        if (e.flash > 0) e.flash -= dt;
        if (e.type === 'dart') {
          e.y += e.speed * dt;
        } else if (e.type === 'weaver') {
          e.y += e.speed * dt;
          e.x = e.baseX + Math.sin(e.t * 2.4) * 70;
        } else if (e.type === 'diver') {
          if (e.diveState === 'enter') {
            e.y += e.speed * 0.7 * dt;
            e.diveTimer -= dt;
            if (e.diveTimer <= 0) e.diveState = 'dive';
          } else {
            var dx = game.player.x - e.x;
            var dy = game.player.y - e.y;
            var dist = Math.sqrt(dx * dx + dy * dy) || 1;
            var diveSpeed = e.speed * 2.6;
            e.x += (dx / dist) * diveSpeed * dt;
            e.y += (dy / dist) * diveSpeed * dt;
          }
        }
        if (e.y > game.height + 40 || e.x < -60 || e.x > game.width + 60) {
          game.enemies.splice(i, 1);
        }
      }
    }

    function updateBullets(dt) {
      for (var i = game.bullets.length - 1; i >= 0; i--) {
        var b = game.bullets[i];
        b.y += b.vy * dt;
        if (b.y < -20) game.bullets.splice(i, 1);
      }
    }

    function updateDrops(dt) {
      for (var i = game.drops.length - 1; i >= 0; i--) {
        var d = game.drops[i];
        d.t += dt;
        d.y += d.vy * dt;
        if (d.y > game.height + 20) game.drops.splice(i, 1);
      }
    }

    function updateParticles(dt) {
      for (var i = game.particles.length - 1; i >= 0; i--) {
        var p = game.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.98;
        p.vy *= 0.98;
        if (p.life <= 0) game.particles.splice(i, 1);
      }
      for (var j = game.flashes.length - 1; j >= 0; j--) {
        var f = game.flashes[j];
        f.life -= dt;
        f.radius += 260 * dt;
        if (f.life <= 0) game.flashes.splice(j, 1);
      }
    }

    function collide() {
      var p = game.player;
      // Player bullets vs enemies.
      for (var i = game.bullets.length - 1; i >= 0; i--) {
        var b = game.bullets[i];
        var hit = false;
        for (var j = game.enemies.length - 1; j >= 0; j--) {
          var e = game.enemies[j];
          var dx = b.x - e.x;
          var dy = b.y - e.y;
          var rr = b.radius + e.radius;
          if (dx * dx + dy * dy < rr * rr) {
            e.hp -= 1;
            e.flash = 0.12;
            if (global.StarfallAudio) global.StarfallAudio.enemyHit();
            if (e.hp <= 0) killEnemy(e, j);
            else explode(b.x, b.y, '#ffffff', 5, 0.5);
            hit = true;
            break;
          }
        }
        if (hit) game.bullets.splice(i, 1);
      }
      // Enemies vs player.
      for (var k = game.enemies.length - 1; k >= 0; k--) {
        var en = game.enemies[k];
        var ddx = en.x - p.x;
        var ddy = en.y - p.y;
        var rrr = en.radius + p.radius - 4;
        if (ddx * ddx + ddy * ddy < rrr * rrr) {
          var cause = 'A ' + en.def.name + ' slammed into your ship at wave ' + game.wave + '.';
          game.enemies.splice(k, 1);
          explode(en.x, en.y, en.def.color, 20, 1);
          hitPlayer(cause);
          if (game.state !== 'playing') return;
        }
      }
      // Drops vs player.
      for (var m = game.drops.length - 1; m >= 0; m--) {
        var d = game.drops[m];
        var pdx = d.x - p.x;
        var pdy = d.y - p.y;
        var prr = d.radius + p.radius;
        if (pdx * pdx + pdy * pdy < prr * prr) {
          if (d.kind === 'shield') {
            game.shield = true;
            if (global.StarfallAudio) global.StarfallAudio.pickupShield();
          } else {
            game.lives = Math.min(5, game.lives + 1);
            if (global.StarfallAudio) global.StarfallAudio.pickupLife();
          }
          explode(d.x, d.y, d.kind === 'shield' ? '#7fe7ff' : '#ff9ecf', 14, 0.8);
          game.drops.splice(m, 1);
        }
      }
    }

    function update(dt, input) {
      game.time += dt;
      for (var s = 0; s < game.stars.length; s++) {
        var star = game.stars[s];
        star.y += star.z * 14 * dt;
        star.twinkle += dt * 2;
        if (star.y > game.height) {
          star.y = -2;
          star.x = game.rng() * game.width;
        }
      }
      updateParticles(dt);
      if (game.state !== 'playing') return;
      if (game.comboTimer > 0) {
        game.comboTimer -= dt;
        if (game.comboTimer <= 0) {
          game.combo = 0;
          game.multiplier = 1;
        }
      }
      if (game.waveState === 'intro') {
        game.waveTimer -= dt;
        if (game.waveTimer <= 0) game.waveState = 'fighting';
      } else if (game.waveState === 'fighting') {
        if (game.spawnQueue.length > 0) {
          game.spawnTimer -= dt;
          if (game.spawnTimer <= 0) {
            spawnEnemy(game.spawnQueue.shift());
            game.spawnTimer = Math.max(0.35, 0.95 - game.wave * 0.05);
          }
        } else if (game.enemies.length === 0) {
          game.waveState = 'clear';
          game.waveTimer = 1.8;
          if (global.StarfallAudio) global.StarfallAudio.waveClear();
        }
      } else if (game.waveState === 'clear') {
        game.waveTimer -= dt;
        if (game.waveTimer <= 0) beginWave(game.wave + 1);
      }
      updatePlayer(dt, input);
      updateEnemies(dt);
      updateBullets(dt);
      updateDrops(dt);
      collide();
    }

    // Deterministic demo states for screenshots (?shot=start|play|action|end).
    function applyShotMode(mode, seed) {
      game.shotMode = mode;
      game.rng = mulberry32(seed || 1);
      buildStars();
      if (mode === 'start') {
        game.state = 'start';
        return;
      }
      if (mode === 'play' || mode === 'action') {
        startGame();
        game.score = mode === 'action' ? 4860 : 1250;
        game.combo = mode === 'action' ? 23 : 11;
        game.multiplier = mode === 'action' ? 3 : 2;
        game.comboTimer = 2.4;
        game.lives = mode === 'action' ? 2 : 3;
        game.wave = mode === 'action' ? 5 : 3;
        game.waveState = 'fighting';
        game.spawnQueue = [];
        var defs = mode === 'action'
          ? ['dart', 'weaver', 'diver', 'dart', 'weaver', 'dart', 'diver', 'weaver', 'dart', 'diver']
          : ['dart', 'weaver', 'diver', 'dart', 'weaver'];
        for (var i = 0; i < defs.length; i++) {
          spawnEnemy(defs[i]);
          var e = game.enemies[game.enemies.length - 1];
          e.y = 60 + game.rng() * 260;
          e.t = game.rng() * 3;
          if (e.type === 'weaver') e.baseX = e.x;
        }
        for (var b = 0; b < 6; b++) {
          game.bullets.push({ x: game.player.x - 7 + b * 3, y: game.player.y - 60 - b * 34, vy: -640, radius: 4 });
          game.bullets.push({ x: game.player.x + 7 - b * 3, y: game.player.y - 90 - b * 34, vy: -640, radius: 4 });
        }
        if (mode === 'action') {
          explode(game.width * 0.62, 190, '#ff5d6c', 30, 1.2);
          explode(game.width * 0.3, 130, '#c07bff', 24, 1);
          game.drops.push({ kind: 'shield', x: game.width * 0.42, y: 330, vy: 70, radius: 13, t: 0 });
          game.shield = true;
        } else {
          game.drops.push({ kind: 'shield', x: game.width * 0.68, y: 300, vy: 70, radius: 13, t: 0 });
        }
        game.player.x = game.width * 0.5;
        game.player.y = game.height - 90;
        return;
      }
      if (mode === 'end') {
        startGame();
        game.score = 7340;
        game.best = 7340;
        game.wave = 6;
        game.lives = 0;
        game.combo = 0;
        game.multiplier = 1;
        game.deathCause = 'A Diver slammed into your ship at wave 6.';
        explode(game.width / 2, game.height - 90, '#ffd166', 46, 1.5);
        gameOver();
        return;
      }
    }

    // Ambient-only update for deterministic screenshot states: the starfield
    // drifts and twinkles, but gameplay and particles stay frozen as staged.
    function updateAmbient(dt) {
      game.time += dt;
      for (var s = 0; s < game.stars.length; s++) {
        var star = game.stars[s];
        star.y += star.z * 14 * dt;
        star.twinkle += dt * 2;
        if (star.y > game.height) {
          star.y = -2;
          star.x = game.rng() * game.width;
        }
      }
    }

    function resize(w, h) {
      game.width = w;
      game.height = h;
      buildStars();
      resetPlayer();
    }

    buildStars();

    return {
      game: game,
      ENEMY_TYPES: ENEMY_TYPES,
      startGame: startGame,
      update: update,
      updateAmbient: updateAmbient,
      damagePlayer: hitPlayer,
      resize: resize,
      applyShotMode: applyShotMode,
      saveBest: saveBest,
    };
  }

  global.StarfallGame = { createGame: createGame };
})(window);
