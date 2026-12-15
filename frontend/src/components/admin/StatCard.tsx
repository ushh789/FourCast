'use client';

import { Box, Card, Typography } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import { useCountUp } from './charts';

interface StatCardProps {
  label: string;
  value: number;
  icon: SvgIconComponent;
  gradient: string;
  hint?: string;
}

export function StatCard({ label, value, icon: Icon, gradient, hint }: StatCardProps) {
  const n = useCountUp(value);
  return (
    <Card
      sx={{
        position: 'relative',
        overflow: 'hidden',
        p: 2.5,
        transition: 'transform .25s ease, box-shadow .25s ease',
        '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 24px 44px -22px rgba(67,56,202,.4)' },
        '&::before': {
          content: '""',
          position: 'absolute',
          width: 130,
          height: 130,
          right: -40,
          top: -50,
          borderRadius: '50%',
          backgroundImage: gradient,
          opacity: 0.16,
          filter: 'blur(4px)',
        },
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
          <Typography sx={{ fontSize: '2.2rem', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15, mt: 0.5 }}>
            {n.toLocaleString()}
          </Typography>
        </Box>
        <Box
          sx={{
            width: 44,
            height: 44,
            borderRadius: '14px',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            backgroundImage: gradient,
            boxShadow: '0 10px 20px -10px rgba(0,0,0,.4)',
          }}
        >
          <Icon fontSize="small" />
        </Box>
      </Box>
      {hint && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'success.main', fontWeight: 700 }}>
          {hint}
        </Typography>
      )}
    </Card>
  );
}
