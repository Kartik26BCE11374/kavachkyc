import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../../lib/motion";

interface Node3 {
  x: number;
  y: number;
  z: number;
  size: number;
  drift: number;
  phase: number;
}

interface Edge {
  a: number;
  b: number;
  packets: number[];
}

interface Props {
  className?: string;
  nodes?: number;
  packets?: number;
  interactive?: boolean;
  opacity?: number;
}

const TAU = Math.PI * 2;

/**
 * A projected 3D transaction network: institutions as nodes, tokenised flows as edges,
 * settlement packets travelling along them. Hand-rolled canvas — no WebGL payload — and it
 * parks itself whenever the tab is hidden or the canvas leaves the viewport.
 */
export default function NetworkField({
  className,
  nodes = 54,
  packets = 26,
  interactive = true,
  opacity = 1,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const styles = getComputedStyle(wrap);
    const accent = styles.getPropertyValue("--accent").trim() || "#22d3ee";
    const accent2 = styles.getPropertyValue("--accent-2").trim() || "#818cf8";

    let width = 0;
    let height = 0;
    let dpr = 1;

    const graph: Node3[] = [];
    // Deterministic-ish scatter: a fibonacci sphere, flattened on Y for a disc-like field.
    for (let i = 0; i < nodes; i += 1) {
      const t = (i + 0.5) / nodes;
      const phi = Math.acos(1 - 2 * t);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      graph.push({
        x: Math.cos(theta) * Math.sin(phi),
        y: Math.sin(theta) * Math.sin(phi) * 0.52,
        z: Math.cos(phi),
        size: 0.9 + ((i * 37) % 11) / 9,
        drift: 0.12 + ((i * 13) % 7) / 26,
        phase: (i * 1.7) % TAU,
      });
    }

    const edges: Edge[] = [];
    for (let i = 0; i < graph.length; i += 1) {
      const a = graph[i];
      const near = graph
        .map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 }))
        .filter((e) => e.j !== i)
        .sort((p, q) => p.d - q.d)
        .slice(0, 2);
      for (const { j } of near) {
        if (j < i && edges.some((e) => e.a === j && e.b === i)) continue;
        edges.push({ a: i, b: j, packets: [] });
      }
    }

    const live = edges.slice(0, packets);
    for (const edge of live) edge.packets = [Math.random(), Math.random()];

    let rot = 0;
    let targetX = 0;
    let targetY = 0;
    let offsetX = 0;
    let offsetY = 0;
    let running = true;
    let visible = true;
    let frame = 0;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const project = (node: Node3) => {
      const scale = 0.62;
      const cosY = Math.cos(rot);
      const sinY = Math.sin(rot);
      const x1 = node.x * cosY - node.z * sinY;
      const z1 = node.x * sinY + node.z * cosY;
      const tilt = 0.38;
      const y2 = node.y * Math.cos(tilt) - z1 * Math.sin(tilt);
      const z2 = node.y * Math.sin(tilt) + z1 * Math.cos(tilt);
      const depth = 1 / (1.85 + z2 * 0.62);
      return {
        x: width / 2 + x1 * width * scale + offsetX * (1.4 - depth) * 26,
        y: height / 2 + y2 * height * scale + offsetY * (1.4 - depth) * 26,
        depth,
        z: z2,
      };
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const points = graph.map((node) => {
        const bob = reduced ? 0 : Math.sin(time * 0.0004 * node.drift * 6 + node.phase) * 0.03;
        return project({ ...node, y: node.y + bob });
      });

      // edges
      for (const edge of edges) {
        const p1 = points[edge.a];
        const p2 = points[edge.b];
        const alpha = Math.min(p1.depth, p2.depth) * 0.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = `rgba(148, 178, 210, ${(alpha * 0.5).toFixed(3)})`;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      // packets
      if (!reduced) {
        for (const edge of live) {
          const p1 = points[edge.a];
          const p2 = points[edge.b];
          for (const t of edge.packets) {
            const x = p1.x + (p2.x - p1.x) * t;
            const y = p1.y + (p2.y - p1.y) * t;
            const r = 1.15 + Math.min(p1.depth, p2.depth) * 1.5;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
            g.addColorStop(0, `${accent}dd`);
            g.addColorStop(0.45, `${accent}44`);
            g.addColorStop(1, "transparent");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, r * 5, 0, TAU);
            ctx.fill();
          }
        }
      }

      // nodes, far to near
      const order = points.map((p, i) => ({ p, i })).sort((a, b) => a.p.z - b.p.z);
      for (const { p, i } of order) {
        const node = graph[i];
        const r = node.size * p.depth * 7.5;
        const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
        halo.addColorStop(0, `${i % 5 === 0 ? accent2 : accent}${Math.round(p.depth * 150).toString(16).padStart(2, "0")}`);
        halo.addColorStop(1, "transparent");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 4.2, 0, TAU);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, r * 0.42), 0, TAU);
        ctx.fillStyle = i % 7 === 0 ? accent2 : "rgba(232, 244, 255, 0.92)";
        ctx.fill();
      }
    };

    const step = (time: number) => {
      if (!running || !visible) return;
      if (!reduced) {
        rot += 0.00035;
        for (const edge of live) {
          edge.packets = edge.packets.map((t) => (t + 0.0016 + edge.packets.length * 0.0002) % 1);
        }
        offsetX += (targetX - offsetX) * 0.045;
        offsetY += (targetY - offsetY) * 0.045;
      }
      draw(time);
      if (!reduced) frame = requestAnimationFrame(step);
    };

    const onPointer = (e: PointerEvent) => {
      if (!interactive || reduced) return;
      const rect = wrap.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    resize();
    frame = requestAnimationFrame(step);

    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) draw(performance.now());
    });
    ro.observe(wrap);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !reduced) {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(step);
        }
      },
      { threshold: 0.02 }
    );
    io.observe(wrap);

    const onVisibility = () => {
      running = document.visibilityState === "visible";
      if (running && !reduced) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(step);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (interactive) window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [nodes, packets, interactive, reduced]);

  return (
    <div ref={wrapRef} className={className} style={{ opacity }} aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
