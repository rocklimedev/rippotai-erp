import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_FLOORS, activePlannerView, availablePlannerViews, matchesPlannerFloor, plannerLocationGroups, plannerLocationOptions, projectFloors, UNASSIGNED_FLOOR, viewRows } from './plannerModel.js';

test('Design projects only expose Design and redirect stale Build or Procurement views', () => {
  const overview = { project: { planner_mode: 'DESIGN' }, planners: [{ type: 'PROJECT', procurement_items: [{ id: 'vendor' }] }] };
  assert.deepEqual(availablePlannerViews(overview), ['Design']);
  assert.equal(activePlannerView(overview, 'Build'), 'Design');
  assert.equal(activePlannerView(overview, 'Procurement'), 'Design');
  assert.deepEqual(viewRows(overview, 'Procurement'), []);
});

test('Build and unclassified projects keep all three planner sections', () => {
  for (const planner_mode of ['BUILD', null]) {
    const overview = { project: { planner_mode } };
    assert.deepEqual(availablePlannerViews(overview), ['Design', 'Build', 'Procurement']);
    assert.equal(activePlannerView(overview, 'pmc'), 'Build');
    assert.equal(activePlannerView(overview, 'vendor'), 'Procurement');
  }
});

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

test('nested areas appear in Areas rather than Floors and retain their floor context', () => {
  const locations = projectFloors([
    { id: 'outside', type: 'AREA', name: 'Outside' },
    { id: 'ground', type: 'FLOOR', name: 'Ground Floor', children: [
      { id: 'living', type: 'AREA', name: 'Living', children: [
        { id: 'lounge', type: 'ROOM', name: 'Lounge' },
      ] },
    ] },
    { id: 'upper', type: 'FLOOR', name: 'First Floor', children: [
      { id: 'upper-living', type: 'AREA', name: 'Living' },
    ] },
  ]);
  const groups = plannerLocationOptions(locations);
  assert.deepEqual(groups[0].options, [
    { id: 'outside', label: 'Outside' },
    { id: 'living', label: 'Living (Ground Floor)' },
    { id: 'upper-living', label: 'Living (First Floor)' },
    { id: 'lounge', label: 'Lounge (Ground Floor / Living)' },
  ]);
  assert.deepEqual(groups[1].options.map(({ id }) => id), ['ground', 'upper']);
  assert.equal(matchesPlannerFloor('living', 'ground', locations), true);
  assert.equal(matchesPlannerFloor('lounge', 'living', locations), true);
  assert.equal(matchesPlannerFloor('upper-living', 'living', locations), false);
});

test('Combined Area includes all assigned and unassigned rows while a single selection stays scoped', () => {
  const locations = projectFloors([
    { id: 'floor', type: 'FLOOR', children: [{ id: 'area', type: 'AREA' }] },
    { id: 'outside', type: 'AREA' },
  ]);
  const assignedIds = ['floor', 'area', 'outside', null];
  assert.deepEqual(assignedIds.filter((id) => matchesPlannerFloor(id, ALL_FLOORS, locations)), assignedIds);
  assert.deepEqual(assignedIds.filter((id) => matchesPlannerFloor(id, 'floor', locations)), ['floor', 'area']);
  assert.deepEqual(assignedIds.filter((id) => matchesPlannerFloor(id, 'area', locations)), ['area']);
  assert.deepEqual(assignedIds.filter((id) => matchesPlannerFloor(id, UNASSIGNED_FLOOR, locations)), [null]);
});
