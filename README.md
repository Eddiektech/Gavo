# Gavo

A free, interactive map of the world's AI data centres: where they are, who runs them, how much electricity they use and what demand could look like by 2050.

**Site:** https://gavo.pages.dev/

## How it stays up to date

A GitHub Action runs `scripts/update.py` every day at 05:17 UTC, and saves the result; Cloudflare Pages publishes the `site` folder on every change. If a source is down, shrinks sharply or changes format, that source is skipped and the last good data stays. Sites it finds but cannot place with confidence go to `scripts/review.json` for a person to check.

| Source | What it gives | Terms |
|---|---|---|
| [Epoch AI, AI data centers](https://epoch.ai/data/ai-data-centers) | Dated build timelines and new sites | CC BY 4.0 |
| [Ted Ngai, AI Data Centers](https://tedngai.github.io/datacenter-efficiency-study/) | Campus status, capacity, notes | CC BY 4.0 |
| [Our World in Data, energy](https://github.com/owid/energy-data) | National electricity demand and mix | CC BY 4.0 |
| [Ringmast4r, Global Data Center Map](https://github.com/Ringmast4r/Global-Data-Center-Map) | A few planned AI projects (not refreshed daily) | Free with credit |

IEA and BloombergNEF scenario figures are quoted with credit and updated by hand.

## Limits

Most electricity figures are estimates: capacity multiplied by an assumed average use. China is under-counted because few of its sites are public. Announced dates often slip.

## Run it yourself

```
python3 scripts/update.py
python3 -m http.server -d site
```

## Traffic

Paste a Cloudflare Web Analytics token into `site/config.js`.
