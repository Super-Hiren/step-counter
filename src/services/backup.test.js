import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS } from './storage.js';
import { parseBackupJson } from './backup.js';

const baseSettings = {
  goal: 10000,
  strideCm: 75,
  weightKg: 70,
  sensitivity: 3,
  theme: 'dark',
};

function serializedBackup(settings) {
  return JSON.stringify({
    format: 'stride-step-counter-backup',
    version: 1,
    exportedAt: '2026-03-01T12:00:00.000Z',
    days: { '2026-03-01': { steps: 1500, activeMs: 120000 } },
    settings,
  });
}

test('restores legacy backups with default reminder settings', () => {
  const backup = parseBackupJson(serializedBackup(baseSettings));

  assert.deepEqual(backup.settings, { ...DEFAULT_SETTINGS, ...baseSettings });
  assert.deepEqual(backup.days['2026-03-01'], { steps: 1500, activeMs: 120000 });
});

test('restores reminder settings and rejects malformed reminder settings', () => {
  const settings = { ...baseSettings, remindersEnabled: true, reminderTime: '08:30' };
  assert.deepEqual(parseBackupJson(serializedBackup(settings)).settings, { ...DEFAULT_SETTINGS, ...settings });

  assert.throws(
    () => parseBackupJson(serializedBackup({ ...baseSettings, remindersEnabled: true })),
    /invalid step history or settings/
  );
  assert.throws(
    () => parseBackupJson(serializedBackup({ ...settings, reminderTime: '24:00' })),
    /invalid step history or settings/
  );
});
