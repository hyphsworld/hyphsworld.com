/** @jest-environment node */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '..', 'creator-profile-live.js'), 'utf8');

async function profile(data, error = null, file = 'creator-young-tez.html') {
  const dom = new JSDOM(`<h1 id="creator-name"><span class="creator-name-text">Original</span><span class="world-verification-badge">VERIFIED</span></h1>
    <div class="creator-hero"><p class="location">City</p><img class="hero-image" src="original.jpg"></div>
    <p class="creator-roles" data-es="Original">Artist</p><p class="hero-story" data-en="Original">Editorial bio</p>`,
    { url: `https://hyphsworld.com/${file}`, runScripts: 'outside-only' });
  const filters = [];
  const query = { eq: (key, value) => { filters.push([key, value]); return query; }, maybeSingle: async () => ({ data, error }) };
  const select = jest.fn(() => query);
  dom.window.HWAuth = { getClient: async () => ({ from: table => { expect(table).toBe('creators'); return { select }; } }) };
  const images = [];
  dom.window.Image = class { set src(value) { images.push(value); if (this.onload) this.onload(); } };
  dom.window.eval(source);
  await new Promise(resolve => setTimeout(resolve, 0));
  return { dom, filters, select, images };
}

test('dashboard-owned public fields render as text while the verified badge remains', async () => {
  const { dom, filters, select, images } = await profile({ display_name: '<img src=x onerror=alert(1)>', headline: 'Artist • Skater', location: 'Chicago', bio: 'My own story', image_url: 'new-cover.jpg' });
  const doc = dom.window.document;
  expect(doc.querySelector('.creator-name-text').textContent).toBe('<img src=x onerror=alert(1)>');
  expect(doc.querySelector('#creator-name img')).toBeNull();
  expect(doc.querySelector('.world-verification-badge').textContent).toBe('VERIFIED');
  expect(doc.querySelector('.hero-story').textContent).toBe('My own story');
  expect(doc.querySelector('.hero-story').hasAttribute('data-en')).toBe(false);
  expect(doc.querySelector('.creator-roles').textContent).toBe('Artist • Skater');
  expect(images).toEqual(['https://hyphsworld.com/new-cover.jpg']);
  expect(filters).toEqual([['slug', 'young-tez'], ['status', 'published']]);
  expect(select).toHaveBeenCalledWith('display_name,headline,location,bio,image_url');
  dom.window.close();
});

test('failed query retains editorial fallback and never loads unsafe artwork', async () => {
  const failed = await profile(null, { message: 'offline' });
  expect(failed.dom.window.document.querySelector('.hero-story').textContent).toBe('Editorial bio');
  failed.dom.window.close();
  const unsafe = await profile({ image_url: 'javascript:alert(1)' });
  expect(unsafe.images).toEqual([]);
  expect(unsafe.dom.window.document.querySelector('.hero-image').getAttribute('src')).toBe('original.jpg');
  unsafe.dom.window.close();
});

test.each(['creator-ykomusic.html', 'creator-kili-631.html'])('new Latin worlds load their own published data: %s', async file => {
  const { dom, filters } = await profile({ bio: 'Creator copy' }, null, file);
  expect(filters[0]).toEqual(['slug', file.replace('creator-', '').replace('.html', '')]);
  dom.window.close();
});


test('every public creator page loads the client before its live profile and published creations', () => {
  const root = path.join(__dirname, '..');
  const files = fs.readdirSync(root).filter(file => file.endsWith('.html') && /<body class="[^"]*creator-profile/.test(fs.readFileSync(path.join(root, file), 'utf8')));
  expect(files).toHaveLength(10);
  for (const file of files) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const dom = new JSDOM(html);
    const scripts = Array.from(dom.window.document.querySelectorAll('script[src]'), node => node.getAttribute('src').split('?')[0]);
    expect({ file, config: scripts.includes('supabase-config.js'), auth: scripts.includes('auth-client.js'), publications: scripts.includes('creator-published-media.js') }).toEqual({ file, config: true, auth: true, publications: true });
    expect(scripts.indexOf('supabase-config.js')).toBeLessThan(scripts.indexOf('auth-client.js'));
    expect(scripts.indexOf('auth-client.js')).toBeLessThan(scripts.indexOf('creator-profile-live.js'));
    expect(scripts.indexOf('auth-client.js')).toBeLessThan(scripts.indexOf('creator-published-media.js'));
    dom.window.close();
  }
});

test('bio URLs become safe clickable links without changing the creator story', async () => {
  const bio = 'Music: https://example.com/music?track=1&source=bio\nShop: www.example.com/shop. Follow @creator';
  const { dom } = await profile({ bio });
  const story = dom.window.document.querySelector('.hero-story');
  const links = [...story.querySelectorAll('a')];
  expect(story.textContent).toBe(bio);
  expect(links.map(a => a.href)).toEqual(['https://example.com/music?track=1&source=bio', 'https://www.example.com/shop']);
  for (const link of links) {
    expect(link.target).toBe('_blank');
    expect(link.rel.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer', 'ugc']));
    expect(link.style.textDecoration).toBe('underline');
  }
  expect(story.hasAttribute('data-no-translate')).toBe(true);
  expect(story.style.whiteSpace).toBe('pre-line');
  expect(story.style.overflowWrap).toBe('anywhere');
  dom.window.close();
});

test.each([
  ['Visit (https://example.com/album).', 'https://example.com/album'],
  ['My story.https://www.instagram.com/', 'https://www.instagram.com/'],
  ['Listen: https://example.com/Track_(Live)!', 'https://example.com/Track_(Live)'],
  ['HTTP://example.com/artist,', 'http://example.com/artist'],
  ['WWW.example.com/music;', 'https://www.example.com/music'],
])('bio links retain valid paths and leave punctuation outside: %s', async (bio, expected) => {
  const { dom } = await profile({ bio });
  expect(dom.window.document.querySelector('.hero-story a').href).toBe(expected);
  expect(dom.window.document.querySelector('.hero-story').textContent).toBe(bio);
  dom.window.close();
});

test.each([
  'javascript:alert(1) data:text/html,test vbscript:msgbox(1)',
  'example.com @creator me@www.example.com',
  'https:// https://user:password@example.com javascript:https://example.com',
  '<script>alert(1)</script><img src=x onerror=alert(1)>',
])('unsafe URLs and HTML remain plain text: %s', async bio => {
  const { dom } = await profile({ bio });
  const story = dom.window.document.querySelector('.hero-story');
  expect(story.textContent).toBe(bio);
  expect(story.querySelector('a,script,img,iframe')).toBeNull();
  dom.window.close();
});

test('markup around a valid link is harmless text and does not create event handlers', async () => {
  const bio = '<a onclick="alert(1)">https://example.com</a>';
  const { dom } = await profile({ bio });
  const story = dom.window.document.querySelector('.hero-story');
  expect(story.textContent).toBe(bio);
  expect(story.querySelectorAll('a')).toHaveLength(1);
  expect(story.querySelector('[onclick]')).toBeNull();
  expect(story.querySelector('a').href).toBe('https://example.com/');
  dom.window.close();
});
