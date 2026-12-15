'use client';

import { useCallback, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  CloudUploadRounded,
  CheckCircleRounded,
  CloseRounded,
  PhotoLibraryRounded,
  LinkRounded,
  SwapHorizRounded,
} from '@mui/icons-material';
import { eventService } from '../../lib/api/eventService';
import { getErrorMessage } from '../../lib/utils/errorHandler';
import { BANNER_PRESETS } from '../../lib/constants/bannerPresets';

interface BannerPickerProps {
  value?: string;
  onChange: (url: string) => void;
}

type Source = 'upload' | 'gallery' | 'link';

const MAX_SIZE = 5 * 1024 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function BannerPicker({ value, onChange }: BannerPickerProps) {
  const [source, setSource] = useState<Source>('upload');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = useCallback(
    async (file: File) => {
      setError(null);
      if (!ACCEPTED.includes(file.type)) {
        setError('Use a PNG, JPG, WEBP or GIF image.');
        return;
      }
      if (file.size > MAX_SIZE) {
        setError('The image is larger than 5 MB.');
        return;
      }
      try {
        setUploading(true);
        onChange(await eventService.uploadBanner(file));
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setUploading(false);
      }
    },
    [onChange],
  );

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void upload(file);
  };

  const applyLink = () => {
    try {
      const url = new URL(linkDraft.trim());
      if (!/^https?:$/.test(url.protocol)) throw new Error();
      setError(null);
      onChange(url.toString());
      setLinkDraft('');
    } catch {
      setError('Enter a valid http(s) image link.');
    }
  };

  return (
    <Box>
      {/* Preview */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '20px',
          aspectRatio: '16 / 6',
          minHeight: 150,
          mb: 2,
          border: '1px solid',
          borderColor: 'divider',
          backgroundColor: 'action.hover',
          backgroundImage: value
            ? `linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,.45)), url("${value}")`
            : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {!value && (
          <Box
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              cursor: 'pointer',
              textAlign: 'center',
              p: 2,
              border: '2px dashed',
              borderColor: dragging ? 'primary.main' : 'divider',
              borderRadius: '20px',
              backgroundColor: dragging ? 'rgba(91,91,240,.08)' : 'transparent',
              transition: 'all .2s ease',
              '&:hover': { borderColor: 'primary.light', backgroundColor: 'rgba(91,91,240,.05)' },
            }}
          >
            {uploading ? (
              <CircularProgress size={32} />
            ) : (
              <>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '16px',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#fff',
                    backgroundImage: 'linear-gradient(135deg, #5b5bf0, #8b5cf6)',
                    boxShadow: '0 10px 22px -10px rgba(91,91,240,.8)',
                  }}
                >
                  <CloudUploadRounded />
                </Box>
                <Typography sx={{ fontWeight: 600 }}>
                  Drop an image here or click to upload
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  PNG, JPG, WEBP or GIF · up to 5 MB · wide images look best
                </Typography>
              </>
            )}
          </Box>
        )}

        {value && (
          <>
            <Box sx={{ position: 'absolute', top: 12, left: 12 }}>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1.25,
                  py: 0.5,
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#fff',
                  backgroundColor: 'rgba(16,185,129,.9)',
                }}
              >
                <CheckCircleRounded sx={{ fontSize: 15 }} /> Banner selected
              </Box>
            </Box>
            <Box sx={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 1 }}>
              <Tooltip title="Replace">
                <IconButton
                  size="small"
                  onClick={() => inputRef.current?.click()}
                  sx={{ color: '#fff', backgroundColor: 'rgba(15,23,42,.55)', backdropFilter: 'blur(6px)', '&:hover': { backgroundColor: 'rgba(15,23,42,.8)' } }}
                >
                  {uploading ? <CircularProgress size={18} color="inherit" /> : <SwapHorizRounded fontSize="small" />}
                </IconButton>
              </Tooltip>
              <Tooltip title="Remove">
                <IconButton
                  size="small"
                  onClick={() => onChange('')}
                  sx={{ color: '#fff', backgroundColor: 'rgba(15,23,42,.55)', backdropFilter: 'blur(6px)', '&:hover': { backgroundColor: 'rgba(239,68,68,.85)' } }}
                >
                  <CloseRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          </>
        )}
      </Box>

      <input
        ref={inputRef}
        type="file"
        hidden
        accept={ACCEPTED.join(',')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = '';
        }}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <ToggleButtonGroup
        exclusive
        size="small"
        value={source}
        onChange={(_, v: Source | null) => v && setSource(v)}
        sx={{
          mb: 2,
          '& .MuiToggleButton-root': {
            textTransform: 'none',
            fontWeight: 600,
            px: 2,
            borderRadius: '10px !important',
            border: '1px solid',
            borderColor: 'divider',
            mr: 1,
            '&.Mui-selected': { color: 'primary.main', backgroundColor: 'rgba(91,91,240,.12)', borderColor: 'primary.light' },
          },
        }}
      >
        <ToggleButton value="upload"><CloudUploadRounded sx={{ fontSize: 18, mr: 0.75 }} />Upload</ToggleButton>
        <ToggleButton value="gallery"><PhotoLibraryRounded sx={{ fontSize: 18, mr: 0.75 }} />Gallery</ToggleButton>
        <ToggleButton value="link"><LinkRounded sx={{ fontSize: 18, mr: 0.75 }} />Link</ToggleButton>
      </ToggleButtonGroup>

      {source === 'upload' && (
        <Button variant="outlined" startIcon={<CloudUploadRounded />} onClick={() => inputRef.current?.click()} disabled={uploading}>
          Choose file
        </Button>
      )}

      {source === 'gallery' && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', sm: 'repeat(4, minmax(0,1fr))' },
            gap: 1.5,
          }}
        >
          {BANNER_PRESETS.map((p) => {
            const selected = value === p.url;
            return (
              <Tooltip key={p.url} title={p.label}>
                <Box
                  onClick={() => onChange(p.url)}
                  sx={{
                    position: 'relative',
                    aspectRatio: '16 / 10',
                    borderRadius: '14px',
                    cursor: 'pointer',
                    backgroundImage: `url("${p.thumb}")`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    outline: '3px solid',
                    outlineColor: selected ? 'primary.main' : 'transparent',
                    outlineOffset: 2,
                    transition: 'transform .2s ease, outline-color .2s ease',
                    '&:hover': { transform: 'scale(1.04)' },
                  }}
                >
                  {selected && (
                    <CheckCircleRounded sx={{ position: 'absolute', top: 6, right: 6, color: '#fff', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,.5))' }} />
                  )}
                </Box>
              </Tooltip>
            );
          })}
        </Box>
      )}

      {source === 'link' && (
        <TextField
          fullWidth
          placeholder="https://example.com/banner.jpg"
          value={linkDraft}
          onChange={(e) => setLinkDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              applyLink();
            }
          }}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <Button size="small" variant="contained" onClick={applyLink} disabled={!linkDraft.trim()}>
                    Use
                  </Button>
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    </Box>
  );
}
