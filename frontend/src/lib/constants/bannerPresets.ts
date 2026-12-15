const unsplash = (id: string, w: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`;

const PHOTO_IDS: { id: string; label: string }[] = [
  { id: '1492684223066-81342ee5ff30', label: 'Confetti party' },
  { id: '1540575467063-178a50c2df87', label: 'Conference crowd' },
  { id: '1511578314322-379afb476865', label: 'Event hall' },
  { id: '1505373877841-8d25f7d46678', label: 'Keynote' },
  { id: '1514525253161-7a46d19cd819', label: 'Festival lights' },
  { id: '1531058020387-3be344556be6', label: 'Meetup' },
  { id: '1523580494863-6f3031224c94', label: 'Workshop' },
  { id: '1470229722913-7c0e2dbbafd3', label: 'Live concert' },
  { id: '1556761175-5973dc0f32e7', label: 'Casual talk' },
  { id: '1519671482749-fd09be7ccebf', label: 'Networking' },
  { id: '1475721027785-f74eccf877e2', label: 'Speaker' },
  { id: '1429962714451-bb934ecdc4ec', label: 'Crowd' },
];

/** Curated stock photos the user can pick instead of uploading their own. */
export const BANNER_PRESETS = PHOTO_IDS.map(({ id, label }) => ({
  label,
  url: unsplash(id, 1600),
  thumb: unsplash(id, 400),
}));
