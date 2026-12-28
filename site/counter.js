/* How many different people have visited this site? No cookies, no accounts. Runs on this site only, never in the extension.
   The browser turns the IP address into a one-way code and sends that code, not the address, to the counter service (Abacus).
   The total goes up by one when the service has not seen the code before. If the service is down, the line stays hidden. */
{
  const API = 'https://abacus.jasoncameron.dev/';
  // Local copies count under their own name, so tests never change the real total.
  const SITE = location.hostname === 'boracomet.github.io' ? 'application-tracker-site' : 'application-tracker-test';

  const ask = async (path) => {
    const r = await fetch(API + path, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!r.ok) throw new Error('counter ' + r.status);
    return (await r.json()).value;
  };

  // Slow on purpose: a plain hash of an IPv4 address could be reversed by trying them all.
  const code = async (ip) => {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(ip), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SITE), iterations: 600000 }, key, 128);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  const isNew = async () => {
    const r = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', cache: 'no-store' });
    const ip = (await r.text()).trim();
    if (!r.ok || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) throw new Error('could not read the IP');
    return (await ask('hit/' + SITE + '/' + (await code(ip)))) === 1;
  };

  (async () => {
    // Without an IP the visit is not counted, but the total is still shown.
    const fresh = await isNew().catch(() => false);
    const total = await ask((fresh ? 'hit/' : 'get/') + SITE + '/total');
    const box = document.getElementById('visits');
    box.querySelector('b').textContent = total.toLocaleString('en-US');
    box.querySelector('span').textContent = total === 1 ? 'person has' : 'people have';
    box.hidden = false;
  })().catch(() => {});
}
