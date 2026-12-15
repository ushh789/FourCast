/**
 * Event Metadata Component
 * Displays creation/update timestamps and creator information
 */

import { Stack, Box, Typography, Avatar } from '@mui/material';
import { UserProfile } from '../../../types';
import { formatFullDateTime } from '../../../lib/utils/dateFormatter';

interface EventMetadataProps {
  createdAt: string;
  updatedAt: string;
  createdBy?: UserProfile;
}

export function EventMetadata({
  createdAt,
  updatedAt,
  createdBy,
}: EventMetadataProps) {
  const initials = createdBy
    ? `${createdBy.firstName?.[0] ?? ''}${createdBy.lastName?.[0] ?? ''}`.toUpperCase()
    : '';

  return (
    <Box>
      {createdBy && (
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2.5 }}>
          <Avatar
            sx={{
              width: 44,
              height: 44,
              fontWeight: 700,
              backgroundImage: 'linear-gradient(135deg, #6366f1, #d946ef)',
            }}
          >
            {initials}
          </Avatar>
          <Box minWidth={0}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Organizer
            </Typography>
            <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }}>
              {createdBy.firstName} {createdBy.lastName}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap display="block">
              {createdBy.email}
            </Typography>
          </Box>
        </Stack>
      )}

      <Box>
        <Typography variant="caption" color="text.secondary" display="block">
          Created {formatFullDateTime(createdAt)}
        </Typography>
        <Typography variant="caption" color="text.secondary" display="block">
          Updated {formatFullDateTime(updatedAt)}
        </Typography>
      </Box>
    </Box>
  );
}
