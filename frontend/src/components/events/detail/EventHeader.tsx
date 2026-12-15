/**
 * Event Header Component
 * Gradient hero with title, category and action buttons
 */

import { Box, Typography, Chip, Button, Stack } from '@mui/material';
import { EditRounded, DeleteOutlineRounded, ArrowBackRounded, SellRounded } from '@mui/icons-material';
import { Category } from '../../../types';
import { COVER_PATTERN, getEventGradient } from '../../../lib/utils/gradients';

interface EventHeaderProps {
  id: string;
  bannerUrl?: string | null;
  title: string;
  category?: Category | null;
  onEdit?: () => void;
  onDelete?: () => void;
  onBack?: () => void;
  showActions?: boolean;
}

const glassButton = {
  color: '#fff',
  backgroundColor: 'rgba(255,255,255,.18)',
  border: '1px solid rgba(255,255,255,.35)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  '&:hover': { backgroundColor: 'rgba(255,255,255,.3)', borderColor: 'rgba(255,255,255,.6)' },
};

export function EventHeader({
  id,
  bannerUrl,
  title,
  category,
  onEdit,
  onDelete,
  onBack,
  showActions = true,
}: EventHeaderProps) {
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '28px',
        color: '#fff',
        p: { xs: 3, md: 5 },
        minHeight: bannerUrl ? 340 : 260,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 4,
        backgroundImage: bannerUrl
          ? `linear-gradient(180deg, rgba(15,23,42,.35) 0%, rgba(15,23,42,.78) 100%), url("${bannerUrl}"), ${getEventGradient(id)}`
          : `${COVER_PATTERN}, ${getEventGradient(id)}`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        boxShadow: '0 30px 60px -30px rgba(15,23,42,.45)',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5}>
        {onBack ? (
          <Button startIcon={<ArrowBackRounded />} onClick={onBack} size="small" variant="outlined" sx={glassButton}>
            Back to events
          </Button>
        ) : (
          <span />
        )}

        {showActions && (onEdit || onDelete) && (
          <Stack direction="row" spacing={1}>
            {onEdit && (
              <Button startIcon={<EditRounded />} onClick={onEdit} size="small" variant="outlined" sx={glassButton}>
                Edit
              </Button>
            )}
            {onDelete && (
              <Button
                startIcon={<DeleteOutlineRounded />}
                onClick={onDelete}
                size="small"
                variant="outlined"
                sx={{ ...glassButton, '&:hover': { backgroundColor: 'rgba(239,68,68,.55)', borderColor: 'rgba(255,255,255,.6)' } }}
              >
                Delete
              </Button>
            )}
          </Stack>
        )}
      </Stack>

      <Box>
        {category && (
          <Chip
            icon={<SellRounded style={{ color: '#fff' }} />}
            label={category.name}
            sx={{
              mb: 2,
              color: '#fff',
              backgroundColor: 'rgba(255,255,255,.2)',
              border: '1px solid rgba(255,255,255,.35)',
              backdropFilter: 'blur(8px)',
            }}
          />
        )}
        <Typography
          variant="h1"
          component="h1"
          sx={{ color: '#fff', fontSize: { xs: '2rem', md: '3rem' }, textShadow: '0 4px 24px rgba(0,0,0,.18)' }}
        >
          {title}
        </Typography>
      </Box>
    </Box>
  );
}
