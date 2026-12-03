import React, { useEffect, useRef, useState } from 'react';
import { Waves, X } from 'lucide-react';
import { SaleFlashEvent } from '../utils/sound';

interface CashTsunamiCelebrationProps {
  event: SaleFlashEvent;
  durationMs: number;
  isFadingOut: boolean;
  onDismiss: () => void;
}

interface BanknoteParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  angle: number;
  spin: number;
  flutterPhase: number;
  flutterSpeed: number;
  denom: '£50' | '£20' | '£10' | '£5';
  depth: number; // 0.45..1.15 for parallax layering
}

interface CoinParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spinPhase: number;
  spinSpeed: number;
  label: '£2' | '£1';
  depth: number;
}

interface BubbleParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  r: number;
  alpha: number;
}

const NOTE_PALETTES: Record<
  BanknoteParticle['denom'],
  { bg: string; border: string; accent: string; ink: string }
> = {
  '£50': { bg: '#fecdd3', border: '#e11d48', accent: '#fb7185', ink: '#881337' },
  '£20': { bg: '#e9d5ff', border: '#7c3aed', accent: '#a78bfa', ink: '#4c1d95' },
  '£10': { bg: '#fde68a', border: '#d97706', accent: '#fbbf24', ink: '#78350f' },
  '£5': { bg: '#a7f3d0', border: '#059669', accent: '#34d399', ink: '#064e3b' },
};

const FLOOD_RISE_MS = 1350; // Rapid tsunami wall surging up to submerge 100% of screen
const DRAIN_START_OFFSET_MS = 850; // Begin gentle recede right before the end of 10s

