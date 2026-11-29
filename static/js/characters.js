const search = document.getElementById('character-search');
const statusFilter = document.getElementById('status-filter');
const grid = document.getElementById('character-grid');
const previous = document.getElementById('previous-page');
const next = document.getElementById('next-page');
const statuses = {2: ['known', 'Known'], 1: ['unsure', 'Unsure'], 0: ['unknown', "Don't Know"]};
const characters = JSON.parse(document.getElementById('character-data').textContent).map(character => {
    const [status, label] = statuses[character.familiarity] || ['unreviewed', 'Not Reviewed'];
    return {...character, status, label, searchText: `${character.hanzi} ${character.pinyin} ${character.meaning || ''}`.toLocaleLowerCase()};
});
let filtered = characters;
let page = 0;
const pageSize = 200;
let pendingSearch;
function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}
function renderPage() {
    const fragment = document.createDocumentFragment();
    for (const character of filtered.slice(page * pageSize, (page + 1) * pageSize)) {
        const tile = element('article', `character-tile ${character.status}`, '');
        tile.dataset.status = character.status;
        const hanzi = element('span', 'tile-hanzi', character.hanzi);
        hanzi.lang = 'zh';
        const details = document.createElement('details');
        details.append(element('summary', '', 'Meaning'),
            element('p', '', character.meaning || 'No definition available.'),
            element('p', 'frequency-rank', `Frequency rank: ${character.rank}`));
        tile.append(element('span', 'order-number', `#${character.number}`), hanzi,
            element('span', 'tile-pinyin', character.pinyin),
            element('span', 'tile-status', character.label), details);
        fragment.append(tile);
    }
    grid.replaceChildren(fragment);
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    previous.disabled = page === 0;
    next.disabled = page + 1 >= pages;
    document.getElementById('page-label').textContent = `Page ${page + 1} of ${pages}`;
    document.getElementById('result-count').textContent = `${filtered.length.toLocaleString()} of ${characters.length.toLocaleString()} characters · numbered in learning order`;
    document.getElementById('empty-results').hidden = filtered.length !== 0;
}
function filterCharacters() {
    const term = search.value.trim().toLocaleLowerCase();
    filtered = characters.filter(character => (statusFilter.value === 'all' || character.status === statusFilter.value) && character.searchText.includes(term));
    page = 0;
    renderPage();
}
search.addEventListener('input', () => {
    clearTimeout(pendingSearch);
    pendingSearch = setTimeout(filterCharacters, 150);
});
statusFilter.addEventListener('change', filterCharacters);
previous.addEventListener('click', () => { if (page > 0) { page--; renderPage(); } });
next.addEventListener('click', () => { if ((page + 1) * pageSize < filtered.length) { page++; renderPage(); } });
window.addEventListener('pageshow', filterCharacters);
