'use strict';

function normalized(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

function matches(row, query) {
  const number = /^(?:dz\s*|дц\s*)?0*(\d+)([a-z]?)$/i.exec(query.trim());
  if (number) return row.dz === 'DZ' + number[1].padStart(4, '0') + number[2].toLowerCase();
  const term = normalized(query);
  return Boolean(term) && [row.title, row.pinyin, row.kr, row.alias, row.aliases, row.slug].some(field => field && normalized(field).includes(term));
}

function enableSearch() {
  const form = document.getElementById('dao-search');
  const input = form.elements.query;
  const list = document.getElementById('dao-results');
  const status = document.getElementById('dao-count');
  const more = document.getElementById('dao-more');
  let catalogue;
  let limit = 20;
  let revision = 0;

  async function render() {
    const request = ++revision;
    const query = input.value.trim();
    list.replaceChildren();
    more.hidden = true;
    status.textContent = '';
    if (!query) return;
    status.textContent = 'Ищу в указателе…';
    try {
      catalogue ??= fetch('dao-index.json').then(response => {
        if (!response.ok) throw new Error('catalogue');
        return response.json();
      });
      const rows = await catalogue;
      if (request !== revision) return;
      const found = rows.filter(row => matches(row, query));
      status.textContent = found.length ? 'Найдено записей — ' + found.length : 'Совпадений нет. Попробуй номер DZ, пиньинь или иероглифы.';
      for (const row of found.slice(0, limit)) {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.textContent = [row.dz, row.title, row.alias].filter(Boolean).join(' · ');
        link.href = row.slug ? '#' + row.slug : row.kr ? 'https://github.com/kanripo/' + row.kr : 'https://github.com/kanripo/KR-Catalog/blob/master/daoist/ztdz.org#L' + row.line;
        const place = document.createElement('small');
        place.textContent = [row.pinyin, row.sjb && 'Издание 1988 г., т. ' + row.sjb.replace(', ', ', с. '), row.slug ? 'В Читальне' : row.kr ? 'Китайский текст · Kanripo' : 'Запись в каталоге'].filter(Boolean).join(' · ');
        li.append(link, place);
        list.append(li);
      }
      more.hidden = found.length <= limit;
    } catch {
      if (request !== revision) return;
      catalogue = undefined;
      status.textContent = 'Указатель не загрузился. Повтори поиск или открой каталог Kanripo по ссылке ниже.';
    }
  }
  input.addEventListener('input', () => { limit = 20; render(); });
  form.addEventListener('submit', event => { event.preventDefault(); limit = 20; render(); });
  more.addEventListener('click', () => { limit += 20; render(); });
  if (input.value) render();
}

if (typeof document !== 'undefined') enableSearch();
if (typeof module !== 'undefined') module.exports = { matches };
