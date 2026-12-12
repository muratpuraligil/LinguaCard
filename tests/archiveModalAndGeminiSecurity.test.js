import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('ArchiveModal.tsx basligi "Arşiv\'e Gönder" ve onay butonu yalnizca "Evet" olmali', () => {
  const modalCode = fs.readFileSync(path.join(rootDir, 'src/components/ArchiveModal.tsx'), 'utf8');

  assert.ok(
    modalCode.includes("Arşiv'e Gönder"),
    'ArchiveModal must use default title "Arşiv\'e Gönder"'
  );
  assert.ok(
    !modalCode.includes("Arşiv'e git"),
    'ArchiveModal must not contain old text "Arşiv\'e git"'
  );
  assert.match(
    modalCode,
    /onClick=\{onConfirm\}[\s\S]*?>\s*Evet\s*<\/button>/,
    'ArchiveModal confirm button text must be strictly "Evet"'
  );
});

test('Audit Bulgu 3: geminiService.ts halüsinasyon model icermemeli, header key ve dev guard kullanmali; vite.config.ts API_KEY define icermemeli', () => {
  const geminiCode = fs.readFileSync(path.join(rootDir, 'src/services/geminiService.ts'), 'utf8');
  const viteConfigCode = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf8');

  assert.ok(
    !geminiCode.includes('gemini-3.8-flash'),
    'geminiService.ts must not contain hallucinated model gemini-3.8-flash'
  );
  assert.ok(geminiCode.includes('models/gemini-2.5-flash'), 'geminiService.ts must include models/gemini-2.5-flash');
  assert.ok(geminiCode.includes('models/gemini-2.5-flash-lite'), 'geminiService.ts must include models/gemini-2.5-flash-lite');
  assert.ok(geminiCode.includes('models/gemini-flash-latest'), 'geminiService.ts must include models/gemini-flash-latest');

  assert.ok(!geminiCode.includes('?key='), 'geminiService.ts must not pass API key in URL query param');
  assert.match(geminiCode, /['"]x-goog-api-key['"]/i, 'geminiService.ts must pass API key via x-goog-api-key header');
  assert.ok(geminiCode.includes('import.meta.env.DEV'), 'geminiService.ts must guard client fallback with import.meta.env.DEV');
  assert.ok(geminiCode.includes('GEMINI_TIMEOUT_MS'), 'geminiService.ts must define GEMINI_TIMEOUT_MS constant');

  assert.ok(!viteConfigCode.includes('process.env.API_KEY'), 'vite.config.ts must not expose process.env.API_KEY in define');
  assert.ok(!viteConfigCode.includes('VITE_API_KEY'), 'vite.config.ts must not embed VITE_API_KEY in bundle');
});
