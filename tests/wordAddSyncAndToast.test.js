import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('App.tsx handleWordAdded, auto-dismiss toast ve tum ekleme yollarinda toast baglantisini icermeli', () => {
  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');

  assert.match(
    appCode,
    /const\s+handleWordAdded\s*=\s*\(\s*newWord\s*:\s*Word\s*\)\s*=>/,
    'App.tsx must define handleWordAdded(newWord: Word)'
  );
  assert.match(
    appCode,
    /prev\.filter\(\s*w\s*=>\s*w\.id\s*!==\s*newWord\.id\s*\)/,
    'handleWordAdded must deduplicate by word id'
  );
  assert.match(
    appCode,
    /clearTimeout\(\s*toastTimeoutRef\.current\s*\)/,
    'App.tsx must clean up toastTimeoutRef on unmount'
  );
  assert.ok(
    appCode.includes('z-[30000]'),
    'App.tsx toast container must use z-[30000] above modals'
  );

  // SentenceMode, LibraryPracticeScreen ve CustomSetStudyMode prop aktarımlari
  assert.match(
    appCode,
    /<SentenceMode[\s\S]*?onWordAdded=\{handleWordAdded\}[\s\S]*?showToast=\{showToast\}/,
    'App.tsx must pass onWordAdded and showToast to SentenceMode'
  );
  assert.match(
    appCode,
    /<LibraryPracticeScreen[\s\S]*?onWordAdded=\{handleWordAdded\}[\s\S]*?showToast=\{showToast\}/,
    'App.tsx must pass onWordAdded and showToast to LibraryPracticeScreen'
  );
  assert.match(
    appCode,
    /<CustomSetStudyMode[\s\S]*?showToast=\{showToast\}[\s\S]*?onWordAdded=\{handleWordAdded\}/,
    'App.tsx must pass auto-dismissing showToast and onWordAdded to CustomSetStudyMode'
  );

  // Dashboard Hızlı Ekleme (onAddWord) icinde handleWordAdded ve showToast kullanilmali
  assert.match(
    appCode,
    /onAddWord=\{async[\s\S]*?handleWordAdded\(\s*newWord\s*\)[\s\S]*?showToast\(/,
    'Dashboard onAddWord must call handleWordAdded and showToast on success'
  );
});

test('LibraryPracticeScreen.tsx, SentenceMode.tsx ve CustomSetStudyMode.tsx eklenen kelimeyi ust state ve toast ile bildirmeli', () => {
  const libCode = fs.readFileSync(
    path.join(rootDir, 'src/components/LibraryPracticeScreen.tsx'),
    'utf8'
  );
  const sentenceCode = fs.readFileSync(
    path.join(rootDir, 'src/components/SentenceMode.tsx'),
    'utf8'
  );
  const customCode = fs.readFileSync(
    path.join(rootDir, 'src/components/CustomSetStudyMode.tsx'),
    'utf8'
  );

  assert.match(libCode, /onWordAdded\?\s*:\s*\(\s*word:\s*Word\s*\)\s*=>\s*void/, 'LibraryPracticeScreen must accept onWordAdded prop');
  assert.match(libCode, /showToast\?\s*:\s*\(/, 'LibraryPracticeScreen must accept showToast prop');
  assert.match(
    libCode,
    /const\s+addedWord\s*=\s*await\s+wordService\.addWord\([\s\S]*?onWordAdded\?\.\(\s*addedWord\s*\)[\s\S]*?showToast\?\.\(/,
    'LibraryPracticeScreen confirmAddWord must invoke onWordAdded and showToast'
  );

  assert.match(sentenceCode, /onWordAdded\?\s*:\s*\(\s*word:\s*Word\s*\)\s*=>\s*void/, 'SentenceMode must accept onWordAdded prop');
  assert.match(sentenceCode, /showToast\?\s*:\s*\(/, 'SentenceMode must accept showToast prop');
  assert.match(
    sentenceCode,
    /const\s+addedWord\s*=\s*await\s+wordService\.addWord\([\s\S]*?onWordAdded\?\.\(\s*addedWord\s*\)[\s\S]*?showToast\?\.\(/,
    'SentenceMode confirmAddWord must invoke onWordAdded and showToast'
  );

  assert.match(customCode, /onWordAdded\?\s*:\s*\(\s*word:\s*Word\s*\)\s*=>\s*void/, 'CustomSetStudyMode must accept onWordAdded prop');
  assert.match(
    customCode,
    /const\s+addedWord\s*=\s*await\s+wordService\.addWord\([\s\S]*?onWordAdded\?\.\(\s*addedWord\s*\)/,
    'CustomSetStudyMode confirmAddToLibrary must invoke onWordAdded'
  );
});
