// Starfall Defender — all canvas drawing: starfield, ships, enemies, bullets,
// drops, particles and wave banners. Every sprite is drawn at runtime; there
// are no image assets. Reads state from game.js, draws nothing but pixels.
(function (global) {
  'use strict';

  function drawShip(ctx, x, y, radius, tilt, shield, invulnerable, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    if (invulnerable && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.35;
    // Engine flame.
    var flame = 10 + Math.sin(time * 30) * 4;
    ctx.beginPath();
    ctx.moveTo(-6, radius * 0.7);
    ctx.lineTo(0, radius * 0.7 + flame + 8);
    ctx.lineTo(6, radius * 0.7);
    ctx.closePath();
    ctx.fillStyle = '#ff9f2e';
    ctx.fill();
    // Hull: a swept delta with twin wings.
    ctx.beginPath();
    ctx.moveTo(0, -radius - 6);
    ctx.lineTo(7, -radius * 0.2);
    ctx.lineTo(radius + 4, radius * 0.75);
    ctx.lineTo(7, radius * 0.45);
    ctx.lineTo(-7, radius * 0.45);
    ctx.lineTo(-radius - 4, radius * 0.75);
    ctx.lineTo(-7, -radius * 0.2);
    ctx.closePath();
    var hull = ctx.createLinearGradient(0, -radius, 0, radius);
    hull.addColorStop(0, '#bfe3ff');
    hull.addColorStop(0.55, '#5aa2ff');
    hull.addColorStop(1, '#1d4fd7');
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = '#eaf6ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Cockpit.
    ctx.beginPath();
    ctx.arc(0, -radius * 0.25, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.restore();
    if (shield) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius + 12 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(127, 231, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, radius + 12 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(127, 231, 255, 0.08)';
      ctx.fill();
      ctx.restore();
    }
  }

  function drawDart(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.sin(e.t * 3) * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, e.radius + 4);
    ctx.lineTo(e.radius * 0.7, -e.radius * 0.4);
    ctx.lineTo(0, -e.radius * 0.7);
    ctx.lineTo(-e.radius * 0.7, -e.radius * 0.4);
    ctx.closePath();
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff5d6c';
    ctx.fill();
    ctx.strokeStyle = '#ffd7db';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#7a0d18';
    ctx.fill();
    ctx.restore();
  }

  function drawWeaver(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.t * 1.5);
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var a = (Math.PI / 2) * i;
      var px = Math.cos(a) * e.radius;
      var py = Math.sin(a) * e.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#c07bff';
    ctx.fill();
    ctx.strokeStyle = '#f0dcff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#3d1470';
    ctx.fill();
    ctx.restore();
  }

  function drawDiver(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    var angle = e.diveState === 'dive' ? Math.atan2(1, 0) : 0;
    ctx.rotate(angle * 0.4 + Math.sin(e.t * 4) * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, e.radius + 6);
    ctx.lineTo(e.radius, -e.radius * 0.5);
    ctx.lineTo(0, -e.radius * 0.2);
    ctx.lineTo(-e.radius, -e.radius * 0.5);
    ctx.closePath();
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff9f2e';
    ctx.fill();
    ctx.strokeStyle = '#ffe6bf';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -e.radius * 0.2);
    ctx.lineTo(0, e.radius * 0.4);
    ctx.lineTo(4, -e.radius * 0.2);
    ctx.closePath();
    ctx.fillStyle = '#7a3d00';
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(ctx, e) {
    if (e.type === 'dart') drawDart(ctx, e);
    else if (e.type === 'weaver') drawWeaver(ctx, e);
    else drawDiver(ctx, e);
  }

  function drawDrop(ctx, d, time) {
    var bob = Math.sin(d.t * 4) * 3;
    ctx.save();
    ctx.translate(d.x, d.y + bob);
    ctx.beginPath();
    ctx.arc(0, 0, d.radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = d.kind === 'shield' ? 'rgba(127, 231, 255, 0.18)' : 'rgba(255, 158, 207, 0.18)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
    ctx.fillStyle = d.kind === 'shield' ? '#0b3550' : '#4d0b33';
    ctx.fill();
    ctx.strokeStyle = d.kind === 'shield' ? '#7fe7ff' : '#ff9ecf';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = d.kind === 'shield' ? '#7fe7ff' : '#ff9ecf';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.kind === 'shield' ? 'S' : '+1', 0, 1);
    ctx.restore();
  }

  function render(ctx, game) {
    var W = game.width;
    var H = game.height;
    // Deep-space backdrop with a slow nebula wash.
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070a1d');
    bg.addColorStop(0.6, '#0a1030');
    bg.addColorStop(1, '#120a24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    var neb = ctx.createRadialGradient(W * 0.78, H * 0.2, 10, W * 0.78, H * 0.2, 320);
    neb.addColorStop(0, 'rgba(90, 60, 180, 0.20)');
    neb.addColorStop(1, 'rgba(90, 60, 180, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);
    var neb2 = ctx.createRadialGradient(W * 0.15, H * 0.75, 10, W * 0.15, H * 0.75, 280);
    neb2.addColorStop(0, 'rgba(20, 120, 160, 0.16)');
    neb2.addColorStop(1, 'rgba(20, 120, 160, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, H);
    // Starfield.
    for (var s = 0; s < game.stars.length; s++) {
      var star = game.stars[s];
      var alpha = 0.35 + 0.65 * Math.abs(Math.sin(star.twinkle));
      ctx.globalAlpha = alpha * star.z;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    // Drops under the action.
    for (var d = 0; d < game.drops.length; d++) drawDrop(ctx, game.drops[d], game.time);
    // Player bullets.
    ctx.fillStyle = '#8ef1ff';
    for (var b = 0; b < game.bullets.length; b++) {
      var bullet = game.bullets[b];
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(142, 241, 255, 0.35)';
      ctx.fillRect(bullet.x - 1.5, bullet.y, 3, 14);
      ctx.fillStyle = '#8ef1ff';
    }
    // Enemies.
    for (var e = 0; e < game.enemies.length; e++) drawEnemy(ctx, game.enemies[e]);
    // Player ship (hidden on the game-over screen: it just exploded).
    if (game.state === 'playing' || game.state === 'paused' || game.state === 'start') {
      var tilt = 0;
      drawShip(ctx, game.player.x, game.player.y, game.player.radius, tilt,
        game.shield, game.time < game.invulnerableUntil, game.time);
    }
    // Particles.
    for (var p = 0; p < game.particles.length; p++) {
      var part = game.particles[p];
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.fillStyle = part.color;
      ctx.fillRect(part.x - part.size / 2, part.y - part.size / 2, part.size, part.size);
    }
    ctx.globalAlpha = 1;
    // Explosion flashes.
    for (var f = 0; f < game.flashes.length; f++) {
      var flash = game.flashes[f];
      var fa = Math.max(0, flash.life / flash.maxLife);
      var grad = ctx.createRadialGradient(flash.x, flash.y, 2, flash.x, flash.y, flash.radius);
      grad.addColorStop(0, flash.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = fa * 0.7;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  global.StarfallRender = { render: render };
})(window);
