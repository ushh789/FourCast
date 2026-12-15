/**
 * Event Filters Component
 * Provides filtering and sorting controls for events list
 */

'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  TextField,
  MenuItem,
  Select,
  FormControl,
  Button,
  InputAdornment,
  Paper,
  Chip,
} from '@mui/material';
import { SearchRounded, CloseRounded, UpcomingRounded, SwapVertRounded, SellOutlined } from '@mui/icons-material';
import { EventFilters as EventFiltersType } from '../../types';
import { useCategories } from '../../hooks/api';

interface EventFiltersProps {
  filters: EventFiltersType;
  onFiltersChange: (filters: EventFiltersType) => void;
  onClearFilters: () => void;
}

const pillSx = (active: boolean) => ({
  height: 36,
  px: 0.5,
  fontSize: 14,
  flexShrink: 0,
  transition: 'all .2s ease',
  ...(active
    ? {
        color: '#fff',
        border: 'none',
        backgroundImage: 'linear-gradient(135deg, #5b5bf0, #8b5cf6)',
        boxShadow: '0 8px 18px -8px rgba(91,91,240,.8)',
        '&:hover': { backgroundImage: 'linear-gradient(135deg, #4f4fe0, #7c3aed)' },
      }
    : { borderColor: 'divider', backgroundColor: 'background.paper', color: 'text.primary' }),
});

const selectSx = {
  '& .MuiSelect-select': { py: '12px !important', fontWeight: 500 },
};

export function EventFilters({
  filters,
  onFiltersChange,
  onClearFilters,
}: EventFiltersProps) {
  const { data: categories } = useCategories();
  const [searchValue, setSearchValue] = useState(filters.search || '');

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== filters.search) {
        onFiltersChange({ ...filters, search: searchValue || undefined });
      }
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchValue]);

  const handleChange = (key: keyof EventFiltersType, value: string | undefined) => {
    onFiltersChange({ ...filters, [key]: value || undefined });
  };

  const upcoming = !!filters.startDate;
  const toggleUpcoming = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    handleChange('startDate', upcoming ? undefined : today.toISOString());
  };

  // Sorting by soonest date and "upcoming only" are the defaults, not active filters.
  const hasActiveFilters =
    filters.search ||
    filters.categoryId ||
    filters.endDate ||
    (filters.sortBy && filters.sortBy !== 'date') ||
    (filters.sortOrder && filters.sortOrder !== 'asc');

  const pills = (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        overflowX: 'auto',
        pb: 1.5,
        mb: 2,
        '&::-webkit-scrollbar': { display: 'none' },
        scrollbarWidth: 'none',
      }}
    >
      <Chip
        icon={<UpcomingRounded style={{ fontSize: 18 }} />}
        label="Upcoming only"
        clickable
        onClick={toggleUpcoming}
        variant={upcoming ? 'filled' : 'outlined'}
        sx={{
          ...pillSx(upcoming),
          mr: 1,
          '& .MuiChip-icon': { color: upcoming ? '#fff' : 'text.secondary' },
        }}
      />
      <Box sx={{ width: '1px', flexShrink: 0, my: 0.75, backgroundColor: 'divider' }} />
      <Chip
        label="All"
        clickable
        onClick={() => handleChange('categoryId', undefined)}
        color={!filters.categoryId ? 'primary' : 'default'}
        variant={!filters.categoryId ? 'filled' : 'outlined'}
        sx={pillSx(!filters.categoryId)}
      />
      {categories?.content.map((category) => {
        const active = filters.categoryId === category.id;
        return (
          <Chip
            key={category.id}
            label={category.name}
            clickable
            onClick={() => handleChange('categoryId', active ? undefined : category.id)}
            variant={active ? 'filled' : 'outlined'}
            sx={pillSx(active)}
          />
        );
      })}
    </Box>
  );

  return (
    <>
    {pills}
    <Paper
      sx={{
        p: 1.5,
        mt: 0,
        mb: 4,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1.5,
        alignItems: 'center',
        borderRadius: '20px',
      }}
    >
      <Box sx={{ flex: { xs: '1 1 100%', md: '2 1 280px' } }}>
        <TextField
          fullWidth
          placeholder="Search events..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded sx={{ color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      <Box sx={{ flex: { xs: '1 1 100%', sm: '1 1 180px' } }}>
        <FormControl fullWidth>
          <Select
            displayEmpty
            value={filters.categoryId || ''}
            onChange={(e) => handleChange('categoryId', e.target.value)}
            startAdornment={
              <InputAdornment position="start">
                <SellOutlined sx={{ color: 'text.secondary', fontSize: 20 }} />
              </InputAdornment>
            }
            sx={selectSx}
          >
            <MenuItem value="">All categories</MenuItem>
            {categories?.content.map((category) => (
              <MenuItem key={category.id} value={category.id}>
                {category.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Box sx={{ flex: { xs: '1 1 45%', sm: '1 1 140px' } }}>
        <FormControl fullWidth>
          <Select
            value={filters.sortBy || 'date'}
            onChange={(e) => handleChange('sortBy', e.target.value)}
            startAdornment={
              <InputAdornment position="start">
                <SwapVertRounded sx={{ color: 'text.secondary', fontSize: 20 }} />
              </InputAdornment>
            }
            sx={selectSx}
          >
            <MenuItem value="date">Date</MenuItem>
            <MenuItem value="title">Title</MenuItem>
            <MenuItem value="createdAt">Recently added</MenuItem>
          </Select>
        </FormControl>
      </Box>

      <Box sx={{ flex: { xs: '1 1 45%', sm: '1 1 130px' } }}>
        <FormControl fullWidth>
          <Select
            value={filters.sortOrder || 'asc'}
            onChange={(e) => handleChange('sortOrder', e.target.value)}
            sx={selectSx}
          >
            <MenuItem value="asc">Ascending</MenuItem>
            <MenuItem value="desc">Descending</MenuItem>
          </Select>
        </FormControl>
      </Box>

      {hasActiveFilters && (
        <Button
          variant="text"
          startIcon={<CloseRounded />}
          onClick={onClearFilters}
          sx={{ height: 48, px: 2, color: 'text.secondary' }}
        >
          Clear
        </Button>
      )}
    </Paper>
    </>
  );
}
