import test from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination, PERSONAL_LAGOON, islandEntry } from './islandViews.js';

test('login returns to the personal lagoon without following arbitrary next values', () => {
  for (const mode of ['accounts', 'shared']) {
    assert.equal(loginDestination(mode, '/?view=lagoon'), PERSONAL_LAGOON);
    assert.equal(loginDestination(mode, '/fish-preview'), '/fish-preview');
    for (const next of [null, '//example.org', 'https://example.org', '/?view=lagoon&user=B', '/demo/lagoon']) {
      assert.equal(loginDestination(mode, next), '/');
    }
  }
  assert.equal(loginDestination('accounts', '/members'), '/members');
  assert.equal(loginDestination('shared', '/members'), '/');
});

test('all personal links enter the player’s home, including the old opt-in URL', () => {
  for (const search of ['', 'view=lagoon', 'view=villa', 'view=train', 'view=tank', 'view=map', 'trees=1', 'fireworks=1', 'demo=1']) {
    assert.deepEqual(islandEntry(false, new URLSearchParams(search)), { start: 'main' });
  }
});

test('guest entry opens the map and preserves existing attraction links', () => {
  for (const [search, start] of [
    ['', 'map'], ['view=unknown', 'map'], ['accountId=other', 'map'], ['view=main', 'main'],
    ['view=villa', 'villa'], ['view=tank', 'tank'], ['view=train', 'train'],
    ['view=fireworks', 'fireworks'], ['fireworks=1', 'fireworks'],
  ]) {
    assert.deepEqual(islandEntry(true, new URLSearchParams(search)), { start });
  }
  assert.deepEqual(islandEntry(true, new URLSearchParams('christmas=1')), { start: 'main', preview: 'christmas' });
  assert.deepEqual(islandEntry(true, new URLSearchParams('trees=1')), { start: 'main', preview: 'grove' });
});
