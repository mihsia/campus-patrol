import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

function collectSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(full);
    if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes('.test.')) return [full];
    return [];
  });
}

describe('CampusPatrol 系統安全性與部署設定檢查', () => {
  it('public/_headers 包含完整安全標頭與快取策略', () => {
    const headers = fs.readFileSync(path.join(repoRoot, 'public/_headers'), 'utf8');
    assert.ok(headers.includes('X-Frame-Options: DENY'));
    assert.ok(headers.includes('X-Content-Type-Options: nosniff'));
    assert.ok(headers.includes('Referrer-Policy: strict-origin-when-cross-origin'));
    assert.ok(headers.includes('Permissions-Policy:'));
    assert.ok(headers.includes('Strict-Transport-Security:'));
    assert.ok(headers.includes('Cross-Origin-Opener-Policy: same-origin-allow-popups'));
    assert.ok(headers.includes('/sw.js'));
    assert.ok(headers.includes('Cache-Control: no-cache'));
    assert.ok(headers.includes('Cache-Control: public, max-age=31536000, immutable'));
  });

  it('前端原始碼不使用危險執行函式，且所有外部 target="_blank" 連結皆含 noopener', () => {
    const files = collectSourceFiles(path.join(repoRoot, 'src'));
    assert.ok(files.length > 10);
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      assert.ok(!src.includes('dangerouslySetInnerHTML'), `${file} must not use dangerouslySetInnerHTML`);
      assert.ok(!/\beval\s*\(/.test(src), `${file} must not use eval()`);
      assert.ok(!src.includes('new Function'), `${file} must not use new Function`);

      const blankLinks = src.match(/<a\b[^>]*target="_blank"[^>]*>/gs) || [];
      for (const link of blankLinks) {
        assert.match(link, /rel="[^"]*noopener/, `${file} target="_blank" link must include noopener`);
      }
    }
  });

  it('獨立 Firebase 專案設定檔（firebase-applet-config.json / firebase.json / .firebaserc）保持一致', () => {
    const appletCfg = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'firebase-applet-config.json'), 'utf8')
    );
    const fbJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'firebase.json'), 'utf8'));
    const fbRc = JSON.parse(fs.readFileSync(path.join(repoRoot, '.firebaserc'), 'utf8'));

    assert.equal(appletCfg.projectId, 'ltps-campus-patrol-73d3d');
    assert.equal(appletCfg.firestoreDatabaseId, '(default)');
    assert.equal(fbJson.firestore.database, '(default)');
    assert.equal(fbRc.projects.default, 'ltps-campus-patrol-73d3d');
  });

  it('登入主視覺背景圖與 Favicon 圖示均維持瘦身後合理體積', () => {
    const heroStat = fs.statSync(
      path.join(repoRoot, 'src/assets/images/campus_corridor_hero_1795748402611.jpg')
    );
    const icoStat = fs.statSync(path.join(repoRoot, 'public/favicon.ico'));
    assert.ok(heroStat.size < 300 * 1024, `Hero image too large: ${heroStat.size} bytes`);
    assert.ok(icoStat.size < 20 * 1024, `favicon.ico too large: ${icoStat.size} bytes`);
  });
});
