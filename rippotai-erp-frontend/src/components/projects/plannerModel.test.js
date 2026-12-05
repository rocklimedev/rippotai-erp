import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesPlannerFloor, plannerLocationGroups, projectFloors, UNASSIGNED_FLOOR } from './plannerModel.js';

test('nests spaces under their saved floor and includes them when filtering the floor', () => {
  const locations = projectFloors([
    { id: 'outside', type: 'AREA', name: 'Outside' },
    { id: 'ground', type: 'FLOOR', name: 'Ground Floor', children: [
      { id: 'zone', type: 'ZONE', name: 'West', children: [{ id: 'kitchen', type: 'ROOM', name: 'Kitchen' }] },
    ] },
    { id: 'upper', type: 'FLOOR', name: 'First Floor', children: [{ id: 'bedroom', type: 'ROOM', name: 'Bedroom' }] },
    { id: 'legacy', type: 'ROOM', name: 'Imported space' },
  ]);
  const groups = plannerLocationGroups(locations);

  assert.deepEqual(groups.areas.map(({ id }) => id), ['outside']);
  assert.deepEqual(groups.floors.map(({ spaces }) => spaces.map(({ id }) => id)), [['kitchen'], ['bedroom']]);
  assert.deepEqual(groups.unplacedSpaces.map(({ id }) => id), ['legacy']);
  assert.equal(matchesPlannerFloor('kitchen', 'ground', locations), true);
  assert.equal(matchesPlannerFloor('ground', 'ground', locations), true);
  assert.equal(matchesPlannerFloor('bedroom', 'ground', locations), false);
  assert.equal(matchesPlannerFloor('legacy', UNASSIGNED_FLOOR, locations), false);
  assert.equal(matchesPlannerFloor(null, UNASSIGNED_FLOOR, locations), true);
});
