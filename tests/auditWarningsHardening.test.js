import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const readSrc = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

test('UYARI 1: SentenceMode, LibraryPracticeScreen ve CustomSetStudyMode sinir ve null dogrulamalarina sahip olmali', () => {
  const sentenceCode = readSrc('src/components/SentenceMode.tsx');
  const libPracticeCode = readSrc('src/components/LibraryPracticeScreen.tsx');
  const customStudyCode = readSrc('src/components/CustomSetStudyMode.tsx');

  // SentenceMode: validWords once tanimlanmali, Number.isFinite, speak null guard, progressPercent sifira bolunme korumasi
  const validWordsIdx = sentenceCode.indexOf('const validWords = useMemo');
  const currentIndexIdx = sentenceCode.indexOf('const [currentIndex, setCurrentIndex]');
  assert.ok(validWordsIdx > -1 && currentIndexIdx > -1 && validWordsIdx < currentIndexIdx, 'SentenceMode must define validWords before currentIndex');
  assert.ok(sentenceCode.includes('Number.isFinite'), 'SentenceMode must guard parsed index with Number.isFinite');
  assert.match(sentenceCode, /const\s+speak\s*=\s*\(\)\s*=>\s*\{\s*if\s*\(\s*!currentWord\s*\)\s*return;/, 'SentenceMode speak must guard against missing currentWord');
  assert.match(sentenceCode, /validWords\.length\s*>\s*0\s*\?/, 'SentenceMode progressPercent must guard against zero division');

  // LibraryPracticeScreen: find(...)! olmamali, if (!sentence) return; olmali, sifira bolunme korumasi olmali
  assert.doesNotMatch(libPracticeCode, /set\.sentences\.find\([^)]*\)\s*!/, 'LibraryPracticeScreen must not use non-null assertion on set.sentences.find');
  assert.match(libPracticeCode, /if\s*\(\s*!sentence\s*\)\s*return;/, 'LibraryPracticeScreen must guard missing sentence');
  assert.match(libPracticeCode, /set\.sentences\.length\s*>\s*0\s*\?\s*\(completedCount\s*\/\s*set\.sentences\.length\)/, 'LibraryPracticeScreen progress bar must guard against empty set.sentences');

  // CustomSetStudyMode: sifira bolunme korumasi
  assert.match(customStudyCode, /words\.length\s*>\s*0\s*\?\s*Math\.round\(/, 'CustomSetStudyMode progressPercentage must guard against zero division');
});

test('UYARI 2: Sessiz hata yutma olmamali ve customSet Supabase islemleri hata/sahiplik kontrolu yapmali', () => {
  const supaCode = readSrc('src/services/supabaseClient.ts');
  const libPracticeCode = readSrc('src/components/LibraryPracticeScreen.tsx');
  const libScreenCode = readSrc('src/components/LibraryScreen.tsx');
  const customStudyCode = readSrc('src/components/CustomSetStudyMode.tsx');

  assert.match(
    supaCode,
    /async\s+renameCustomSet\s*\([^)]*\)[\s\S]*?\.eq\(\s*['"]user_id['"][\s\S]*?if\s*\(\s*error\s*\)\s*throw\s+error;/,
    'renameCustomSet must filter by user_id and throw on Supabase error'
  );
  assert.match(
    supaCode,
    /async\s+deleteCustomSet\s*\([^)]*\)[\s\S]*?\.eq\(\s*['"]user_id['"][\s\S]*?if\s*\(\s*error\s*\)\s*throw\s+error;/,
    'deleteCustomSet must filter by user_id and throw on Supabase error'
  );

  // Bozuk JSON catch bloklari bozuk anahtari kaldirmali
  assert.ok(libPracticeCode.includes('localStorage.removeItem(`library_completed_${set.id}_${direction}`)'), 'LibraryPracticeScreen must clean up corrupted completed storage');
  assert.ok(libPracticeCode.includes('localStorage.removeItem(`library_inputs_${set.id}_${direction}`)'), 'LibraryPracticeScreen must clean up corrupted inputs storage');
  assert.ok(libPracticeCode.includes('localStorage.removeItem(`library_wrong_${set.id}_${direction}`)'), 'LibraryPracticeScreen must clean up corrupted wrong storage');
  assert.ok(libScreenCode.includes('localStorage.removeItem(`library_completed_${set.id}_TR_EN`)'), 'LibraryScreen must clean up corrupted TR_EN storage');
  assert.ok(customStudyCode.includes('localStorage.removeItem(storageKey)'), 'CustomSetStudyMode must clean up corrupted storageKey');
});

test('UYARI 3: Uretim bilesen ve servislerinde console.error / console.warn olmamali', () => {
  const targets = [
    'src/components/LibraryPracticeScreen.tsx',
    'src/components/CustomSetStudyMode.tsx',
    'src/components/CustomSetManager.tsx',
    'src/services/analyzeImage.ts',
    'src/services/supabaseClient.ts',
    'src/services/userStateService.ts',
  ];

  for (const rel of targets) {
    const code = readSrc(rel);
    assert.doesNotMatch(code, /\bconsole\.(error|warn)\b/, `${rel} must not contain console.error or console.warn`);
  }
});

test('UYARI 4: LibraryPracticeScreen ve CustomSetStudyMode tum timer ve RAF referanslarini temizlemeli', () => {
  const libPracticeCode = readSrc('src/components/LibraryPracticeScreen.tsx');
  const customStudyCode = readSrc('src/components/CustomSetStudyMode.tsx');

  assert.ok(libPracticeCode.includes('REVEAL_CONFIRM_TIMEOUT_MS'), 'LibraryPracticeScreen must define REVEAL_CONFIRM_TIMEOUT_MS');
  assert.ok(libPracticeCode.includes('resizeInputTimerRef'), 'LibraryPracticeScreen must manage resizeInputTimerRef');
  assert.ok(libPracticeCode.includes('focusNextTimerRef'), 'LibraryPracticeScreen must manage focusNextTimerRef');
  assert.ok(libPracticeCode.includes('revealTimerRef'), 'LibraryPracticeScreen must manage revealTimerRef');
  assert.doesNotMatch(libPracticeCode, /setTimeout\(\s*\(\)\s*=>\s*setConfirmRevealId\(null\)\s*,\s*3000\s*\)/, 'LibraryPracticeScreen must not leave uncleaned inline reveal setTimeout');

  assert.ok(customStudyCode.includes('REVEAL_CONFIRM_TIMEOUT_MS'), 'CustomSetStudyMode must define REVEAL_CONFIRM_TIMEOUT_MS');
  assert.ok(customStudyCode.includes('confettiRafRef'), 'CustomSetStudyMode must track confettiRafRef');
  assert.ok(customStudyCode.includes('revealTimerRef'), 'CustomSetStudyMode must track revealTimerRef');
  assert.ok(customStudyCode.includes('cancelAnimationFrame(confettiRafRef.current)'), 'CustomSetStudyMode must cancel confettiRafRef on unmount');
  assert.ok(customStudyCode.includes('clearTimeout(revealTimerRef.current)'), 'CustomSetStudyMode must clear revealTimerRef on unmount');
});

test('UYARI 5: supabaseClient env oncelikli olmali, .env.example bulunmali ve SUPABASE_SETUP.sql semasi esitlenmeli', () => {
  const supaCode = readSrc('src/services/supabaseClient.ts');
  const setupSql = readSrc('database/SUPABASE_SETUP.sql');
  const envExamplePath = path.join(rootDir, '.env.example');

  assert.ok(supaCode.includes('VITE_SUPABASE_URL'), 'supabaseClient.ts must support import.meta.env.VITE_SUPABASE_URL');
  assert.ok(supaCode.includes('VITE_SUPABASE_ANON_KEY'), 'supabaseClient.ts must support import.meta.env.VITE_SUPABASE_ANON_KEY');

  assert.ok(fs.existsSync(envExamplePath), '.env.example must exist');
  const envExample = fs.readFileSync(envExamplePath, 'utf8');
  assert.ok(envExample.includes('VITE_SUPABASE_URL='), '.env.example must define VITE_SUPABASE_URL');
  assert.ok(envExample.includes('VITE_SUPABASE_ANON_KEY='), '.env.example must define VITE_SUPABASE_ANON_KEY');

  assert.ok(setupSql.includes('word_en text'), 'SUPABASE_SETUP.sql must define word_en column');
  assert.ok(setupSql.includes('word_tr text'), 'SUPABASE_SETUP.sql must define word_tr column');
  assert.ok(setupSql.includes('example_sentence_en text'), 'SUPABASE_SETUP.sql must define example_sentence_en column');
  assert.ok(setupSql.includes('example_sentence_tr text'), 'SUPABASE_SETUP.sql must define example_sentence_tr column');
});
