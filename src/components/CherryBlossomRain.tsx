import { useEffect, useRef } from 'react';

type ParticleKind = 'petal' | 'blossom';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftX: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  rotation: number;
  rotSpeed: number;
  tiltPhase: number;
  tiltSpeed: number;
  alpha: number;
  hueVariant: number;
}

function createParticle(
  width: number,
  height: number,
  randomY: boolean
): Particle {
  const kind: ParticleKind = Math.random() < 0.82 ? 'petal' : 'blossom';
  const size =
    kind === 'petal'
      ? 6.5 + Math.random() * 4.5
      : 8 + Math.random() * 3.5;

  return {
    kind,
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -24 - Math.random() * 40,
    size,
    speedY: 0.38 + Math.random() * 0.42,
    driftX: -0.14 + Math.random() * 0.28,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 0.012 + Math.random() * 0.012,
    swayAmp: 0.42 + Math.random() * 0.4,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: -0.014 + Math.random() * 0.028,
    tiltPhase: Math.random() * Math.PI * 2,
    tiltSpeed: 0.02 + Math.random() * 0.02,
    alpha: 0.72 + Math.random() * 0.22,
    hueVariant: Math.random(),
  };
}

function drawPetal(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  opacity: number
) {
  const s = p.size;
  const flutter = 0.45 + 0.55 * Math.abs(Math.cos(p.tiltPhase));

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.scale(flutter, 1);
  ctx.globalAlpha = opacity;

  const grad = ctx.createLinearGradient(0, -s, 0, s);
  if (p.hueVariant < 0.5) {
    grad.addColorStop(0, '#FDE7EE');
    grad.addColorStop(0.65, '#F9C4D4');
    grad.addColorStop(1, '#F3A7BF');
  } else {
    grad.addColorStop(0, '#FFF0F5');
    grad.addColorStop(0.65, '#FAD2DF');
    grad.addColorStop(1, '#F5B5CA');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(-s * 0.82, s * 0.35, -s * 0.72, -s * 0.65, -s * 0.16, -s * 0.88);
  ctx.lineTo(0, -s * 0.66);
  ctx.lineTo(s * 0.16, -s * 0.88);
  ctx.bezierCurveTo(s * 0.72, -s * 0.65, s * 0.82, s * 0.35, 0, s * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBlossom(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  opacity: number
) {
  const s = p.size * 0.58;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.globalAlpha = opacity;

  for (let i = 0; i < 5; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    const grad = ctx.createRadialGradient(0, -s * 0.5, 0, 0, -s * 0.5, s);
    grad.addColorStop(0, '#FFF5F8');
    grad.addColorStop(1, '#F7B8CC');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-s * 0.52, -s * 0.4, -s * 0.45, -s * 1.15, -s * 0.09, -s * 1.15);
    ctx.lineTo(0, -s * 0.96);
    ctx.lineTo(s * 0.09, -s * 1.15);
    ctx.bezierCurveTo(s * 0.45, -s * 1.15, s * 0.52, -s * 0.4, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#F2C17A';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export default function CherryBlossomRain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const targetCount = width < 640 ? 11 : 17;
    const particles: Particle[] = Array.from({ length: targetCount }, () =>
      createParticle(width, height, true)
    );

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      if (document.visibilityState === 'hidden') {
        lastTime = now;
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const dt = Math.min((now - lastTime) / 16.6667, 2.5);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed * dt;
        p.tiltPhase += p.tiltSpeed * dt;
        p.rotation += p.rotSpeed * dt;
        p.y += p.speedY * dt;
        p.x += (p.driftX + Math.sin(p.swayPhase) * p.swayAmp) * dt;

        if (p.x < -30) p.x = width + 24;
        if (p.x > width + 30) p.x = -24;

        if (p.y > height + 36) {
          particles[i] = createParticle(width, height, false);
          continue;
        }

        const topFade = Math.min(1, Math.max(0, (p.y + 20) / 70));
        const bottomFade = Math.min(1, Math.max(0, (height - p.y) / 90));
        const opacity = p.alpha * topFade * bottomFade;

        if (p.kind === 'petal') {
          drawPetal(ctx, p, opacity);
        } else {
          drawBlossom(ctx, p, opacity);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    window.addEventListener('resize', resize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-20"
    />
  );
}