export const CashTsunamiCelebration: React.FC<CashTsunamiCelebrationProps> = ({
  event,
  durationMs,
  isFadingOut,
  onDismiss,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const [isCrashing, setIsCrashing] = useState<boolean>(true);

  useEffect(() => {
    const startTime = performance.now();

    const crashTimer = setTimeout(() => {
      setIsCrashing(false);
    }, 2400);

    const countdownInterval = setInterval(() => {
      const elapsed = performance.now() - startTime;
      const remaining = Math.max(0, durationMs - elapsed);
      setSecondsLeft(Math.max(1, Math.ceil(remaining / 1000)));
    }, 150);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || prefersReducedMotion) {
      return () => {
        clearTimeout(crashTimer);
        clearInterval(countdownInterval);
      };
    }

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const denoms: BanknoteParticle['denom'][] = ['£50', '£50', '£20', '£20', '£10', '£5'];
    const noteCount = Math.min(150, Math.max(85, Math.floor((width * height) / 9500)));
    const coinCount = Math.min(120, Math.max(65, Math.floor((width * height) / 12000)));

    const notes: BanknoteParticle[] = Array.from({ length: noteCount }, () => {
      const depth = 0.55 + Math.random() * 0.65;
      return {
        x: Math.random() * (width + 240) - 120,
        y: height + Math.random() * height * 0.8,
        vx: (2.2 + Math.random() * 5.2) * (Math.random() > 0.2 ? 1 : -0.6) * depth,
        vy: -(1.2 + Math.random() * 3.8) * depth,
        width: (68 + Math.random() * 24) * depth,
        height: (36 + Math.random() * 12) * depth,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.08,
        flutterPhase: Math.random() * Math.PI * 2,
        flutterSpeed: 0.06 + Math.random() * 0.08,
        denom: denoms[Math.floor(Math.random() * denoms.length)],
        depth,
      };
    });

    const coins: CoinParticle[] = Array.from({ length: coinCount }, () => {
      const depth = 0.5 + Math.random() * 0.7;
      return {
        x: Math.random() * width,
        y: height + Math.random() * height * 0.6,
        vx: (1.5 + Math.random() * 4.5) * depth,
        vy: -(1.8 + Math.random() * 4.2) * depth,
        radius: (11 + Math.random() * 8) * depth,
        spinPhase: Math.random() * Math.PI * 2,
        spinSpeed: 0.08 + Math.random() * 0.14,
        label: Math.random() > 0.45 ? '£2' : '£1',
        depth,
      };
    });

    const bubbles: BubbleParticle[] = Array.from({ length: 80 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vy: -(1.4 + Math.random() * 3.6),
      vx: 0.8 + Math.random() * 2.0,
      r: 2.5 + Math.random() * 8,
      alpha: 0.16 + Math.random() * 0.32,
    }));

    const drawBanknote = (n: BanknoteParticle) => {
      const palette = NOTE_PALETTES[n.denom];
      const flipScale = 0.45 + Math.abs(Math.cos(n.flutterPhase)) * 0.55;

      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(n.angle);
      ctx.scale(1, flipScale);

      const hw = n.width / 2;
      const hh = n.height / 2;

      // Note body
      ctx.fillStyle = palette.bg;
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, n.width, n.height, 4);
      ctx.fill();
      ctx.stroke();

      // Inner foil band
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(-hw + 6, -hh + 3, n.width * 0.24, n.height - 6);
      ctx.globalAlpha = 1;

      // Center medallion
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, n.width * 0.16, n.height * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Denomination text
      ctx.fillStyle = palette.ink;
      ctx.font = `900 ${Math.max(10, Math.round(n.height * 0.48))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.denom, 0, 1);

      ctx.restore();
    };

    const drawCoin = (c: CoinParticle) => {
      const spinX = Math.max(0.22, Math.abs(Math.cos(c.spinPhase)));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(spinX, 1);

      // Outer gold rim
      const rimGrad = ctx.createRadialGradient(-c.radius * 0.3, -c.radius * 0.3, 1, 0, 0, c.radius);
      rimGrad.addColorStop(0, '#fef9c3');
      rimGrad.addColorStop(0.55, '#facc15');
      rimGrad.addColorStop(1, '#a16207');

      ctx.fillStyle = rimGrad;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner silver/gold core for £2 vibe
      if (c.label === '£2') {
        ctx.fillStyle = '#e4e4e7';
        ctx.beginPath();
        ctx.arc(0, 0, c.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#713f12';
      ctx.font = `900 ${Math.max(8, Math.round(c.radius * 0.85))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, 0, 1);

      ctx.restore();
    };

    const drawWaveLayer = (
      baseY: number,
      amplitude: number,
      freq: number,
      phase: number,
      topColor: string,
      bottomColor: string,
      foamAlpha: number
    ) => {
      const grad = ctx.createLinearGradient(0, Math.max(0, baseY - amplitude), 0, height);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, bottomColor);

      ctx.beginPath();
      ctx.moveTo(0, height + 20);
      const step = 18;
      for (let x = 0; x <= width + step; x += step) {
        const y =
          baseY +
          Math.sin(x * freq + phase) * amplitude +
          Math.cos(x * freq * 0.55 - phase * 1.3) * (amplitude * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width + 20, height + 20);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // White frothy seafoam crest
      if (foamAlpha > 0) {
        ctx.beginPath();
        for (let x = 0; x <= width + step; x += step) {
          const y =
            baseY +
            Math.sin(x * freq + phase) * amplitude +
            Math.cos(x * freq * 0.55 - phase * 1.3) * (amplitude * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(236, 253, 245, ${foamAlpha})`;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const tSec = elapsed / 1000;
      ctx.clearRect(0, 0, width, height);

      // Compute flood water surface height:
      // 0..1.35s: surges violently from bottom (height) to above top (-90)
      // 1.35s..9.15s: 100% submerged with surging high-tide crests near top
      // 9.15s..10.0s: gently recedes downward
      const drainStart = durationMs - DRAIN_START_OFFSET_MS;
      let floodLevelY = -80;
      if (elapsed < FLOOD_RISE_MS) {
        const p = Math.min(1, elapsed / FLOOD_RISE_MS);
        const easeOutCubic = 1 - Math.pow(1 - p, 2.6);
        floodLevelY = height + 40 - (height + 130) * easeOutCubic;
      } else if (elapsed > drainStart) {
        const dp = Math.min(1, (elapsed - drainStart) / DRAIN_START_OFFSET_MS);
        const easeIn = Math.pow(dp, 1.8);
        floodLevelY = -80 + (height + 160) * easeIn;
      } else {
        // Gentle surging slosh at the top while fully flooded
        floodLevelY = -65 + Math.sin(tSec * 2.6) * 24;
      }

      // 1. Deep Emerald Cash Ocean Backdrop Wave
      drawWaveLayer(
        floodLevelY,
        34,
        0.0065,
        tSec * 4.4,
        'rgba(16, 185, 129, 0.94)',
        'rgba(6, 78, 59, 0.98)',
        0.85
      );

      // 2. Underwater Caustic Shimmer Rays (visible once screen is flooded)
      if (floodLevelY < height * 0.7) {
        ctx.save();
        for (let i = 0; i < 7; i++) {
          const rx = ((i * width) / 6 + Math.sin(tSec * 1.1 + i) * 90) % (width + 160) - 80;
          const rayGrad = ctx.createLinearGradient(rx, Math.max(0, floodLevelY), rx + 110, height);
          rayGrad.addColorStop(0, 'rgba(167, 243, 208, 0.22)');
          rayGrad.addColorStop(0.5, 'rgba(250, 204, 21, 0.08)');
          rayGrad.addColorStop(1, 'rgba(6, 78, 59, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(rx, Math.max(0, floodLevelY));
          ctx.lineTo(rx + 65, Math.max(0, floodLevelY));
          ctx.lineTo(rx + 185, height);
          ctx.lineTo(rx + 60, height);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Midground Turbulent Surge Wave
      drawWaveLayer(
        floodLevelY + 55,
        28,
        0.0085,
        -tSec * 3.6 + 1.4,
        'rgba(5, 150, 105, 0.62)',
        'rgba(4, 47, 46, 0.72)',
        0.5
      );

      // 4. Rising Foam Bubbles
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.y += b.vy;
        b.x += b.vx + Math.sin(tSec * 3 + i) * 0.7;
        if (b.y < Math.max(-20, floodLevelY)) {
          b.y = height + 10 + Math.random() * 40;
          b.x = Math.random() * width;
        }
        if (b.x > width + 20) b.x = -20;

        if (b.y > floodLevelY) {
          ctx.fillStyle = `rgba(236, 253, 245, ${b.alpha})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Tumbling UK Banknotes Surge
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const currentSurge = elapsed < FLOOD_RISE_MS ? 2.4 : 1.0;
        n.x += n.vx * currentSurge + Math.sin(tSec * 2.8 + i) * 1.4;
        n.y += n.vy * currentSurge + Math.cos(tSec * 2.2 + i * 0.7) * 1.1;
        n.angle += n.spin;
        n.flutterPhase += n.flutterSpeed;

        // Wrap particles continuously across the flooded viewport
        if (n.x > width + 110) n.x = -110;
        if (n.x < -120) n.x = width + 100;
        if (n.y < Math.max(-90, floodLevelY - 40)) {
          n.y = height + 40 + Math.random() * 90;
          n.x = Math.random() * width;
        }
        if (n.y > height + 160 && elapsed >= FLOOD_RISE_MS) {
          n.y = Math.max(0, floodLevelY) + Math.random() * height;
        }

        if (n.y >= floodLevelY - 35) {
          drawBanknote(n);
        }
      }

      // 6. Swirling Gold £1 / £2 Coins
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        const surge = elapsed < FLOOD_RISE_MS ? 2.2 : 1.0;
        c.x += c.vx * surge;
        c.y += c.vy * surge + Math.sin(tSec * 4 + i) * 0.9;
        c.spinPhase += c.spinSpeed;

        if (c.x > width + 50) c.x = -50;
        if (c.y < Math.max(-50, floodLevelY - 25)) {
          c.y = height + 30 + Math.random() * 80;
          c.x = Math.random() * width;
        }

        if (c.y >= floodLevelY - 20) {
          drawCoin(c);
        }
      }

      // 7. Foreground Rolling White-Capped Crest Wave sweeping across the lower third
      drawWaveLayer(
        Math.max(floodLevelY + 110, height * 0.76 + Math.sin(tSec * 2.4) * 32),
        26,
        0.011,
        tSec * 5.8,
        'rgba(16, 185, 129, 0.35)',
        'rgba(6, 78, 59, 0.55)',
        0.55
      );

      if (elapsed < durationMs) {
        animId = requestAnimationFrame(tick);
      }
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      clearTimeout(crashTimer);
      clearInterval(countdownInterval);
      window.removeEventListener('resize', resize);
    };
  }, [event.id, event.timestamp, durationMs]);

  return (
    <div
      id="cash-tsunami-celebration"
      role="status"
      aria-live="assertive"
      className={`fixed inset-0 z-[210] transition-opacity duration-500 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${isCrashing ? 'tsunami-rumble' : ''}`}
    >
      {/* Full-Screen Cash Tsunami Flood Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-[212] pointer-events-none"
      />

      {/* Floating Hero Celebration Card bobbing on the cash flood */}
      <div className="fixed inset-0 z-[220] flex flex-col items-center justify-center p-4 pointer-events-none">
        <div className="tsunami-bob pointer-events-auto w-full max-w-lg rounded-3xl bg-zinc-950/88 backdrop-blur-md border-2 border-emerald-400 shadow-[0_24px_90px_-10px_rgba(16,185,129,0.85)] ring-4 ring-amber-300/35 px-6 py-6 sm:px-8 sm:py-7 text-center text-white relative overflow-hidden">
          {/* Shimmer sweep */}
          <div className="fanfare-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-300/20 to-transparent" />

          <div className="relative z-10 space-y-2.5">
            <div className="inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs sm:text-sm font-black uppercase tracking-widest">
              <Waves className="w-4 h-4 text-emerald-300 animate-bounce" />
              <span>CASH TSUNAMI • £1,500+ FLOOD!</span>
              <Waves className="w-4 h-4 text-emerald-300 animate-bounce" />
            </div>

            <div className="text-5xl sm:text-6xl font-black tabular-nums tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-emerald-200 via-yellow-200 to-amber-400 drop-shadow">
              {event.amount !== undefined
                ? `£${event.amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '£1,500+'}
            </div>

            <div className="flex items-center justify-center gap-2 text-sm sm:text-base font-extrabold text-white">
              <span
                className="w-3.5 h-3.5 rounded-full ring-2 ring-white/40 shrink-0"
                style={{ backgroundColor: event.vendorColor }}
              />
              <span>{event.vendorName}</span>
            </div>

            {event.itemDescription && (
              <p className="text-xs sm:text-sm font-semibold text-emerald-100/90 truncate max-w-md mx-auto">
                {event.itemDescription}
              </p>
            )}

            <div className="pt-2 flex items-center justify-center gap-3 text-[11px] font-bold text-emerald-200/80">
              <span className="tabular-nums px-2.5 py-1 rounded-lg bg-emerald-950/90 border border-emerald-500/30">
                Tsunami Flood • {secondsLeft}s
              </span>
              <button
                type="button"
                id="btn-dismiss-cash-tsunami"
                onClick={onDismiss}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 transition-colors cursor-pointer"
                aria-label="Skip cash tsunami celebration"
              >
                <X className="w-3.5 h-3.5" />
                <span>Skip</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
