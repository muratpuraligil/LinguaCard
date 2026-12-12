import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as stringUtils from '../src/utils/stringUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Audit Bulgu 4: userStateService.ts ozel set anahtar on eklerini (lingua_set_progress_, lingua_set_pref_) takip etmeli', () => {
  const userStateCode = fs.readFileSync(
    path.join(rootDir, 'src/services/userStateService.ts'),
    'utf8'
  );

  assert.ok(
    userStateCode.includes("'lingua_set_progress_'"),
    "TRACKED_PREFIXES must include 'lingua_set_progress_'"
  );
  assert.ok(
    userStateCode.includes("'lingua_set_pref_'"),
    "TRACKED_PREFIXES must include 'lingua_set_pref_'"
  );
  assert.ok(
    userStateCode.includes("'lingua_custom_progress_'"),
    "TRACKED_PREFIXES must retain legacy 'lingua_custom_progress_'"
  );

  // TRACKED_PREFIXES blokunu cikarip ornek anahtarlar uzerinde dogrula
  const prefixBlockMatch = userStateCode.match(/const\s+TRACKED_PREFIXES\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(prefixBlockMatch, 'TRACKED_PREFIXES array must exist');
  const prefixes = [...prefixBlockMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

  assert.equal(prefixes.some(p => 'lingua_set_progress_My_Set_TR_EN'.startsWith(p)), true);
  assert.equal(prefixes.some(p => 'lingua_set_pref_My_Set'.startsWith(p)), true);
  assert.equal(prefixes.some(p => 'unrelated_key'.startsWith(p)), false);
});

test('Audit Bulgu 5: extractBaseSentenceId ve App.tsx rastgele set cumle ID cozumlemesi dogru calismali', () => {
  assert.equal(
    typeof stringUtils.extractBaseSentenceId,
    'function',
    'stringUtils.ts must export extractBaseSentenceId'
  );

  const { extractBaseSentenceId } = stringUtils;

  assert.equal(extractBaseSentenceId('rand-modal-13-s30-0'), 's30');
  assert.equal(extractBaseSentenceId('rand-aux-3-s44-12'), 's44');
  assert.equal(extractBaseSentenceId('rand-simple-s5-0'), 's5');
  assert.equal(extractBaseSentenceId('rand-modal-13-s99-4', 's99'), 's99');
  assert.equal(extractBaseSentenceId('s30'), 's30');
  assert.equal(extractBaseSentenceId(''), '');

  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.ok(
    !appCode.includes("s.id.split('-')[2]"),
    "App.tsx must not use broken s.id.split('-')[2] indexing"
  );
  assert.ok(
    appCode.includes('extractBaseSentenceId'),
    'App.tsx must import and use extractBaseSentenceId'
  );
  assert.ok(
    appCode.includes('origSentenceId: s.id'),
    'App.tsx must preserve origSentenceId: s.id when creating random mix sentences'
  );
});
