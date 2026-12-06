(() => {
  const container = document.querySelector('.ambient-bg');
  if (!container) return;

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  // Floating champagne & emerald bokeh motes
  const moteCount = 26;
  const motes = Array.from({ length: moteCount }, (_, i) => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 2.2 + Math.random() * 5.5,
    vx: (Math.random() - 0.5) * 0.25,
    vy: -0.18 - Math.random() * 0.32,
    phase: Math.random() * Math.PI * 2,
    isEmerald: i % 4 === 0
  }));

  function drawSilkRibbon(t, baseY, amp, freq, speed, colorTop, colorBottom) {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 40; x += 32) {
      const y = baseY
        + Math.sin(x * freq + t * speed) * amp
        + Math.cos(x * freq * 0.55 - t * speed * 0.7) * (amp * 0.55);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - amp, 0, height);
    grad.addColorStop(0, colorTop);
    grad.addColorStop(1, colorBottom);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  let rafId = 0;
  function render(now) {
    const t = now * 0.001;
    ctx.clearRect(0, 0, width, height);

    // Flowing satin ribbon waves in Champagne Beige & soft Emerald Green
    drawSilkRibbon(
      t,
      height * 0.52,
      38,
      0.0024,
      0.42,
      'rgba(222, 192, 150, 0.22)',
      'rgba(236, 216, 186, 0.05)'
    );
    drawSilkRibbon(
      t,
      height * 0.66,
      32,
      0.0031,
      -0.34,
      'rgba(11, 82, 58, 0.10)',
      'rgba(11, 82, 58, 0.02)'
    );
    drawSilkRibbon(
      t,
      height * 0.79,
      26,
      0.0028,
      0.5,
      'rgba(202, 163, 112, 0.20)',
      'rgba(246, 236, 220, 0.06)'
    );

    // Floating champagne & emerald bokeh motes
    for (const m of motes) {
      m.x += m.vx + Math.sin(t * 0.8 + m.phase) * 0.14;
      m.y += m.vy;

      if (m.y < -20) {
        m.y = height + 20;
        m.x = Math.random() * width;
      }
      if (m.x < -20) m.x = width + 20;
      if (m.x > width + 20) m.x = -20;

      const pulse = 0.45 + 0.35 * Math.sin(t * 1.4 + m.phase);
      const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
      if (m.isEmerald) {
        grad.addColorStop(0, `rgba(11, 82, 58, ${0.32 * pulse})`);
        grad.addColorStop(1, 'rgba(11, 82, 58, 0)');
      } else {
        grad.addColorStop(0, `rgba(210, 168, 108, ${0.52 * pulse})`);
        grad.addColorStop(1, 'rgba(210, 168, 108, 0)');
      }

      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    if (!prefersReduced) {
      rafId = requestAnimationFrame(render);
    }
  }

  render(performance.now());

  window.addEventListener('beforeunload', () => {
    if (rafId) cancelAnimationFrame(rafId);
  });
})();
