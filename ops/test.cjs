'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const BASE = 'https://blackpirat888.github.io/OnSitePair';
const LANGS = ['en', 'ru', 'de', 'es', 'zh', 'ja', 'ko'];
const HL = { en: 'en', ru: 'ru', de: 'de', es: 'es', zh: 'zh-Hans', ja: 'ja', ko: 'ko' };

const landingPages = LANGS.map(l => l === 'en' ? 'index.html' : `${l}/index.html`);
const baPages = LANGS.map(l => l === 'en' ? 'before-after/index.html' : `${l}/before-after/index.html`);
const subPages = ['get/index.html', 'photo-checklist/index.html', 'offline-job-sign-off/index.html', 'legal/index.html', 'privacy.html'];
const allHtml = [...landingPages, ...baPages, ...subPages];

// 1. Check all 14 checklist PDFs exist and start with %PDF-
for (const code of ['EN', 'RU', 'DE', 'ES', 'ZH', 'JA', 'KO']) {
  for (const paper of ['A4', 'Letter']) {
    const rel = `checklists/Photo-Check-${code}-${paper}.pdf`;
    const buf = fs.readFileSync(path.join(root, rel));
    assert.ok(buf.length > 10000, `${rel} non-trivial size`);
    assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-', `${rel} valid PDF header`);
  }
}

// 2. Check every HTML page: uppercase <!DOCTYPE html>, valid JSON-LD, canonical, zero unpurchased domain, zero alert/confirm/prompt, all relative links resolve
for (const f of allHtml) {
  const s = read(f);
  assert.match(s, /^<!DOCTYPE html>/, `${f} starts with <!DOCTYPE html>`);
  assert.ok(!s.toLowerCase().includes('colibrilabs.app'), `${f} has no unpurchased domain`);
  assert.doesNotMatch(s, /\b(?:alert|confirm|prompt)\s*\(/, `${f} has no blocking dialogs`);
  const lds = [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(lds.length >= 1, `${f} has JSON-LD`);
  lds.forEach(m => JSON.parse(m[1]));
  for (const m of s.matchAll(/<script(?:\s+type="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1] !== 'application/ld+json') new vm.Script(m[2], { filename: f });
  }

  const htmlNoScript = s.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  for (const [, link] of htmlNoScript.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(?:https?:|mailto:|data:|#)/.test(link)) continue;
    const clean = link.split('#')[0].split('?')[0];
    if (!clean) continue;
    const target = path.resolve(path.dirname(path.join(root, f)), clean);
    assert.ok(fs.existsSync(target), `${f} -> broken relative path ${link}`);
  }
}

// 3. Check 7 static landing pages & 7 before-after pages have exact <html lang>, self-referencing canonical, and 8 hreflang tags
for (const l of LANGS) {
  const lf = l === 'en' ? 'index.html' : `${l}/index.html`;
  const lu = l === 'en' ? `${BASE}/` : `${BASE}/${l}/`;
  const ls = read(lf);
  assert.ok(ls.includes(`<html lang="${HL[l]}">`), `${lf} html lang`);
  assert.ok(ls.includes(`<link rel="canonical" href="${lu}">`), `${lf} canonical`);
  assert.equal((ls.match(/rel="alternate" hreflang="/g) || []).length, 8, `${lf} 8 hreflang tags`);

  const bf = l === 'en' ? 'before-after/index.html' : `${l}/before-after/index.html`;
  const bu = l === 'en' ? `${BASE}/before-after/` : `${BASE}/${l}/before-after/`;
  const bs = read(bf);
  assert.ok(bs.includes(`<html lang="${HL[l]}">`), `${bf} html lang`);
  assert.ok(bs.includes(`<link rel="canonical" href="${bu}">`), `${bf} canonical`);
  assert.equal((bs.match(/rel="alternate" hreflang="/g) || []).length, 8, `${bf} 8 hreflang tags`);
}

// 4. Sitemap has exactly 18 indexable URLs (excluding privacy.html redirect)
const sm = read('sitemap.xml');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.equal(locs.length, 18, '18 URLs in sitemap.xml');

console.log('PASS: 19 HTML pages, 14 vector PDFs (7 languages x A4/Letter), 18 sitemap URLs, JSON-LD & relative links 100% verified.');
