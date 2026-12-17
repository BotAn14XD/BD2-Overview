---

description: The Glossary of Slang used in the Brown Dust II Community.
comments: true
hero: assets/images/site-assets/index-pc-nav/index-pc-nav-9.avif
icon: material/book-search
hide:
  - toc

---

![Game Slang](../assets/images/site-assets/index-pc-nav/index-pc-nav-9.avif){: .card-header-img fetchpriority=high loading=eager }
# Game Slang {: .sr-only }

<input type="text" id="slangSearch" onkeyup="filterSlang()" placeholder="Search for slang or full name..." class="slang-search-box">

{{ slang_filters() }}

<div id="slang-counter" class="slang-counter"></div>

<!-- Entries live in docs/assets/data/slang.json and are rendered at build time by slang_render.py.
     Description markup: [text](url) link, [[Term]] / [[Term|text]] cross-link, *italic*, blank line = new paragraph. -->
{{ slang_list() }}

<script>
var searchTimeout = null;
var activeCategory = "";

function toggleCategory(category) {
    if (activeCategory === category) {
        activeCategory = "";
    } else {
        activeCategory = category;
    }

    let buttons = document.querySelectorAll('.quick-filters button');
    buttons.forEach(btn => btn.classList.remove('active-filter'));

    if (activeCategory !== "") {
        let safeId = 'btn-' + activeCategory.replace(/\s+/g, '-'); 
        let activeBtn = document.getElementById(safeId);
        if (activeBtn) activeBtn.classList.add('active-filter');
    }

    filterSlang();
}

function applyUrlSearch() {
    const searchBox = document.getElementById("slangSearch"); 
    if (!searchBox) return; 

    const urlParams = new URLSearchParams(window.location.search);
    const searchQuery = urlParams.get('term'); 

    if (searchQuery) {
        searchBox.value = searchQuery;
        filterSlang(); 
    }
}

if (typeof document$ !== "undefined") {
    document$.subscribe(applyUrlSearch);
} else {
    document.addEventListener("DOMContentLoaded", applyUrlSearch);
}

function searchFor(term) {
    let searchInput = document.getElementById("slangSearch");
    searchInput.value = term;
    activeCategory = "";
    let buttons = document.querySelectorAll('.quick-filters button');
    buttons.forEach(btn => btn.classList.remove('active-filter'));
    filterSlang();
    searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
}


function filterSlang() {
    let searchBox = document.getElementById("slangSearch");
    if (!searchBox) return; 

    if (searchTimeout) {
        clearTimeout(searchTimeout);
    }

    searchTimeout = setTimeout(function() {
        const cleanText = (str) => {
            if (!str) return "";
            return str.replace(/-/g, ' ').toUpperCase().replace(/\s+/g, ' ').trim();
        };

        let rawInput = searchBox.value; 
        let inputText = cleanText(rawInput);
        let categoryInput = cleanText(activeCategory); 
        
        let groups = document.getElementsByClassName("alpha-group");
        let totalVisible = 0; 

        for (let i = 0; i < groups.length; i++) {
            let items = groups[i].getElementsByClassName("slang-item");
            let visibleCount = 0;

            for (let j = 0; j < items.length; j++) {
                let item = items[j];
                
                let title = item.querySelector('h3');
                let titleText = title ? cleanText(title.textContent) : "";
                
                let tags = item.querySelectorAll('.alias-tag, .tag-rare, .rare-tag, [class*="tag-"]');
                let tagsText = "";
                let itemHasCategory = false; 
                
                let ignoredCategories = ["CHARACTER", "COSTUME", "CONTENT", "GAME MECHANICS", "GEAR", "RESOURCE"];

                for (let k = 0; k < tags.length; k++) {
                    let singleTagText = cleanText(tags[k].textContent);

                    if (categoryInput !== "" && singleTagText === categoryInput) {
                        itemHasCategory = true;
                    }

                    if (!ignoredCategories.includes(singleTagText)) {
                        tagsText += singleTagText + " ";
                    }
                }
                let hiddenKeywords = item.getAttribute("data-keywords");
                let keywordsText = hiddenKeywords ? cleanText(hiddenKeywords) : "";
                let searchableText = titleText + " " + tagsText + " " + keywordsText;

                let passesText = false;
                if (inputText === "") {
                    passesText = true;
                } else if (inputText.length <= 2) {
                    let regex = new RegExp("\\b" + inputText + "\\b");
                    passesText = regex.test(searchableText);
                } else {
                    passesText = (searchableText.indexOf(inputText) > -1);
                }
                let passesCategory = (categoryInput === "" || itemHasCategory);

                if (passesText && passesCategory) {
                    item.style.display = "";
                    visibleCount++;
                    totalVisible++; 

                    let isExact = false;
                    if (inputText !== "") {
                        if (titleText === inputText) isExact = true;
                        if (keywordsText.indexOf(inputText) > -1) {
                            let keywordsArray = keywordsText.split(" ");
                            if (keywordsArray.includes(inputText)) isExact = true;
                        }
                        
                        for (let k = 0; k < tags.length; k++) {
                            if (tags[k].classList.contains("ignore-exact")) continue; 
                            if (cleanText(tags[k].textContent) === inputText) isExact = true;
                        }
                    }

                    if (isExact) {
                        if (!item.classList.contains("exact-match")) item.classList.add("exact-match");
                    } else {
                        if (item.classList.contains("exact-match")) item.classList.remove("exact-match");
                    }

                } else {
                    item.style.display = "none";
                    if (item.classList.contains("exact-match")) item.classList.remove("exact-match");
                }
            }

            if (visibleCount === 0) {
                groups[i].style.display = "none";
            } else {
                groups[i].style.display = "";
            }
        }
        
        let counterDiv = document.getElementById("slang-counter");
        if (counterDiv) {
            let word = (totalVisible === 1) ? "term" : "terms";

            if (totalVisible === 0) {
                counterDiv.textContent = "No terms found";
            } else if (inputText === "" && categoryInput === "") {
                counterDiv.textContent = "Showing all " + totalVisible + " " + word;
            } else {
                counterDiv.textContent = "Found " + totalVisible + " " + word;
            }
        }
        
    }, 250); 
}

document.addEventListener("DOMContentLoaded", filterSlang);

function slangCopyText(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    ta.remove();
}

if (!window.slangShareBound) {
    window.slangShareBound = true;
    document.addEventListener('click', function (e) {
        const btn = e.target.closest('.slang-share-btn');
        if (!btn) return;
        const base = location.origin + location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
        const url = base + btn.dataset.id + '/';
        const done = function () {
            const label = btn.dataset.label || btn.textContent;
            btn.dataset.label = label;
            btn.textContent = 'Copied!';
            setTimeout(function () { btn.textContent = label; }, 1500);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url).then(done, function () { slangCopyText(url, done); });
        } else {
            slangCopyText(url, done);
        }
    });
}

</script>

<style>
.md-typeset a[target="_blank"]::after,
.md-typeset a[href^="http://"]::after,
.md-typeset a[href^="https://"]::after {
    display: none !important;
}
</style>