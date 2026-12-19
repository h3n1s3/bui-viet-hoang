import assert from 'node:assert/strict';
import test from 'node:test';
import { countPublishedCves, securityAchievements, type SecurityAchievement } from '../src/data/profile.ts';

test('the overview counts unique published CVE IDs and excludes other disclosures', () => {
  const report = (title: string, status: SecurityAchievement['status'] = 'published'): SecurityAchievement =>
    ({ title, status, statusLabel: status, description: '' });

  assert.equal(countPublishedCves([]), 0);
  assert.equal(countPublishedCves([
    report('CVE-2026-1234'),
    report('CVE-2026-1234'),
    report('CVE-2026-123456'),
    report('CVE-2026-7654', 'in-disclosure'),
    report('Public advisory without a CVE'),
    report('CVE-2026-123'),
  ]), 2);
});

test('published CVEs have unique identifiers and matching record links', () => {
  const ids = new Set<string>();
  for (const entry of securityAchievements) {
    if (entry.status !== 'published' || !entry.title.startsWith('CVE-')) continue;
    assert.ok(!ids.has(entry.title), `Duplicate ${entry.title}`);
    ids.add(entry.title);
    if (entry.url) {
      const url = new URL(entry.url);
      if (url.hostname === 'www.cve.org') assert.equal(url.searchParams.get('id'), entry.title);
    }
  }
  assert.equal(countPublishedCves(securityAchievements), ids.size);
});
