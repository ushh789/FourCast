'use client';

import { useEffect, useState } from 'react';
import { Box, Typography, Tooltip } from '@mui/material';

export const CHART_COLORS = ['#6366f1', '#ec4899', '#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444'];

/** Counts up from 0 to `value` once. */
export function useCountUp(value: number, duration = 900) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return n;
}

export function BarChart({
  data,
  highlight,
  height = 190,
}: {
  data: { label: string; value: number; key: string }[];
  highlight?: string;
  height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: { xs: 0.75, md: 1.5 }, height: height + 28 }}>
      {data.map((d) => {
        const active = d.key === highlight;
        return (
          <Tooltip key={d.key} title={`${d.label}: ${d.value}`} arrow>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, cursor: 'default' }}>
              <Typography variant="caption" sx={{ fontWeight: 700, opacity: d.value ? 1 : 0.35 }}>
                {d.value}
              </Typography>
              <Box sx={{ width: '100%', height, display: 'flex', alignItems: 'flex-end' }}>
                <Box
                  sx={{
                    width: '100%',
                    height: `${Math.max(4, (d.value / max) * 100)}%`,
                    borderRadius: '10px 10px 6px 6px',
                    backgroundImage: active
                      ? 'linear-gradient(180deg, #ec4899, #8b5cf6)'
                      : 'linear-gradient(180deg, #818cf8, #6366f1)',
                    opacity: d.value ? 1 : 0.25,
                    transformOrigin: 'bottom',
                    animation: 'bar-grow .8s cubic-bezier(.2,.7,.2,1) both',
                    transition: 'filter .2s ease, transform .2s ease',
                    '&:hover': { filter: 'brightness(1.15)', transform: 'scaleY(1.03)' },
                  }}
                />
              </Box>
              <Typography variant="caption" color={active ? 'primary.main' : 'text.secondary'} sx={{ fontWeight: active ? 800 : 500 }}>
                {d.label}
              </Typography>
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}

export function Donut({ data }: { data: { name: string; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0) || 1;
  const stops = data
    .map((d, i) => {
      const before = data.slice(0, i).reduce((s, x) => s + x.count, 0);
      const from = (before / total) * 100;
      const to = ((before + d.count) / total) * 100;
      return `${CHART_COLORS[i % CHART_COLORS.length]} ${from}% ${to}%`;
    })
    .join(', ');

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
      <Box
        sx={{
          position: 'relative',
          width: 170,
          height: 170,
          borderRadius: '50%',
          flexShrink: 0,
          background: `conic-gradient(${stops || '#e5e7eb 0 100%'})`,
          animation: 'fade-up .6s ease both',
          '&::after': {
            content: '""',
            position: 'absolute',
            inset: 26,
            borderRadius: '50%',
            backgroundColor: 'background.paper',
          },
        }}
      >
        <Box sx={{ position: 'absolute', inset: 0, zIndex: 1, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1.6rem', lineHeight: 1 }}>{total === 1 && !data.length ? 0 : total}</Typography>
            <Typography variant="caption" color="text.secondary">events</Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1, minWidth: 140, flex: 1 }}>
        {data.map((d, i) => (
          <Box key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '4px', backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
            <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }} noWrap>{d.name}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{d.count}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ width: 38, textAlign: 'right' }}>
              {Math.round((d.count / total) * 100)}%
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export function Sparkline({ values, height = 90 }: { values: number[]; height?: number }) {
  const w = 400;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, height - 8 - (v / max) * (height - 22)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${height} L0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#spark-fill)" />
      <path d={line} fill="none" stroke="#8b5cf6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.5" fill="#8b5cf6" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
