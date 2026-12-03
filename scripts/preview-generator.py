#!/usr/bin/env python3
"""Generate one small share/redirect page per glossary term.

Runs AFTER `properdocs build`. For every entry in docs/assets/data/slang.json it
writes a tiny `misc/slang/<id>/index.html` whose only job is to carry per-term
Open Graph / Twitter meta (so a link to a specific term unfurls with that term's
share-card screenshot) and then meta-refresh the visitor to the term on the real
glossary page (`misc/slang/#<id>`).

These per-term pages are REDIRECTS, so they exist purely for social-share
unfurls - they are NOT added to the sitemap and are marked `noindex`, because a
sitemap should only list real 200-OK pages. The actual glossary content lives,
and gets indexed, on the single `misc/slang/` page.

Data source: slang.json (via slang_render.py), not the built HTML. The page's
"Copy Share Link" button copies the `<id>/` URL written here, so ids, screenshot
filenames (share-assets/<id>.png) and these routes can never drift apart.
"""
import os
import re
import html
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # scripts/ -> repo root (where slang_render.py lives next to main.py)
sys.path.insert(0, HERE)
sys.path.insert(0, ROOT)
from site_config import SITE_URL, PATH_PREFIX
from slang_render import load_slang, sorted_entries, summary

JSON_PATH = os.path.join(ROOT, "docs", "assets", "data", "slang.json")
HTML_PATH = os.path.join(ROOT, "site", "misc", "slang", "index.html")
OUTPUT_BASE = os.path.join(ROOT, "site", "misc", "slang")
SHARE_ASSETS = os.path.join(ROOT, "site", "share-assets")

MAX_DESC = 160  # OG description truncation length


def slugify(text):
    slug = text.strip().lower().replace(" ", "-")
    return re.sub(r"[^a-z0-9\-]", "", slug)


def make_payload(term, definition, slug):
    """The tiny redirect/share page for one term. Attribute values are escaped
    so a quote or angle bracket in a term/definition can't break the meta tags.
    Marked noindex: it's a share-card redirect, not an indexable page."""
    e_term = html.escape(term, quote=True)
    e_def = html.escape(definition, quote=True)
    img_path = f"share-assets/{slug}.png"
    dest = f"{PATH_PREFIX}misc/slang/#{slug}"
    return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="robots" content="noindex,follow">
    <title>{e_term} - Tactical Compendium</title>
    <meta property="og:title" content="{e_term} - Brown Dust II Glossary Definition">
    <meta property="og:description" content="{e_def}">
    <meta property="og:image" content="{SITE_URL}{img_path}">
    <meta property="og:type" content="website">
    <meta name="twitter:card" content="summary_large_image">
    <meta http-equiv="refresh" content="0; url={dest}">
    </head>
    <body>
    <p>Redirecting to Tactical Compendium... If not automated, <a href="{dest}">click here</a>.</p>
</body>
</html>"""


def write_route(slug, payload):
    route_dir = os.path.join(OUTPUT_BASE, slug)
    os.makedirs(route_dir, exist_ok=True)
    with open(os.path.join(route_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(payload)


def generate_routes():
    if not os.path.exists(HTML_PATH):
        print(f"Error: Could not find build file at {HTML_PATH} - run `properdocs build` first.")
        sys.exit(1)

    # clear previously generated per-term subfolders (keep files like index.html)
    print(f"Clearing old generated subfolders from '{OUTPUT_BASE}'...")
    for item in os.listdir(OUTPUT_BASE):
        item_path = os.path.join(OUTPUT_BASE, item)
        if os.path.isdir(item_path):
            shutil.rmtree(item_path)

    entries = sorted_entries(load_slang(JSON_PATH))

    count = 0
    for e in entries:
        term, term_slug = e["name"], e["id"]
        definition = summary(e)
        if len(definition) > MAX_DESC:
            definition = definition[: MAX_DESC - 3] + "..."

        payload = make_payload(term, definition, term_slug)
        write_route(term_slug, payload)

        for alias in e.get("slang", []) + e.get("rare_slang", []):
            alias_slug = slugify(alias)
            if not alias_slug or alias_slug == term_slug:
                continue

            target = alias_slug
            if os.path.exists(os.path.join(OUTPUT_BASE, alias_slug)):
                target = f"{alias_slug}-{term_slug}"
                print(f"Conflict for alias '{alias_slug}'. Created specific route: /misc/slang/{target}/")
            write_route(target, payload)

        count += 1

    print(f"Success! Processed {count} share-card redirect routes (not indexed, not in sitemap).")

    # The screenshot step is separate (and skipped by `./build.ps1 -Quick`); say so if images are missing.
    missing = [e["id"] for e in entries if not os.path.exists(os.path.join(SHARE_ASSETS, f"{e['id']}.png"))]
    if missing:
        print(f"Note: {len(missing)}/{len(entries)} share images are missing in {SHARE_ASSETS} "
              f"(screenshot step skipped or failed?) - og:image will 404 for those.")
    return count


if __name__ == "__main__":
    generate_routes()
