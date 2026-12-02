// PR #9 tester bulguları (Hanware). hanware.js yoksa (PR9 merge edilmemiş) atlanır.
const test = require('node:test');
const assert = require('node:assert');
let hw = null;
try { hw = require('../server/hanware.js'); } catch { /* PR9 yok */ }
const opt = { skip: !hw && 'server/hanware.js yok' };

// K1: IP literal URL'ler iç ağ engelini atlamamalı (Node IP literal'de lookup çağırmaz)
const icAdresler = [
  'http://127.0.0.1:8080', 'http://0x7f000001', 'http://2130706433', 'http://127.1',
  'http://0.0.0.0', 'http://10.0.0.5', 'http://192.168.1.1', 'http://169.254.169.254',
  'http://100.64.0.1', 'http://[::1]', 'http://[::ffff:127.0.0.1]', 'http://[::ffff:7f00:1]',
  'http://[::]', 'http://[fd00::1]', 'http://[fe80::1]', 'http://[64:ff9b::7f00:1]',
];
test('K1: normBase IP literal iç ağ adreslerini reddeder', opt, () => {
  const eski = { ...process.env }; delete process.env.HANWARE_LOKAL_IZIN; process.env.HANWARE_HTTP_IZIN = '1';
  try {
    for (const u of icAdresler) {
      let ok = false; try { hw.normBase(u); ok = true; } catch { /* beklenen */ }
      assert.strictEqual(ok, false, u + ' kabul edildi');
    }
  } finally { process.env = eski; }
});
test('K1: privateIp eksik aralıkları da tanır', opt, () => {
  for (const ip of ['127.0.0.1', '0.0.0.0', '169.254.169.254', '100.64.0.1', '::1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', 'fec0::1', 'ff02::1'])
    assert.ok(hw.privateIp(ip), ip + ' iç adres sayılmadı');
  for (const ip of ['8.8.8.8', '2a00:1450::1']) assert.ok(!hw.privateIp(ip), ip + ' yanlışlıkla iç');
});
// V1: virgüllü miktar ('1,5') 0 sayılmamalı. qty dışa aktarılırsa test edilir.
test('V1: virgüllü miktar', { skip: !(hw && hw.qty) && 'qty dışa aktarılmıyor' }, () => {
  assert.strictEqual(hw.qty({ Menge: '1,5' }), 1.5);
  assert.strictEqual(hw.qty({ anzahl: 3 }), 3);
});
// Ö1 (yeni baseUrl'e kayıtlı şifre) ve V2 (bilinmeyen artikel) entegrasyon gerektirir:
// senaryolar PR #9 tester yorumunda (issuecomment-7359697688); düzeltme sonrası e2e eklenecek.
