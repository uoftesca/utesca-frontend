"use client";

import { type RefObject, useEffect, useId, useMemo, useState } from "react";
import { motion, useMotionValue, useReducedMotion } from "framer-motion";

type Point = { x: number; y: number };
type Segment = [Point, Point, Point, Point];

// Sampled from the mascot artwork.
const OUTLINE = "#8a0b0b";
const SKIN = "#ecdcdc";
const SUCKER = "#f7eeee";

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function cubic([p0, p1, p2, p3]: Segment, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

// Vertical tangents at every anchor give the S-curves between events. Anchors
// stacked in one column (phones) get a sideways wave between them instead.
function centerline(origin: Point, anchors: Point[], tailDir: number, wave: number): Point[] {
  const waypoints: Point[] = [];
  let last = origin;
  anchors.forEach((a, i) => {
    if (Math.abs(a.x - last.x) < 30 && a.y - last.y > 240) {
      waypoints.push({ x: a.x + (i % 2 ? -wave : wave), y: (a.y + last.y) / 2 });
    }
    waypoints.push(a);
    last = a;
  });

  const segments: Segment[] = [];
  let prev = origin;
  for (const a of waypoints) {
    const dy = (a.y - prev.y) / 2;
    segments.push([prev, { x: prev.x, y: prev.y + dy }, { x: a.x, y: a.y - dy }, a]);
    prev = a;
  }
  const end = { x: prev.x + tailDir * 90, y: prev.y + 200 };
  segments.push([prev, { x: prev.x, y: prev.y + 110 }, { x: end.x - tailDir * 10, y: end.y - 90 }, end]);
  segments.push([
    end,
    { x: end.x + tailDir * 8, y: end.y + 55 },
    { x: end.x + tailDir * 70, y: end.y + 50 },
    { x: end.x + tailDir * 55, y: end.y + 12 },
  ]);

  const points: Point[] = [];
  for (const seg of segments) {
    const n = Math.max(8, Math.ceil((dist(seg[0], seg[1]) + dist(seg[1], seg[2]) + dist(seg[2], seg[3])) / 5));
    for (let i = points.length ? 1 : 0; i <= n; i++) points.push(cubic(seg, i / n));
  }
  return points;
}

function shape(points: Point[], maxRadius: number) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + dist(points[i - 1], points[i]));
  const total = lengths[lengths.length - 1] || 1;

  const left: Point[] = [];
  const right: Point[] = [];
  const suckers: { x: number; y: number; r: number }[] = [];
  const highlight: Point[] = [];
  let nextSucker = 60;

  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const len = dist(a, b) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const r = 2.5 + (maxRadius - 2.5) * Math.pow(1 - lengths[i] / total, 0.6);

    left.push({ x: p.x + nx * r, y: p.y + ny * r });
    right.push({ x: p.x - nx * r, y: p.y - ny * r });
    if (r > 6) highlight.push({ x: p.x + nx * r * 0.45, y: p.y + ny * r * 0.45 });
    if (lengths[i] >= nextSucker && r > 6) {
      suckers.push({ x: p.x - nx * r * 0.45, y: p.y - ny * r * 0.45, r: r * 0.27 });
      nextSucker += Math.max(16, r * (r < 16 ? 1.6 : 0.95));
    }
  });

  const line = (pts: Point[]) => pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" L ");
  return {
    body: `M ${line(left)} L ${line([...right].reverse())} Z`,
    highlight: highlight.length > 1 ? `M ${line(highlight)}` : "",
    suckers,
  };
}

type Geometry = { width: number; height: number; origin: Point; anchors: Point[] };

/**
 * Runs from the element marked data-tentacle-origin through every visible
 * data-tentacle-anchor inside `containerRef`, then curls off past the last one.
 */
export default function Tentacle({
  containerRef,
  version,
  tailDir,
}: {
  containerRef: RefObject<HTMLElement | null>;
  version: number;
  tailDir: number;
}) {
  const [geo, setGeo] = useState<Geometry | null>(null);
  const clipId = useId();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const center = (node: Element): Point => {
        const r = node.getBoundingClientRect();
        return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
      };
      const origin = el.querySelector("[data-tentacle-origin]");
      const anchors = [...el.querySelectorAll("[data-tentacle-anchor]")]
        .filter((n) => n.getBoundingClientRect().width > 0)
        .map(center);
      setGeo({
        width: box.width,
        height: box.height,
        origin: origin ? center(origin) : { x: box.width / 2, y: 0 },
        anchors,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [containerRef, version]);

  const drawn = useMemo(() => {
    if (!geo) return null;
    const maxRadius = Math.min(38, Math.max(14, geo.width * 0.03));
    const wave = Math.min(24, geo.width * 0.04);
    return shape(centerline(geo.origin, geo.anchors, tailDir, wave), maxRadius);
  }, [geo, tailDir]);

  // The tip follows 80% of the way down the screen, so it grows as you scroll.
  const revealHeight = useMotionValue(0);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !geo) return;
    const update = () => {
      const target = window.innerHeight * 0.8 - el.getBoundingClientRect().top;
      revealHeight.set(
        reduceMotion ? geo.height : Math.min(geo.height, Math.max(geo.origin.y + 30, target)),
      );
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [containerRef, geo, reduceMotion, revealHeight]);

  if (!geo || !drawn) return null;

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 z-0 overflow-visible [filter:drop-shadow(0_10px_14px_rgba(90,10,10,0.18))]"
      width={geo.width}
      height={geo.height}
    >
      <defs>
        <clipPath id={clipId}>
          <motion.rect x={-200} y={0} width={geo.width + 400} height={revealHeight} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d={drawn.body} fill={SKIN} stroke={OUTLINE} strokeWidth={3} strokeLinejoin="round" />
        <path d={drawn.highlight} fill="none" stroke="white" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" />
        {drawn.suckers.map((s, i) => (
          <g key={i}>
            <circle cx={s.x} cy={s.y} r={s.r} fill={SUCKER} stroke={OUTLINE} strokeWidth={1.5} />
            <circle cx={s.x} cy={s.y} r={s.r * 0.45} fill="none" stroke={OUTLINE} strokeOpacity={0.45} strokeWidth={1} />
          </g>
        ))}
      </g>
    </svg>
  );
}
