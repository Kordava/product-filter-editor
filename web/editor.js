/** Connect the filter to the sample catalog, field reference, and diagnostic layer. */

import { fields, filterProducts } from './filter.js';

const catalog = [
  { id: 'B80', name: 'Book', category: 'books', price: 8000 },
  { id: 'B100', name: 'Book', category: 'books', price: 10000 },
  { id: 'G80', name: 'Game', category: 'games', price: 8000 },
];

const input = document.querySelector('#filter');
const viewport = document.querySelector('#highlight-viewport');
const highlight = document.querySelector('#highlight-text');
const diagnostic = document.querySelector('#diagnostic');
const table = document.querySelector('#catalog');
const productRows = document.querySelector('#products');
const matchCount = document.querySelector('#match-count');
const empty = document.querySelector('#empty');

/** Display each field and its operators from the validation schema. */
function showFieldReference() {
  const reference = document.querySelector('#fields');
  for (const [field, { description, example, operators }] of Object.entries(fields)) {
    const label = document.createElement('dt');
    label.textContent = field;

    const meaning = document.createElement('dd');
    meaning.textContent = description;

    const operatorList = document.createElement('dd');
    operatorList.className = 'operators';
    operatorList.setAttribute('aria-label', 'Supported operators');
    for (const operator of Object.keys(operators)) {
      const code = document.createElement('code');
      code.textContent = operator;
      operatorList.append(code);
    }

    const sample = document.createElement('dd');
    const code = document.createElement('code');
    code.textContent = example;
    sample.append(code);
    reference.append(label, meaning, operatorList, sample);
  }
}

/** Align the text layer with the visible area and scroll position of the textarea. */
function alignHighlight() {
  viewport.style.width = input.clientWidth + 'px';
  viewport.style.height = input.clientHeight + 'px';
  highlight.style.transform = 'translate(' + -input.scrollLeft + 'px, ' + -input.scrollTop + 'px)';
}

/** Render a highlighted range or an insertion marker without changing the selection. */
function showHighlight(source, error) {
  if (!error) {
    highlight.replaceChildren();
  } else {
    const { start, end } = error;
    let marker;
    if (start === end) {
      marker = document.createElement('span');
      marker.className = 'end-mark';
    } else {
      marker = document.createElement('mark');
      marker.textContent = source.slice(start, end);
    }
    highlight.replaceChildren(source.slice(0, start), marker, source.slice(end));
  }
  alignHighlight();
}

/** Show the filtered rows or the current diagnostic as one consistent update. */
function refresh() {
  const source = input.value;
  const { products, error } = filterProducts(source, catalog);

  showHighlight(source, error);
  input.setAttribute('aria-invalid', String(Boolean(error)));
  input.setAttribute('aria-describedby', error
    ? 'filter-help field-reference diagnostic'
    : 'filter-help field-reference');
  diagnostic.textContent = error ? error.message + ' Filter not applied.' : '';
  diagnostic.hidden = !error;

  productRows.replaceChildren();
  table.hidden = !products?.length;
  empty.hidden = products?.length !== 0;
  matchCount.textContent = products ? products.length + ' of ' + catalog.length + ' products' : '';

  for (const product of products ?? []) {
    const row = productRows.insertRow();
    for (const value of [product.id, product.name, product.category, (product.price / 100).toFixed(2)]) {
      row.insertCell().textContent = value;
    }
  }
}

input.addEventListener('input', refresh);
input.addEventListener('scroll', alignHighlight);
new ResizeObserver(alignHighlight).observe(input);
showFieldReference();
refresh();
