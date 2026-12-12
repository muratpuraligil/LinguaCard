import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as stringUtils from '../src/utils/stringUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('isDuplicateWord aktif listede buyuk/kucuk harf duyarsiz mukerrer kelimeleri tespit etmeli', () => {
  assert.equal(
    typeof stringUtils.isDuplicateWord,
    'function',
    'stringUtils.ts must export isDuplicateWord helper'
  );

  const { isDuplicateWord } = stringUtils;

  // Buyuk/kucuk harf ve bosluk duyarsiz eslesme
  assert.equal(isDuplicateWord([{ english: 'College' }], ' college '), true);
  assert.equal(isDuplicateWord([{ english: 'College' }], 'accept'), false);

  // Arsivlenmis veya ozel sete ait kelimeler ana listede mukerrer sayilmamali
  assert.equal(isDuplicateWord([{ english: 'College', is_archived: true }], 'college'), false);
  assert.equal(isDuplicateWord([{ english: 'College', set_name: 'Ozel Set 1' }], 'college'), false);

  // Demo Kelimeler veya set_name olmayan aktif kelimeler mukerrer kontrolune dahil olmali
  assert.equal(isDuplicateWord([{ english: 'College', set_name: 'Demo Kelimeler' }], 'college'), true);
  assert.equal(isDuplicateWord([{ english: 'College', set_name: undefined }], 'college'), true);

  // Bos veya gecersiz girdi icin false donmeli
  assert.equal(isDuplicateWord([{ english: 'College' }], ''), false);
  assert.equal(isDuplicateWord([], 'college'), false);
});

test('Cift tiklama, hizli ekle ve toplu ekleme akislari mukerrer kelimeyi engellemeli ve warning toast gostermeli', () => {
  const libCode = fs.readFileSync(path.join(rootDir, 'src/components/LibraryPracticeScreen.tsx'), 'utf8');
  const sentenceCode = fs.readFileSync(path.join(rootDir, 'src/components/SentenceMode.tsx'), 'utf8');
  const customCode = fs.readFileSync(path.join(rootDir, 'src/components/CustomSetStudyMode.tsx'), 'utf8');
  const appCode = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const dashCode = fs.readFileSync(path.join(rootDir, 'src/components/Dashboard.tsx'), 'utf8');
  const wordListCode = fs.readFileSync(path.join(rootDir, 'src/components/WordList.tsx'), 'utf8');
  const supaCode = fs.readFileSync(path.join(rootDir, 'src/services/supabaseClient.ts'), 'utf8');

  // LibraryPracticeScreen
  assert.match(libCode, /existingWords\?\s*:\s*Word\[\]/, 'LibraryPracticeScreen must accept existingWords prop');
  assert.ok(libCode.includes('isDuplicateWord'), 'LibraryPracticeScreen must use isDuplicateWord');
  assert.match(
    libCode,
    /isDuplicateWord\(\s*existingWords\s*,\s*selectedWord\s*\)[\s\S]*?analyzeText[\s\S]*?isDuplicateWord\(\s*existingWords\s*,\s*english\s*\)/,
    'LibraryPracticeScreen must check duplicates both before and after analyzeText'
  );

  // SentenceMode
  assert.match(sentenceCode, /existingWords\?\s*:\s*Word\[\]/, 'SentenceMode must accept existingWords prop');
  assert.ok(sentenceCode.includes('isDuplicateWord'), 'SentenceMode must use isDuplicateWord');
  assert.match(
    sentenceCode,
    /isDuplicateWord\(\s*existingWords\s*,\s*selectedWord\s*\)[\s\S]*?analyzeText[\s\S]*?isDuplicateWord\(\s*existingWords\s*,\s*english\s*\)/,
    'SentenceMode must check duplicates both before and after analyzeText'
  );

  // CustomSetStudyMode
  assert.match(customCode, /existingWords\?\s*:\s*Word\[\]/, 'CustomSetStudyMode must accept existingWords prop');
  assert.ok(customCode.includes('isDuplicateWord'), 'CustomSetStudyMode must use isDuplicateWord');
  assert.match(
    customCode,
    /isDuplicateWord\(\s*existingWords\s*,\s*selectionToAdd\.text\s*\)[\s\S]*?analyzeText[\s\S]*?isDuplicateWord\(\s*existingWords\s*,\s*english\s*\)/,
    'CustomSetStudyMode must check duplicates both before and after analyzeText'
  );

  // App.tsx baglantilari ve onAddWord kontrolu
  assert.match(appCode, /<SentenceMode[\s\S]*?existingWords=\{displayWords\}/, 'App.tsx must pass existingWords={displayWords} to SentenceMode');
  assert.match(appCode, /<LibraryPracticeScreen[\s\S]*?existingWords=\{displayWords\}/, 'App.tsx must pass existingWords={displayWords} to LibraryPracticeScreen');
  assert.match(appCode, /<CustomSetStudyMode[\s\S]*?existingWords=\{displayWords\}/, 'App.tsx must pass existingWords={displayWords} to CustomSetStudyMode');
  assert.match(appCode, /<Dashboard[\s\S]*?showToast=\{showToast\}/, 'App.tsx must pass showToast to Dashboard');
  assert.match(appCode, /onAddWord=\{async[\s\S]*?isDuplicateWord\(\s*displayWords\s*,\s*en\s*\)/, 'App.tsx Dashboard onAddWord must block duplicates with isDuplicateWord');

  // Dashboard -> WordList showToast ve warning toast
  assert.match(dashCode, /showToast\?\s*:/, 'Dashboard must accept showToast prop');
  assert.match(dashCode, /<WordList[\s\S]*?showToast=\{showToast\}/, 'Dashboard must pass showToast to WordList');
  assert.match(wordListCode, /if\s*\(\s*exists\s*\)[\s\S]*?showToast\?\.\(/, 'WordList must trigger warning showToast on duplicate submit');

  // supabaseClient.ts addWordsBulk: tum kelimeler zaten varsa [] donmeli ve payload filtrelenmeli
  assert.doesNotMatch(
    supaCode,
    /uniqueLocalWords\.length\s*>\s*0\s*\?\s*uniqueLocalWords\s*:\s*fallbackLocalWords/,
    'addWordsBulk must not fall back to adding duplicate fallbackLocalWords'
  );
  assert.match(
    supaCode,
    /if\s*\(\s*wordsToAdd\.length\s*===\s*0\s*\)\s*return\s*\[\]\s*;/,
    'addWordsBulk must return [] when all candidate words already exist'
  );
});
