"use client";

import { useEffect, useRef } from "react";
import s from "./landing.module.css";

/** Every person is one colour, here and across the page. */
const COLORS = ["#ffc845", "#5fb4ff", "#ff8a9f", "#46dba4"];
const PER = 11;
const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** Tangled voices go in on the left, one clean lane per person comes out on the right. */
export default function Threads({ lanes = true }: { lanes?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lines = Array.from({ length: COLORS.length * PER }, (_, i) => {
      const r = (n: number) => { const v = Math.sin(i * 91.7 + n * 47.3) * 4375.5; return v - Math.floor(v); };
      return { g: i % COLORS.length, k: Math.floor(i / COLORS.length), a: 0.35 + r(1) * 0.65, p: r(2) * 6.28, q: r(3) * 6.28, f: 1.4 + r(4) * 2.2, h: 3 + r(5) * 4, v: 0.25 + r(6) * 0.4 };
    });
    let w = 0, h = 0, frame = 0, seen = true;
    const mouse = { x: -999, y: 0 };

    function draw(ms: number) {
      const t = still ? 4 : ms / 1000;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const cx = w * 0.5, cy = h * 0.5;
      const step = Math.max(6, w / 150);
      for (const l of lines) {
        const lane = h * (0.125 + 0.25 * l.g) + (l.k - PER / 2) * 2.6;
        const gate = cy + (l.g - 1.5) * 9 + (l.k - PER / 2) * 1.2;
        const at = (x: number) => {
          if (x > cx) return lanes ? gate + (lane - gate) * ease((x - cx) / (w * 0.24)) : gate;
          const u = x / cx;
          const open = 1 - ease((u - 0.45) / 0.55);
          let y = Math.sin(u * l.f * 3.1 + l.p + t * l.v) * 0.3 + Math.sin(u * l.h * 2.3 + l.q - t * l.v * 1.4) * 0.17;
          y = cy + y * h * l.a * 1.35;
          const d = (x - mouse.x) / 110;
          y += (mouse.y - y) * 0.35 * Math.exp(-d * d) * (mouse.x > 0 ? 1 : 0);
          return gate + (y - gate) * open;
        };
        ctx.beginPath();
        for (let x = -step; x <= w + step; x += step) ctx.lineTo(x, at(x));
        ctx.strokeStyle = COLORS[l.g];
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        if (lanes) {
          // The untangled side glows.
          ctx.beginPath();
          for (let x = cx; x <= w + step; x += step) ctx.lineTo(x, at(x));
          ctx.globalAlpha = 0.45;
          ctx.stroke();
        }
        if (l.k % 4 === 0) {
          const x = ((t * 0.07 * (1 + l.v) + l.p) % 1) * w;
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(x, at(x), 1.9, 0, 6.29);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (!still && seen) frame = requestAnimationFrame(draw);
    }
    function size() {
      const ratio = Math.min(devicePixelRatio, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * ratio; canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (still) draw(0);
    }
    function move(e: PointerEvent) {
      const b = canvas.getBoundingClientRect();
      const inside = e.clientY > b.top && e.clientY < b.bottom;
      mouse.x = inside ? e.clientX - b.left : -999;
      mouse.y = e.clientY - b.top;
    }
    const resize = new ResizeObserver(size);
    resize.observe(canvas);
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(frame);
      if (seen) frame = requestAnimationFrame(draw);
    });
    view.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(frame); resize.disconnect(); view.disconnect(); window.removeEventListener("pointermove", move); };
  }, [lanes]);

  return <canvas ref={ref} className={s.threads} aria-hidden />;
}
