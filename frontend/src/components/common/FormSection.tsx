import { Box, Typography, Divider } from '@mui/material';
import { ReactNode } from 'react';

interface FormSectionProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  showDivider?: boolean;
  step?: number;
}

export function FormSection({
  title,
  subtitle,
  children,
  showDivider = false,
  step,
}: FormSectionProps) {
  return (
    <Box>
      {title && (
        <Box sx={{ mb: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          {step !== undefined && (
            <Box
              sx={{
                width: 30,
                height: 30,
                borderRadius: '10px',
                display: 'grid',
                placeItems: 'center',
                fontSize: 14,
                fontWeight: 800,
                color: '#fff',
                backgroundImage: 'linear-gradient(135deg, #5b5bf0, #8b5cf6)',
                boxShadow: '0 6px 14px -6px rgba(91,91,240,.7)',
              }}
            >
              {step}
            </Box>
          )}
          <Box>
            <Typography variant="h5">{title}</Typography>
            {subtitle && (
              <Typography variant="body2" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
        </Box>
      )}
      {children}
      {showDivider && <Divider sx={{ my: 3 }} />}
    </Box>
  );
}
