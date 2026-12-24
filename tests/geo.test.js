import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineMeters,
  bearingDegrees,
  angularDifference,
  compassLabel,
  formatDistanceMeters
} from '../public/js/geo.js';

test('haversineMeters räknar avstånd', () => {
  // En latitudgrad är cirka 111,2 km.
  const d = haversineMeters(59, 15, 60, 15);
  assert.ok(Math.abs(d - 111195) < 500, `fick ${d}`);
  assert.equal(haversineMeters(59.0433, 15.8733, 59.0433, 15.8733), 0);
});

test('bearingDegrees ger kompassriktningar', () => {
  assert.ok(Math.abs(bearingDegrees(59, 15, 60, 15) - 0) < 0.01);
  assert.ok(Math.abs(bearingDegrees(59, 15, 59, 16) - 90) < 1);
  assert.ok(Math.abs(bearingDegrees(59, 15, 58, 15) - 180) < 0.01);
  assert.ok(Math.abs(bearingDegrees(59, 15, 59, 14) - 270) < 1);
});

test('angularDifference ger minsta vinkeln', () => {
  assert.equal(angularDifference(10, 20), 10);
  assert.equal(angularDifference(350, 10), 20);
  assert.equal(angularDifference(10, 350), 20);
  assert.equal(angularDifference(0, 180), 180);
  assert.equal(angularDifference(90, 270), 180);
});

test('compassLabel ger svenska väderstreck', () => {
  assert.equal(compassLabel(0), 'norr');
  assert.equal(compassLabel(45), 'nordost');
  assert.equal(compassLabel(90), 'öst');
  assert.equal(compassLabel(135), 'sydost');
  assert.equal(compassLabel(180), 'söder');
  assert.equal(compassLabel(225), 'sydväst');
  assert.equal(compassLabel(270), 'väst');
  assert.equal(compassLabel(315), 'nordväst');
  assert.equal(compassLabel(359), 'norr');
  assert.equal(compassLabel(360), 'norr');
  assert.equal(compassLabel(NaN), '');
});

test('formatDistanceMeters formaterar på svenska', () => {
  assert.equal(formatDistanceMeters(5), 'under 10 m');
  assert.equal(formatDistanceMeters(10), '10 m');
  assert.equal(formatDistanceMeters(34), '30 m');
  assert.equal(formatDistanceMeters(79.9), '80 m');
  assert.equal(formatDistanceMeters(143.1), '140 m');
  assert.equal(formatDistanceMeters(1000), '1 km');
  assert.equal(formatDistanceMeters(1900), '1,9 km');
  assert.equal(formatDistanceMeters(10000), '10 km');
  assert.equal(formatDistanceMeters(15400), '15 km');
  assert.equal(formatDistanceMeters(NaN), '');
  assert.equal(formatDistanceMeters(-1), '');
});
