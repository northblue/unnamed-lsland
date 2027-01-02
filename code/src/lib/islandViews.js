// Only fixed same-site destinations may be carried through sign-in.
export const PERSONAL_LAGOON = '/?view=lagoon';

export function loginDestination(mode, next) {
  if (mode === 'accounts' && next === '/members') return '/members';
  if (next === PERSONAL_LAGOON || next === '/fish-preview') return next;
  return '/';
}

// Only the route determines whether this is a personal game. Shared demo
// links can select an attraction but never a player or save.
export function islandEntry(isDemo, query) {
  if (!isDemo) return { start: 'main' };
  const view = query.get('view');
  if (query.get('fireworks') === '1' || view === 'fireworks') return { start: 'fireworks' };
  if (query.get('christmas') === '1') return { start: 'main', preview: 'christmas' };
  if (query.get('trees') === '1') return { start: 'main', preview: 'grove' };
  return { start: ['main', 'villa', 'tank', 'train'].includes(view) ? view : 'map' };
}
