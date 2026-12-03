/** Verify the shipped editor through its textarea and browser-rendered output. */

const frame = document.querySelector('#app');
const result = document.querySelector('#result');

/** Fail with a description of the first unexpected browser observation. */
function check(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

/** Change the public field and notify the app the same way a browser edit does. */
function enter(doc, source) {
  const input = doc.querySelector('#filter');
  input.value = source;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Verify the visible row IDs and the absence of a stale error. */
function expectRows(doc, ids) {
  const table = doc.querySelector('#catalog');
  const actual = [...table.querySelectorAll('tbody tr')].map(
    /** Read the visible identifier from a rendered row. */
    (row) => row.cells[0].textContent,
  );
  check(actual.join(',') === ids.join(','), 'Rows: expected [' + ids + '], got [' + actual + ']');
  check(table.hidden === (ids.length === 0), 'Unexpected table visibility');
  check(doc.querySelector('#empty').hidden === (ids.length !== 0), 'Unexpected empty state');
  check(doc.querySelector('#match-count').textContent === ids.length + ' of 3 products', 'Wrong result count');
  check(doc.querySelector('#filter').getAttribute('aria-invalid') === 'false', 'Field remained invalid');
  check(doc.querySelector('#diagnostic').hidden, 'Diagnostic remained visible');
  check(!doc.querySelector('#highlight-text').firstChild, 'Highlight remained after correction');
}

/** Verify the diagnostic, original UTF-16 range and hidden results. */
function expectError(doc, source, start, end, reason) {
  enter(doc, source);
  const input = doc.querySelector('#filter');
  const message = doc.querySelector('#diagnostic');
  const highlight = doc.querySelector('#highlight-text');
  const marker = highlight.querySelector(start === end ? '.end-mark' : 'mark');

  check(input.getAttribute('aria-invalid') === 'true', 'Field is not marked invalid');
  check(input.getAttribute('aria-describedby').split(' ').includes('diagnostic'), 'Diagnostic is not linked');
  check(!message.hidden && message.textContent === reason + ' Filter not applied.', 'Unexpected diagnosis: ' + message.textContent);
  check(doc.querySelector('#catalog').hidden && doc.querySelector('#products').rows.length === 0, 'Stale rows are visible');
  check(doc.querySelector('#empty').hidden, 'Input error was shown as no matches');
  check(doc.querySelector('#match-count').textContent === '', 'Stale match count is visible');
  check(marker && highlight.children.length === 1, 'Expected exactly one diagnostic marker');
  check(marker.textContent === source.slice(start, end), 'Marked the wrong text');
  check(highlight.textContent === source, 'Diagnostic layer changed the input');
  const prefix = doc.createRange();
  prefix.setStart(highlight, 0);
  prefix.setEndBefore(marker);
  check(prefix.toString().length === start, 'Marked a different occurrence of the token');
}

/** Exercise the exact decimal limits through the public input. */
function checkDecimalDomain(doc) {
  const all = ['B80', 'B100', 'G80'];
  for (const [source, ids] of [
    ['price <= 90071992547409.91', all],
    ['price >= -90071992547409.91', all],
    ['price = 80.00', ['B80', 'G80']],
    ['price = 00080.0', ['B80', 'G80']],
    ['price < 80.01', ['B80', 'G80']],
  ]) {
    enter(doc, source);
    expectRows(doc, ids);
  }

  for (const value of ['90071992547409.92', '-90071992547409.92', '1' + '0'.repeat(400)]) {
    const prefix = 'price < ';
    expectError(doc, prefix + value, prefix.length, prefix.length + value.length,
      'Price is outside the supported range (±90071992547409.91).');
  }
  expectError(doc, 'price = 80.001', 8, 14, 'Price allows at most two fractional digits.');
}

/** Check the native-field geometry and mirror after soft wrapping and vertical scrolling. */
function checkHighlightAlignment(doc) {
  frame.width = '320';
  const input = doc.querySelector('#filter');
  const viewport = doc.querySelector('#highlight-viewport');
  const highlight = doc.querySelector('#highlight-text');
  const prefix = 'category != "' + 'a'.repeat(95) + '" AND\n' + 'price >= 0 AND\n'.repeat(12);
  const source = prefix + 'prcie < 100';
  expectError(doc, source, prefix.length, prefix.length + 5, 'Unknown field. Use price or category.');

  const inputStyle = doc.defaultView.getComputedStyle(input);
  const highlightStyle = doc.defaultView.getComputedStyle(highlight);
  for (const property of [
    'fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'tabSize', 'whiteSpace',
    'overflowWrap', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  ]) {
    check(inputStyle[property] === highlightStyle[property], 'Text metrics differ: ' + property);
  }
  check(viewport.clientWidth === input.clientWidth && viewport.clientHeight === input.clientHeight,
    'The highlight viewport does not match the textarea at narrow width');
  check(Math.abs(input.scrollHeight - highlight.offsetHeight) <= 1, 'Native and highlighted wrapping disagree');
  const mark = highlight.querySelector('mark');
  const before = mark.getBoundingClientRect();
  input.scrollTop = input.scrollHeight;
  input.dispatchEvent(new Event('scroll'));
  const after = mark.getBoundingClientRect();
  const bounds = viewport.getBoundingClientRect();
  check(input.scrollTop > 0 && Math.abs(before.top - after.top - input.scrollTop) <= 1,
    'The marked range did not follow native scrolling');
  check(after.top >= bounds.top && after.bottom <= bounds.bottom, 'The last diagnostic is clipped after scrolling');
  check(Math.abs(after.left - bounds.left - parseFloat(inputStyle.paddingLeft)) <= 1,
    'The marker does not start at the expected text column');

  const unfinished = 'price <\n';
  expectError(doc, unfinished, unfinished.length, unfinished.length, 'Expected a value after the operator.');
  const caret = highlight.querySelector('.end-mark').getBoundingClientRect();
  check(caret.top > highlight.getBoundingClientRect().top + parseFloat(inputStyle.paddingTop),
    'The end marker does not follow a trailing newline');
  check(frame.clientWidth <= 320, 'Narrow viewport was not exercised');
}

/** Check the catalog, field reference, acceptance cases and recovery sequence. */
function run() {
  const doc = frame.contentDocument;
  const all = ['B80', 'B100', 'G80'];
  expectRows(doc, all);
  const price = doc.querySelectorAll('#fields .operators')[0].textContent;
  const category = doc.querySelectorAll('#fields .operators')[1].textContent;
  check(price === '=!=<<=>>=' && category === '=!=', 'Field reference operators differ from the contract');

  const demo = 'price < 100 AND category = "books"';
  enter(doc, demo);
  expectRows(doc, ['B80']);
  expectError(doc, 'prcie < 100 AND category = "books"', 0, 5, 'Unknown field. Use price or category.');
  expectError(doc, 'price < "cheap" AND category = "books"', 8, 15, 'Expected a number for price.');
  if (new URL(location.href).searchParams.has('demo')) {
    return;
  }

  for (const [source, ids] of [
    ['', all],
    ['   ', all],
    ['  price   <  100 AND   category =  "books"  ', ['B80']],
    ['price < 80', []],
    ['price <= 80', ['B80', 'G80']],
    ['price > 80', ['B100']],
    ['price >= 100', ['B100']],
    ['price = 80', ['B80', 'G80']],
    ['price != 80', ['B100']],
    ['category != "books"', ['G80']],
    ['category = "Books"', []],
    ['category = "books AND games"', []],
    ['price>79.99 AND price<80.01', ['B80', 'G80']],
    ['price >= -1', all],
    ['price = 0', []],
  ]) {
    enter(doc, source);
    expectRows(doc, ids);
  }

  for (const [source, start, end, reason] of [
    ['category = 80', 11, 13, 'Expected text in double quotes for category.'],
    ['category < "books"', 9, 10, 'This operator is unavailable for category.'],
    ['price <', 7, 7, 'Expected a value after the operator.'],
    ['price < 100 AND', 15, 15, 'Expected another condition after AND.'],
    ['category = "books', 11, 17, 'Missing the closing double quote.'],
    ['price < 100 xyz', 12, 15, 'Unexpected token after a condition. Use AND to join conditions.'],
    ['price < 100 OR category = "books"', 12, 14, 'Unexpected token after a condition. Use AND to join conditions.'],
    ['price < NaN', 8, 11, 'Expected a number for price.'],
    ['category = "prcie" AND prcie < 100', 23, 28, 'Unknown field. Use price or category.'],
    ['category = "книги 📚" AND prcie < 100', 26, 31, 'Unknown field. Use price or category.'],
    ['price = 1e2', 8, 11, 'Expected a number for price.'],
    ['price = "<b>"', 8, 13, 'Expected a number for price.'],
  ]) {
    expectError(doc, source, start, end, reason);
  }
  check(!doc.querySelector('mark b'), 'User input was parsed as markup');

  enter(doc, 'price = 80');
  expectRows(doc, ['B80', 'G80']);
  expectError(doc, 'price = "80"', 8, 12, 'Expected a number for price.');
  enter(doc, 'price = 100');
  expectRows(doc, ['B100']);
  enter(doc, '');
  expectRows(doc, all);

  checkDecimalDomain(doc);
  checkHighlightAlignment(doc);
}

/** Publish a terminal DOM marker for headless Chrome. */
function report() {
  try {
    run();
    result.textContent = 'Browser checks passed.';
    result.dataset.state = 'pass';
  } catch (error) {
    result.textContent = error.stack;
    result.dataset.state = 'fail';
  }
}

window.addEventListener('load', report);
