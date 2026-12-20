import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const files = [
  'src/components/LibraryPracticeScreen.tsx',
  'src/components/CustomSetStudyMode.tsx',
  'src/components/WordList.tsx',
];

function extractScrollTopBlock(source) {
  const match = source.match(/\{\s*showScrollTop\s*&&\s*\([\s\S]*?<\/button>\s*\)\s*\}/);
  assert.ok(match, 'showScrollTop buton bloğu bulunamadı');
  return match[0];
}

for (const relPath of files) {
  test(`${relPath} yukarı çıkma butonu kompakt, yuvarlak ve erişilebilir olmalı`, () => {
    const absPath = path.resolve(process.cwd(), relPath);
    const code = fs.readFileSync(absPath, 'utf8');
    const block = extractScrollTopBlock(code);

    assert.strictEqual(
      block.includes('yukarıya dön</span>'),
      false,
      `${relPath}: görünmez span boşluk kapladığı için kaldırılmalı`
    );
    assert.strictEqual(
      block.includes('animate-bounce'),
      false,
      `${relPath}: animate-bounce animasyonu kaldırılmalı`
    );
    assert.match(block, /\bw-9\b/, `${relPath}: kompakt w-9 genişliği kullanılmalı`);
    assert.match(block, /\bh-9\b/, `${relPath}: kompakt h-9 yüksekliği kullanılmalı`);
    assert.match(block, /\brounded-full\b/, `${relPath}: yuvarlak (rounded-full) form kullanılmalı`);
    assert.match(
      block,
      /aria-label="Yukarıya dön"/,
      `${relPath}: erişilebilir aria-label eklenmeli`
    );
  });
}

test('LibraryPracticeScreen yukarı çıkma butonu cümlelerin tam ortasını kapatmamalı', () => {
  const absPath = path.resolve(process.cwd(), 'src/components/LibraryPracticeScreen.tsx');
  const code = fs.readFileSync(absPath, 'utf8');
  const block = extractScrollTopBlock(code);

  assert.strictEqual(
    block.includes('left-1/2 -translate-x-1/2'),
    false,
    'LibraryPracticeScreen yukarı çıkma butonu ekranın tam ortasında konumlanmamalı'
  );
  assert.match(block, /bottom-24\s+left-4\s+md:bottom-8\s+md:left-6/);
});
