import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const flashcardPath = path.resolve(process.cwd(), 'src/components/FlashcardMode.tsx');

test('FlashcardMode bitiş popupı en altında tamamlanan set bilgisini küçük biçimde göstermeli', () => {
  const code = fs.readFileSync(flashcardPath, 'utf8');
  const finishMatch = code.match(/if\s*\(isFinished\)\s*\{[\s\S]*?<\/div>\s*<\/div>\s*\);\s*\}/);
  assert.ok(finishMatch, 'isFinished bloğu bulunamadı');

  const block = finishMatch[0];
  assert.match(
    block,
    /Tamamlanan:[\s\S]*?SET\s+\{currentSetNum\}\s*\/\s*\{totalSets\}\s*\(\{scopedWords\.length\}\)/,
    'Bitiş popupında "Tamamlanan: SET {currentSetNum} / {totalSets} ({scopedWords.length})" bilgisi yer almalı'
  );

  // Dashboard'a Dön butonundan sonra (popupın en altında) yer almalı
  const dashboardIdx = block.indexOf("Dashboard'a Dön");
  const infoIdx = block.indexOf('Tamamlanan:');
  assert.ok(dashboardIdx !== -1 && infoIdx > dashboardIdx, 'Set bilgisi popupın en altında yer almalı');
});
