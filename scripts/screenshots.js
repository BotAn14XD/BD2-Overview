// Capture one share-card screenshot per glossary term into site/share-assets/.
//
// Incremental: screenshots are cached in .cache/share-assets/ (which survives
// across builds, unlike site/ which properdocs wipes each time), keyed by a
// hash of each term's rendered HTML. On a build where the slang page didn't
// change, every term is a cache hit and NO new screenshots are taken - the
// cached PNGs are just copied into site/share-assets/. Only terms whose markup
// actually changed are re-shot. This turns a full multi-minute re-shoot of the
// whole glossary into "re-shoot the handful that changed."
//
// Run AFTER `properdocs build`.  Needs Chrome (puppeteer) only to read the DOM
// and shoot the changed items.

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SLANG_INDEX = path.resolve(ROOT, 'site/misc/slang/index.html');
const SITE_OUT = path.resolve(ROOT, 'site/share-assets');
const CACHE_DIR = path.resolve(ROOT, '.cache/share-assets');
const MANIFEST = path.join(CACHE_DIR, 'manifest.json');

const FORCE = process.argv.includes('--force');   // ignore the cache and re-shoot everything

// The cache key covers each term's HTML *and* the slang stylesheet(s), so a CSS change that
// alters how a card looks invalidates the cache. Only stylesheets with "slang" in their name
// are hashed - hashing the whole theme would re-shoot all terms on any unrelated CSS tweak.
// After a theme change that does affect the cards, run with --force.
function slangStyleSalt() {
    const html = fs.readFileSync(SLANG_INDEX, 'utf-8');
    const hash = crypto.createHash('sha256');
    const used = [];
    for (const m of html.matchAll(/<link[^>]+href="([^"]+\.css[^"]*)"/g)) {
        const href = m[1];
        if (/^(https?:)?\/\//.test(href) || !/slang/i.test(href)) continue;
        const file = path.resolve(path.dirname(SLANG_INDEX), href.split(/[?#]/)[0]);
        if (fs.existsSync(file)) { hash.update(fs.readFileSync(file)); used.push(path.relative(ROOT, file)); }
    }
    console.log(used.length
        ? `Style salt from: ${used.join(', ')}`
        : 'Note: no slang-specific stylesheet found on the page - CSS changes will NOT invalidate the cache (use --force).');
    return hash.digest('hex');
}

function slugify(title) {
    return title.toLowerCase().replace(/ /g, '-').replace(/[^a-z0-9\-]/g, '');
}

function loadManifest() {
    try {
        return JSON.parse(fs.readFileSync(MANIFEST, 'utf-8'));
    } catch {
        return {};
    }
}

(async () => {
    if (!fs.existsSync(SLANG_INDEX)) {
        console.error("Error: Build folder not found! Make sure to run 'properdocs build' first.");
        process.exit(1);
    }

    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.mkdirSync(SITE_OUT, { recursive: true });

    const manifest = FORCE ? {} : loadManifest();
    const styleSalt = slangStyleSalt();
    const nextManifest = {};

    let browser;
    let page;
    let items = [];

    // We only need to launch Chrome if something might need re-shooting. But we
    // must read the DOM to know the hashes, so launch, then decide per item.
    try {
        browser = await puppeteer.launch({ args: ['--no-sandbox'] });
    } catch (err) {
        console.error("\nCould not launch Chrome for screenshots.");
        console.error("If this is your first local build, install the browser once with:");
        console.error("    npx puppeteer browsers install chrome\n");
        console.error("Original error:", err.message);
        process.exit(1);
    }

    try {
        page = await browser.newPage();
        await page.setViewport({ width: 1200, height: 1080, deviceScaleFactor: 2 });
        await page.goto(`file://${SLANG_INDEX}`, { waitUntil: 'networkidle2' });
        // The "Copy Share Link" button must not appear in the shared images.
        await page.addStyleTag({ content: '.slang-share { display: none !important; }' });

        items = await page.$$('.slang-item');
        console.log(`Found ${items.length} slang items.`);

        let shot = 0, reused = 0, skipped = 0;

        for (const item of items) {
            const titleText = await item.$eval('h3', el => el.innerText).catch(() => '');
            // The id comes from slang.json (stable permalink); fall back to the title for old markup.
            const slug = (await item.evaluate(el => el.id)) || slugify(titleText);
            if (!slug) { skipped++; continue; }

            // Hash only what affects the picture: drop state the page's own JS adds at runtime
            // (inline display style, exact-match highlight) and the hidden share button.
            const html = await item.evaluate(el => {
                const c = el.cloneNode(true);
                c.removeAttribute('style');
                c.classList.remove('exact-match');
                c.querySelectorAll('.slang-share').forEach(n => n.remove());
                return c.outerHTML;
            });
            const hash = crypto.createHash('sha256').update(styleSalt).update(html).digest('hex');
            nextManifest[slug] = hash;

            const cachePng = path.join(CACHE_DIR, `${slug}.png`);
            const sitePng = path.join(SITE_OUT, `${slug}.png`);

            // Cache hit: same hash AND the cached image still exists -> reuse it.
            if (manifest[slug] === hash && fs.existsSync(cachePng)) {
                fs.copyFileSync(cachePng, sitePng);
                reused++;
                continue;
            }

            // Miss: (re)shoot into the cache, then copy into the site.
            const box = await item.boundingBox();
            if (box) {
                await page.screenshot({
                    path: cachePng,
                    clip: {
                        x: box.x - 20,
                        y: box.y - 20,
                        width: box.width + 40,
                        height: box.height + 40,
                    },
                });
            } else {
                await item.screenshot({ path: cachePng });
            }
            fs.copyFileSync(cachePng, sitePng);
            shot++;
        }

        // Persist the new manifest and prune cache files no longer referenced.
        fs.writeFileSync(MANIFEST, JSON.stringify(nextManifest, null, 0));
        for (const file of fs.readdirSync(CACHE_DIR)) {
            if (file === 'manifest.json') continue;
            const slug = file.replace(/\.png$/, '');
            if (!(slug in nextManifest)) {
                fs.rmSync(path.join(CACHE_DIR, file), { force: true });
            }
        }

        console.log(`Screenshots: ${shot} shot, ${reused} reused from cache, ${skipped} skipped (no title).`);
        console.log('All screenshots ready in site/share-assets/.');
    } finally {
        await browser.close();
    }
})();
