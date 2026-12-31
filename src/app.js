const form = document.querySelector('.filters');
const search = document.querySelector('#search');
const clearSearch = document.querySelector('.clear-search');
const entries = [...document.querySelectorAll('.entry')];
const emptyState = document.querySelector('.empty-state');
const count = document.querySelector('#result-count');
const stats = [...document.querySelectorAll('.stat[data-status-filter]')];
let selectedStatus = 'all';

function filterEntries() {
  const query = search.value.trim().toLocaleLowerCase('en');
  let visible = 0;
  for (const entry of entries) {
    const matches = (entry.dataset.title.toLocaleLowerCase('en').includes(query)
      || (entry.dataset.author ?? '').toLocaleLowerCase('en').includes(query))
      && (selectedStatus === 'all' || entry.dataset.status === selectedStatus);
    entry.hidden = !matches;
    if (matches) visible += 1;
  }
  emptyState.hidden = visible !== 0;
  count.textContent = `Showing ${visible} of ${entries.length} ${count.dataset.noun}`;
  for (const stat of stats) {
    stat.setAttribute('aria-pressed', String(stat.dataset.statusFilter === selectedStatus));
  }
  clearSearch.hidden = search.value.length === 0;
}

form.hidden = false;
for (const stat of stats) {
  stat.disabled = false;
  stat.addEventListener('click', () => {
    selectedStatus = stat.dataset.statusFilter;
    filterEntries();
  });
}
form.addEventListener('submit', (event) => event.preventDefault());
search.addEventListener('input', filterEntries);
search.addEventListener('search', filterEntries);
clearSearch.addEventListener('click', () => {
  search.value = '';
  filterEntries();
  search.focus();
});
window.addEventListener('pageshow', filterEntries);
filterEntries();
