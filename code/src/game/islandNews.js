// Newest first. Give each new announcement a stable ID and add its copy to
// both languages in messages.js. Reordering or translating does not reset reads.
export const ISLAND_NEWS = [
  { id: '20270102-lagoon', copy: 'lagoon', action: 'lagoon', audience: 'member' },
  { id: '20270101-fireworks', copy: 'fireworks', action: 'fireworks' },
  { id: '20270101-explorer', copy: 'explorer', action: 'explorer' },
  { id: '20270101-demo-chat', copy: 'chat', action: 'parrot', audience: 'demo' },
  { id: '20270101-member-voice', copy: 'voice', action: 'parrot', audience: 'member' },
];

export function newsFor(isDemo) {
  return ISLAND_NEWS.filter(item => !item.audience || item.audience === (isDemo ? 'demo' : 'member'));
}

export function readNewsIds(items, saved) {
  try {
    const ids = JSON.parse(saved);
    return Array.isArray(ids) ? items.filter(item => ids.includes(item.id)).map(item => item.id) : [];
  } catch { return []; }
}
