export type Candle = {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export function generateCandles(base: number, change: number, seed: number, count = 40): Candle[] {
  const candles: Candle[] = [];
  let prevClose = base * (1 - change / 100);
  let phase = seed;

  for (let i = 0; i < count; i++) {
    const trend = (base - prevClose) * 0.15;
    const noise = Math.sin(phase * 1.7) * (base * 0.008) + Math.cos(phase * 0.9) * (base * 0.005);
    const open = prevClose;
    const close = open + trend + noise;
    const wickRange = Math.abs(noise) + base * 0.003 + Math.sin(phase * 2.3) * (base * 0.004);
    const high = Math.max(open, close) + Math.abs(wickRange);
    const low = Math.min(open, close) - Math.abs(wickRange);
    const volume = Math.abs(close - open) / (base * 0.005) * 1000 + 500 + Math.sin(phase) * 300;
    candles.push({
      open: Math.max(0, open),
      high: Math.max(0, high),
      low: Math.max(0, low),
      close: Math.max(0, close),
      volume: Math.max(100, volume),
    });
    prevClose = close;
    phase += 1.3;
  }

  // Force the last close to match the live price
  if (candles.length > 0) {
    const last = candles[candles.length - 1];
    const diff = base - last.close;
    last.close = base;
    last.high = Math.max(last.high, base);
    last.low = Math.min(last.low, base);
    if (diff > 0) last.open = Math.min(last.open, base - diff * 0.5);
  }

  return candles;
}

export function CandlestickChart({
  candles,
  width = 800,
  height = 300,
}: {
  candles: Candle[];
  width: number;
  height: number;
}) {
  if (candles.length < 2) return null;

  const padding = { top: 20, right: 8, bottom: 48, left: 8 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const volH = 40;
  const priceH = chartH - volH - 8;

  const allPrices = candles.flatMap((c) => [c.high, c.low]);
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  const priceRange = maxPrice - minPrice || 1;
  const padPrice = priceRange * 0.08;
  const yMin = minPrice - padPrice;
  const yMax = maxPrice + padPrice;
  const yRange = yMax - yMin;

  const maxVol = Math.max(...candles.map((c) => c.volume));

  const candleW = chartW / candles.length;
  const bodyW = Math.max(3, candleW * 0.6);

  function priceToY(p: number): number {
    return padding.top + priceH - ((p - yMin) / yRange) * priceH;
  }

  function volToY(v: number): number {
    return padding.top + priceH + 8 + volH - (v / maxVol) * volH;
  }

  // Grid lines
  const gridLines = 5;
  const gridPrices: number[] = [];
  for (let i = 0; i <= gridLines; i++) {
    gridPrices.push(yMin + (yRange * i) / gridLines);
  }

  // Time labels (every ~8 candles)
  const labelStep = Math.ceil(candles.length / 6);
  const timeLabels: { x: number; label: string }[] = [];
  for (let i = 0; i < candles.length; i += labelStep) {
    const x = padding.left + i * candleW + candleW / 2;
    const minsAgo = (candles.length - i) * 15;
    const label = minsAgo >= 60 ? `${Math.floor(minsAgo / 60)}h` : `${minsAgo}m`;
    timeLabels.push({ x, label });
  }

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} className="overflow-visible" preserveAspectRatio="none">
      {/* Price grid */}
      {gridPrices.map((p, i) => {
        const y = priceToY(p);
        return (
          <g key={`grid-${i}`}>
            <line x1={padding.left} y1={y} x2={padding.left + chartW} y2={y} stroke="rgba(51,65,85,0.25)" strokeWidth="1" strokeDasharray="2 4" />
            <text x={padding.left + 2} y={y - 3} fill="rgba(100,116,139,0.6)" fontSize="10" fontFamily="monospace">
              {p >= 100 ? p.toFixed(1) : p.toFixed(4)}
            </text>
          </g>
        );
      })}

      {/* Volume bars */}
      {candles.map((c, i) => {
        const x = padding.left + i * candleW + (candleW - bodyW) / 2;
        const yTop = volToY(c.volume);
        const yBot = padding.top + priceH + 8 + volH;
        const isUp = c.close >= c.open;
        return (
          <rect
            key={`vol-${i}`}
            x={x}
            y={yTop}
            width={bodyW}
            height={Math.max(0, yBot - yTop)}
            fill={isUp ? 'rgba(16,185,129,0.18)' : 'rgba(244,63,94,0.18)'}
          />
        );
      })}

      {/* Volume divider */}
      <line x1={padding.left} y1={padding.top + priceH + 4} x2={padding.left + chartW} y2={padding.top + priceH + 4} stroke="rgba(51,65,85,0.3)" strokeWidth="1" />

      {/* Candles */}
      {candles.map((c, i) => {
        const x = padding.left + i * candleW + candleW / 2;
        const bodyX = x - bodyW / 2;
        const isUp = c.close >= c.open;
        const color = isUp ? '#10b981' : '#f43f5e';
        const yHigh = priceToY(c.high);
        const yLow = priceToY(c.low);
        const yOpen = priceToY(c.open);
        const yClose = priceToY(c.close);
        const bodyTop = Math.min(yOpen, yClose);
        const bodyH = Math.max(1, Math.abs(yClose - yOpen));

        return (
          <g key={`candle-${i}`}>
            {/* Wick */}
            <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1.5" strokeLinecap="round" />
            {/* Body */}
            <rect
              x={bodyX}
              y={bodyTop}
              width={bodyW}
              height={bodyH}
              fill={isUp ? color : color}
              opacity={isUp ? 0.9 : 0.9}
              rx={1}
            />
            {isUp && (
              <rect
                x={bodyX}
                y={bodyTop}
                width={bodyW}
                height={bodyH}
                fill="rgba(16,185,129,0.15)"
                rx={1}
              />
            )}
          </g>
        );
      })}

      {/* Time labels */}
      {timeLabels.map((t, i) => (
        <text key={`time-${i}`} x={t.x} y={height - 8} fill="rgba(100,116,139,0.5)" fontSize="10" fontFamily="monospace" textAnchor="middle">
          {t.label}
        </text>
      ))}

      {/* Last price line */}
      {candles.length > 0 && (() => {
        const last = candles[candles.length - 1];
        const y = priceToY(last.close);
        const isUp = last.close >= last.open;
        return (
          <g>
            <line x1={padding.left} y1={y} x2={padding.left + chartW} y2={y} stroke={isUp ? '#10b981' : '#f43f5e'} strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
            <rect x={padding.left + chartW - 52} y={y - 9} width="48" height="18" fill={isUp ? '#10b981' : '#f43f5e'} rx={3} />
            <text x={padding.left + chartW - 28} y={y + 4} fill="white" fontSize="10" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
              {last.close >= 100 ? last.close.toFixed(1) : last.close.toFixed(4)}
            </text>
          </g>
        );
      })()}
    </svg>
  );
}
