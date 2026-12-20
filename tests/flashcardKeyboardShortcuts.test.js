import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const flashcardPath = path.resolve(process.cwd(), 'src/components/FlashcardMode.tsx');

test('FlashcardMode Space, ArrowRight ve ArrowLeft klavye kısayollarını güvenli cleanup ile desteklemeli', () => {
  const code = fs.readFileSync(flashcardPath, 'utf8');

  assert.match(code, /addEventListener\(['"]keydown['"]/, 'keydown listener eklenmeli');
  assert.match(code, /removeEventListener\(['"]keydown['"]/, 'unmount anında keydown listener temizlenmeli');
  assert.match(code, /e\.code\s*===\s*['"]Space['"]/, 'Space tuşu kart çevirmek için tanımlanmalı');
  assert.match(code, /e\.key\s*===\s*['"]ArrowRight['"]/, 'ArrowRight sonraki kart için tanımlanmalı');
  assert.match(code, /e\.key\s*===\s*['"]ArrowLeft['"]/, 'ArrowLeft önceki kart için tanımlanmalı');
  assert.match(code, /e\.preventDefault\(\)/, 'Space/ok tuşlarında varsayılan tarayıcı kaydırması engellenmeli');
  assert.match(code, /e\.repeat/, 'Tuşa basılı tutma (repeat) korunmalı');
  assert.match(code, /INPUT|TEXTAREA|SELECT/, 'Form elemanları odaklıyken kısayollar devre dışı kalmalı');
});

test('FlashcardMode çeviri ipucunu, ok-only Sıradaki butonunu ve klavye bilgi şeridini göstermeli', () => {
  const code = fs.readFileSync(flashcardPath, 'utf8');

  assert.ok(
    code.includes('ÇEVİRİ İÇİN TIKLA (SPACE)'),
    'Ön yüzde ÇEVİRİ İÇİN TIKLA (SPACE) metni yer almalı'
  );
  assert.strictEqual(
    code.includes('Sıradaki <ChevronRight'),
    false,
    'Sıradaki butonunda metin kaldırılıp sadece ok işareti kullanılmalı'
  );
  assert.match(code, /aria-label="Sıradaki kart"/, 'Sıradaki ok butonuna erişilebilir aria-label eklenmeli');
  assert.match(code, /<Keyboard\b/, 'Navigasyon altında Keyboard ikonu yer almalı');
  assert.ok(code.includes('←') && code.includes('→'), 'Navigasyon altında sol ve sağ ok kısayol bilgisi yer almalı');
});
