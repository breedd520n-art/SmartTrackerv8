type Point = { x: number; y: number };

export function Sparkline({
  points,
  positive,
  width = 80,
  height = 28,
  strokeWidth = 1.5,
}: {
  points: number[];
  positive: boolean;
  width?: number;
  height?: number;
  strokeWidth?: number;
}) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const step = width / (points.length - 1);

  const coords: Point[] = points.map((p, i) => ({
    x: i * step,
    y: height - ((p - min) / range) * (height - 4) - 2,
  }));

  const path = coords
    .map((c, i) => (i === 0 ? `M ${c.x},${c.y}` : `L ${c.x},${c.y}`))
    .join(' ');

  const areaPath = `${path} L ${width},${height} L 0,height Z`;
  const stroke = positive ? '#10b981' : '#f43f5e';
  const fillId = positive ? 'spark-up' : 'spark-down';

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.25" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${fillId})`} />
      <path d={path} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function makeSparkSeries(base: number, change: number, seed: number, count = 24): number[] {
  const points: number[] = [];
  let val = base * (1 - change / 100);
  const target = base;
  for (let i = 0; i < count; i++) {
    const noise = Math.sin(i * 1.3 + seed) * (base * 0.004);
    const drift = (target - val) * 0.12;
    val += drift + noise;
    points.push(val);
  }
  points.push(base);
  return points;
}

export function makeDetailedSeries(base: number, change: number, seed: number, count = 60): number[] {
  const points: number[] = [];
  let val = base * (1 - change / 100);
  const target = base;
  for (let i = 0; i < count; i++) {
    const noise = Math.sin(i * 0.7 + seed) * (base * 0.006) + Math.cos(i * 1.9 + seed * 2) * (base * 0.003);
    const drift = (target - val) * 0.06;
    val += drift + noise;
    points.push(val);
  }
  points.push(base);
  return points;
}
