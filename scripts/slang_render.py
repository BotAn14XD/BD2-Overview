"""Build-time renderer for the slang glossary.

Reads docs/assets/data/slang.json and emits the same <li class="slang-item">
markup the page used to contain by hand, so the existing search/filter JS, the
CSS and the screenshot tool keep working unchanged.

Hook it up in main.py (inside define_env, anywhere after `env` is available):

    from slang_render import register_slang
    ...
    register_slang(env)

and use {{ slang_filters() }} and {{ slang_list() }} in slang.md.
"""
import itertools
import json
import os
import re
from html import escape

# Display order of the filter buttons -> CSS class of the coloured category tag.
# Adding a category = one line here + one colour rule in slang.css.
CATEGORIES = [
    ("Character", "character-tag"),
    ("Content", "content-tag"),
    ("Costume", "costume-tag"),
    ("Game Mechanics", "game-tag"),
    ("Gear", "gear-tag"),
    ("Resource", "resource-tag"),
    ("Miscellaneous", "miscellaneous-tag"),
]
_CLASS = dict(CATEGORIES)

_ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

# Inline markup allowed in "description":
#   [text](https://url)      -> <a href>
#   [[Term]]                 -> cross-link that searches the glossary for Term
#   [[Term|shown text]]      -> same, with different visible text
#   *text*                   -> <i>text</i>
#   blank line               -> new paragraph
_XLINK = re.compile(r"\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]")
_LINK = re.compile(r'\[([^\]]+?)\]\((https?://[^)\s"]+)\)')
_ITALIC = re.compile(r"\*([^*]+?)\*")


def _clean(s):
    """Same normalisation the page's search JS applies (cleanText)."""
    return re.sub(r"\s+", " ", s.replace("-", " ")).strip().upper()


def _xlink(term, label):
    js = term.replace("\\", "\\\\").replace("'", "\\'").replace('"', "&quot;")
    return f'<span class="cross-link" onclick="searchFor(\'{js}\')">{label}</span>'


def _inline(text):
    t = escape(text, quote=False)
    t = _XLINK.sub(lambda m: _xlink(m.group(1).strip(), (m.group(2) or m.group(1)).strip()), t)
    t = _LINK.sub(lambda m: f'<a href="{m.group(2)}">{m.group(1)}</a>', t)
    return _ITALIC.sub(r"<i>\1</i>", t)


def load_slang(path):
    """Load + validate. Raises ValueError listing every problem at once."""
    with open(path, encoding="utf-8") as f:
        entries = json.load(f)

    errors, warnings = [], []
    seen_ids = {}
    haystacks = []  # what the page's search box matches against, per entry

    for i, e in enumerate(entries):
        label = e.get("name") or e.get("id") or f"#{i}"
        for key in ("id", "name", "category", "description"):
            if not str(e.get(key, "")).strip():
                errors.append(f"{label}: missing '{key}'")
        eid = e.get("id", "")
        if eid and not _ID_RE.match(eid):
            errors.append(f"{label}: id '{eid}' must be lowercase a-z, 0-9 and single dashes")
        if eid in seen_ids:
            errors.append(f"{label}: id '{eid}' already used by '{seen_ids[eid]}'")
        seen_ids[eid] = label
        if e.get("category") not in _CLASS:
            errors.append(f"{label}: unknown category '{e.get('category')}' (known: {', '.join(_CLASS)})")

        seen = {}
        for field in ("slang", "rare_slang", "keywords"):
            for s in e.get(field, []):
                if _clean(s) in seen:
                    errors.append(f"{label}: '{s}' in '{field}' duplicates an entry in '{seen[_clean(s)]}'")
                seen[_clean(s)] = field
        haystacks.append(" ".join([_clean(e.get("name", "")), *seen]))

    def _search_hits(term):
        t = _clean(term)
        if len(t) <= 2:  # the page uses a whole-word match for very short queries
            rx = re.compile(r"\b" + re.escape(t) + r"\b")
            return any(rx.search(h) for h in haystacks)
        return any(t in h for h in haystacks)

    for e in entries:
        for m in _XLINK.finditer(e.get("description", "")):
            if not _search_hits(m.group(1)):
                warnings.append(f"{e.get('name')}: cross-link [[{m.group(1)}]] would find nothing when clicked")

    for w in warnings:
        print(f"[WARNING] slang.json: {w}")
    if errors:
        raise ValueError("slang.json has errors:\n  " + "\n  ".join(errors))
    return entries


def _letter(name):
    c = name[:1].upper()
    return c if ("A" <= c <= "Z") else "#"


def _entry_html(e):
    kw = e.get("keywords")
    attrs = f' data-keywords="{escape(" ".join(kw))}"' if kw else ""
    tags = [f'<span class="alias-tag {_CLASS[e["category"]]} ignore-exact">{escape(e["category"])}</span>']
    tags += [f'<span class="alias-tag">{escape(s, quote=False)}</span>' for s in e.get("slang", [])]
    tags += [f'<span class="alias-tag rare-tag">{escape(s, quote=False)}</span>' for s in e.get("rare_slang", [])]
    paras = "".join(f"<p>{_inline(p)}</p>" for p in re.split(r"\n\s*\n", e["description"].strip()))
    return (
        f'<li class="slang-item" id="{e["id"]}"{attrs}>'
        f'<div class="slang-head"><h3>{escape(e["name"], quote=False)}</h3>'
        f'<span class="slang-share"><button type="button" class="slang-share-btn" '
        f'data-id="{e["id"]}">Copy Share Link</button></span></div>'
        f'<div class="alias-container">{"".join(tags)}</div>'
        f"{paras}</li>"
    )


def sorted_entries(entries):
    """Display order: A-Z by name (case-insensitive), non-letters last."""
    return sorted(entries, key=lambda e: (_letter(e["name"]) == "#", e["name"].casefold()))


def plain_text(markup):
    """Description markup -> plain text (for og:description etc.)."""
    t = _XLINK.sub(lambda m: (m.group(2) or m.group(1)).strip(), markup)
    t = _LINK.sub(lambda m: m.group(1), t)
    return re.sub(r"\s+", " ", _ITALIC.sub(r"\1", t)).strip()


def summary(entry):
    """Plain text of the first paragraph of an entry's description."""
    return plain_text(re.split(r"\n\s*\n", entry["description"].strip())[0])


def render_list(entries):
    ordered = sorted_entries(entries)
    groups = []
    for letter, items in itertools.groupby(ordered, key=lambda e: _letter(e["name"])):
        lis = "\n".join(_entry_html(e) for e in items)
        groups.append(
            f'<div class="alpha-group"><h2 class="letter-heading">{letter}</h2>'
            f'<ul class="slang-list">\n{lis}\n</ul></div>'
        )
    return "\n".join(groups)  # no blank lines: python-markdown must treat it as one raw HTML block


def render_filters():
    btns = []
    for name, _ in CATEGORIES:
        btn_id = re.sub(r"\s+", "-", name)  # must match the id toggleCategory() looks up
        btns.append(f"<button id=\"btn-{btn_id}\" onclick=\"toggleCategory('{name}')\">{name}</button>")
    return '<div class="quick-filters">' + "".join(btns) + "</div>"


def register_slang(env):
    json_path = os.path.join(env.project_dir, "docs", "assets", "data", "slang.json")

    @env.macro
    def slang_filters():
        return render_filters()

    @env.macro
    def slang_list():
        return render_list(load_slang(json_path))