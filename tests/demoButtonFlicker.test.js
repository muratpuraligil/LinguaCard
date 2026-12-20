import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const appPath = path.resolve(process.cwd(), 'src/App.tsx');
const dashboardPath = path.resolve(process.cwd(), 'src/components/Dashboard.tsx');

test('App.tsx kullanıcı kelimeleri yüklenmeden isWordsLoaded durumunu false tutmalı ve Dashboard a aktarmalı', () => {
  const code = fs.readFileSync(appPath, 'utf8');

  assert.match(
    code,
    /const\s+\[isWordsLoaded,\s*setIsWordsLoaded\]\s*=\s*useState\(false\)/,
    'App.tsx içinde isWordsLoaded başlangıçta false olmalı'
  );
  assert.match(
    code,
    /setIsWordsLoaded\(true\)/,
    'App.tsx kelimeler yüklendiğinde isWordsLoaded değerini true yapmalı'
  );
  assert.match(
    code,
    /isWordsLoaded=\{isWordsLoaded\}/,
    'App.tsx isWordsLoaded prop unu Dashboard bileşenine aktarmalı'
  );
});

test('Dashboard.tsx Demo Veri Yükle butonunu yalnızca isWordsLoaded true ve words boşken göstermeli', () => {
  const code = fs.readFileSync(dashboardPath, 'utf8');

  assert.match(
    code,
    /isWordsLoaded\?:\s*boolean/,
    'DashboardProps içinde isWordsLoaded prop tanımı olmalı'
  );
  assert.match(
    code,
    /\{\s*isWordsLoaded\s*&&\s*words\.length\s*===\s*0\s*&&\s*\(/,
    'Demo Veri Yükle butonu sadece isWordsLoaded && words.length === 0 iken render edilmeli'
  );
});
