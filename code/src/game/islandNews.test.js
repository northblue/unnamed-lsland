import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAND_NEWS, newsFor, readNewsIds } from './islandNews.js';
import { messages } from './messages.js';

test('each island news item has a stable ID, a matching action and bilingual text', () => {
  assert.equal(new Set(ISLAND_NEWS.map(item => item.id)).size, ISLAND_NEWS.length);
  for (const {copy,action} of ISLAND_NEWS) {
    assert.ok(['fireworks','parrot','explorer','lagoon'].includes(action));
    for (const language of ['zh','en']) {
      const story = messages[language].news[copy];
      assert.ok(story.title && story.detail);
    }
  }
  const demo = newsFor(true).map(item=>item.copy);
  const member = newsFor(false).map(item=>item.copy);
  assert.ok(demo.includes('fireworks') && member.includes('fireworks'));
  assert.ok(demo.includes('chat') && !member.includes('chat'));
  assert.ok(member.includes('voice') && !demo.includes('voice'));
  assert.ok(member.includes('lagoon') && !demo.includes('lagoon'));
});

test('dismissed stories stay read without hiding future or unrelated stories', () => {
  const items = newsFor(true);
  const saved = JSON.stringify(items.map(item=>item.id));
  const future = [{id:'new'}, ...items];
  assert.deepEqual(readNewsIds(future, saved), items.map(item=>item.id));
  assert.deepEqual(readNewsIds(newsFor(false),saved), items.filter(item=>!item.audience).map(item=>item.id));
  for (const invalid of ['null','{','{}',null]) assert.deepEqual(readNewsIds(items,invalid),[]);
});
