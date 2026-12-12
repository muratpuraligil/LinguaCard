import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

test('Audit Bulgu 1: SUPABASE_SETUP.sql ve migrationlar anon INSERT acigini kapatmali', () => {
  const setupSql = fs.readFileSync(path.join(rootDir, 'database/SUPABASE_SETUP.sql'), 'utf8');
  const categoryMigrationSql = fs.readFileSync(
    path.join(rootDir, 'database/migrations/add_category_wordtype_and_user_progress.sql'),
    'utf8'
  );
  const hardeningMigrationPath = path.join(
    rootDir,
    'database/migrations/harden_words_rls_and_grants.sql'
  );

  // 1. Anon global insert politikasi olusturulmamali
  assert.doesNotMatch(
    setupSql,
    /CREATE\s+POLICY\s+"Allow public insert of global library words"/i,
    'SUPABASE_SETUP.sql must not create Allow public insert of global library words policy'
  );
  assert.doesNotMatch(
    categoryMigrationSql,
    /CREATE\s+POLICY\s+"Allow public insert of global library words"/i,
    'add_category_wordtype_and_user_progress.sql must not create Allow public insert of global library words policy'
  );

  // 2. anon rolune INSERT verilmemeli, sadece SELECT verilmeli ve INSERT geri alinmali
  assert.doesNotMatch(
    setupSql,
    /GRANT\s+[^;]*\bINSERT\b[^;]*ON\s+(public\.)?words\s+TO\s+anon/i,
    'SUPABASE_SETUP.sql must not grant INSERT on words to anon'
  );
  assert.match(
    setupSql,
    /REVOKE\s+[^;]*\bINSERT\b[^;]*ON\s+(public\.)?words\s+FROM\s+anon/i,
    'SUPABASE_SETUP.sql must explicitly revoke INSERT on words from anon'
  );
  assert.match(
    setupSql,
    /GRANT\s+SELECT\s+ON\s+(public\.)?words\s+TO\s+anon/i,
    'SUPABASE_SETUP.sql must keep SELECT grant on words for anon'
  );

  assert.doesNotMatch(
    categoryMigrationSql,
    /GRANT\s+[^;]*\bINSERT\b[^;]*ON\s+(public\.)?words\s+TO\s+anon/i,
    'add_category_wordtype_and_user_progress.sql must not grant INSERT on words to anon'
  );
  assert.match(
    categoryMigrationSql,
    /REVOKE\s+[^;]*\bINSERT\b[^;]*ON\s+(public\.)?words\s+FROM\s+anon/i,
    'add_category_wordtype_and_user_progress.sql must revoke INSERT on words from anon'
  );
  assert.match(
    categoryMigrationSql,
    /GRANT\s+SELECT\s+ON\s+(public\.)?words\s+TO\s+anon/i,
    'add_category_wordtype_and_user_progress.sql must keep SELECT grant on words for anon'
  );

  // 3. Kullanicilarin kendi kelimeleri politikasi WITH CHECK icermeli
  assert.match(
    setupSql,
    /CREATE\s+POLICY\s+"Users can modify their own words"[\s\S]*?WITH\s+CHECK\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i,
    'Users can modify their own words policy must enforce WITH CHECK (auth.uid() = user_id)'
  );

  // 4. Mevcut DB icin idempotent hardening migration dosyasi mevcut olmali
  assert.ok(fs.existsSync(hardeningMigrationPath), 'harden_words_rls_and_grants.sql must exist');
  const hardeningSql = fs.readFileSync(hardeningMigrationPath, 'utf8');
  assert.match(
    hardeningSql,
    /DROP\s+POLICY\s+IF\s+EXISTS\s+"Allow public insert of global library words"/i,
    'Hardening migration must drop Allow public insert of global library words policy'
  );
  assert.match(
    hardeningSql,
    /REVOKE\s+[^;]*\bINSERT\b[^;]*ON\s+(public\.)?words\s+FROM\s+anon/i,
    'Hardening migration must revoke INSERT on words from anon'
  );
});

test('Audit Bulgu 2: analyze-image Edge Function CORS, JWT, aktif modeller, header key ve girdi sinirlarina sahip olmali', () => {
  const edgeCode = fs.readFileSync(
    path.join(rootDir, 'supabase/functions/analyze-image/index.ts'),
    'utf8'
  );

  // 1. Wildcard CORS olmamali, allowlist ve localhost regex olmali
  assert.doesNotMatch(
    edgeCode,
    /['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/,
    'Edge Function must not use wildcard Access-Control-Allow-Origin: *'
  );
  assert.ok(
    edgeCode.includes('https://muratpuraligil.github.io'),
    'Edge Function must allow production origin https://muratpuraligil.github.io'
  );
  assert.match(
    edgeCode,
    /localhost\|127\\\.0\\\.0\\\.1/,
    'Edge Function must include localhost regex in CORS allowlist'
  );

  // 2. Bearer JWT ve /auth/v1/user dogrulamasi olmali + 401 yaniti
  assert.match(edgeCode, /Bearer\s/i, 'Edge Function must check Bearer Authorization header');
  assert.ok(edgeCode.includes('/auth/v1/user'), 'Edge Function must verify JWT via /auth/v1/user');
  assert.match(
    edgeCode,
    /(status\s*:\s*401|jsonResponse\([^)]*,\s*401)/,
    'Edge Function must return 401 for unauthorized requests'
  );

  // 3. Emekli modeller kaldirilmali, aktif model kullanilmali
  assert.ok(!edgeCode.includes('gemini-2.0-flash'), 'Edge Function must not use retired gemini-2.0-flash');
  assert.ok(!edgeCode.includes('gemini-1.5-flash'), 'Edge Function must not use retired gemini-1.5-flash');
  assert.ok(!edgeCode.includes('gemini-1.5-pro'), 'Edge Function must not use retired gemini-1.5-pro');
  assert.ok(edgeCode.includes('models/gemini-2.5-flash'), 'Edge Function must use active models/gemini-2.5-flash');

  // 4. API anahtari URL query parametresinde olmamali, x-goog-api-key header kullanilmali
  assert.ok(!edgeCode.includes('?key='), 'Edge Function must not pass Gemini API key in URL query parameter');
  assert.match(edgeCode, /['"]x-goog-api-key['"]/i, 'Edge Function must pass API key via x-goog-api-key header');

  // 5. Girdi sinir sabitleri ve AbortController zaman asimi olmali
  assert.ok(edgeCode.includes('MAX_TEXT_LENGTH'), 'Edge Function must define MAX_TEXT_LENGTH');
  assert.ok(edgeCode.includes('MAX_IMAGE_BASE64_LENGTH'), 'Edge Function must define MAX_IMAGE_BASE64_LENGTH');
  assert.ok(edgeCode.includes('ALLOWED_MIME_TYPES'), 'Edge Function must define ALLOWED_MIME_TYPES');
  assert.ok(edgeCode.includes('AbortController'), 'Edge Function must enforce timeout via AbortController');
  assert.doesNotMatch(edgeCode, /console\.error/, 'Edge Function must not leave console.error in production');
});
