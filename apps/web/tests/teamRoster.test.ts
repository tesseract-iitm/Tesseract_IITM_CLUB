import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { TESSERACT_TEAM_MEMBERS } from '../src/data/teamData.ts';

const namesByTier = (department: string, tier: string) =>
  TESSERACT_TEAM_MEMBERS.filter((m) => m.department === department && m.tier === tier).map((m) => m.name);

// [department, head, co-head, total members]
const EXPECTED: Array<[string, string | null, string | null, number]> = [
  ['Escape Wing', 'V.S. Sudeepthi', null, 5],
  ['Webops', 'Vanshaj Jagatramka', 'Vaibhav Nargwani', 5],
  ['Graphic Design', 'Vidhi Agrawal', 'Shweta G', 4],
  ['Video Editing', null, null, 2],
  ['Sponsorship & Research', 'Siddharth Sahu', null, 4],
  ['PR & Outreach', 'Amrutanshu Sahoo', 'Priya Routh', 3],
  ['Streamer & Caster', 'Armaan Anand', null, 1],
  ['Game-Dev', 'Kadhir K', null, 1],
  ['BGMI', 'Aditya Kashyap', 'Himanshu Sharma', 5],
  ['Free Fire', 'Ayush Sharma', 'Raj Bamne', 6],
  ['Clash of Clans', null, null, 3],
  ['Casual Games', 'Santhos P', 'Harsh Kumar', 4],
  ['Valorant', 'Abhinav Aditya', 'Jatin Kumar', 2],
  ['CODM', 'Tejasvi Singh', 'Kuldeep Gour', 2],
  ['Minecraft', null, null, 1],
];

test('each department has the expected head, co-head and size', () => {
  for (const [department, head, coHead, size] of EXPECTED) {
    assert.deepEqual(namesByTier(department, 'HEAD'), head ? [head] : [], `${department} head`);
    assert.deepEqual(namesByTier(department, 'CO_HEAD'), coHead ? [coHead] : [], `${department} co-head`);
    assert.equal(TESSERACT_TEAM_MEMBERS.filter((m) => m.department === department).length, size, department);
  }
});

test('roster has no unexpected departments and unique ids and slugs', () => {
  const departments = new Set(TESSERACT_TEAM_MEMBERS.map((m) => m.department));
  assert.deepEqual([...departments].sort(), ['Council', ...EXPECTED.map(([name]) => name)].sort());
  for (const key of ['id', 'slug'] as const) {
    assert.equal(new Set(TESSERACT_TEAM_MEMBERS.map((m) => m[key])).size, TESSERACT_TEAM_MEMBERS.length);
  }
});

test('every local member photo exists', () => {
  for (const { name, imageUrl } of TESSERACT_TEAM_MEMBERS) {
    assert.ok(imageUrl.startsWith('/'), `${name} should use a local photo`);
    assert.ok(existsSync(new URL(`../public${imageUrl}`, import.meta.url)), `${name}: ${imageUrl} is missing`);
  }
});
