// Traffic measurement. Paste the token from Cloudflare > Web Analytics between the quotes to switch it on.
// The token is not a secret: every visitor's browser can see it.
const CLOUDFLARE_ANALYTICS_TOKEN = '8187987599cb4d4ebd6b518b3a60f2b3';
if (/^[a-f0-9]{32}$/i.test(CLOUDFLARE_ANALYTICS_TOKEN)) {
  const s = document.createElement('script'); s.type = 'module'; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.dataset.cfBeacon = JSON.stringify({token: CLOUDFLARE_ANALYTICS_TOKEN}); document.head.append(s);
  document.getElementById('pv0').textContent = 'It counts visits with Cloudflare Web Analytics: pages, countries, referring sites and device types. That service does not use cookies here or build a profile of you.';
}
