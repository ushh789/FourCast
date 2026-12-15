/**
 * Event Info Section Component
 * Reusable section block for event details
 */

import { Box, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { SvgIconComponent } from '@mui/icons-material';

interface EventInfoSectionProps {
  icon: SvgIconComponent;
  title: string;
  children: ReactNode;
}

export function EventInfoSection({
  icon: Icon,
  title,
  children,
}: EventInfoSectionProps) {
  return (
    <Box sx={{ display: 'flex', gap: 2 }}>
      <Box
        sx={{
          width: 42,
          height: 42,
          flexShrink: 0,
          borderRadius: '14px',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          backgroundColor: 'rgba(91,91,240,.10)',
        }}
      >
        <Icon fontSize="small" />
      </Box>
      <Box flex={1} minWidth={0}>
        <Typography
          variant="caption"
          sx={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary' }}
        >
          {title}
        </Typography>
        <Box sx={{ mt: 0.5 }}>{children}</Box>
      </Box>
    </Box>
  );
}
