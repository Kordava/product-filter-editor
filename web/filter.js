/** Parse filter expressions and compare products against validated conditions. */

const MAX_CENTS = '9007199254740991';

/** Compare two values for equality. */
const equal = (left, right) => left === right;

/** Compare two values for inequality. */
const unequal = (left, right) => left !== right;

export const fields = {
  price: {
    description: 'Decimal price, up to two fractional digits',
    example: 'price < 100',
    operators: {
      '=': equal,
      '!=': unequal,
      /** Compare two prices in ascending order. */
      '<': (left, right) => left < right,
      /** Compare two prices in ascending order, including ties. */
      '<=': (left, right) => left <= right,
      /** Compare two prices in descending order. */
      '>': (left, right) => left > right,
      /** Compare two prices in descending order, including ties. */
      '>=': (left, right) => left >= right,
    },
  },
  category: {
    description: 'Case-sensitive text in double quotes',
    example: 'category = "books"',
    operators: { '=': equal, '!=': unequal },
  },
};

/** Read tokens on demand while preserving offsets into the original UTF-16 string. */
function* tokenize(source) {
  const pattern = /(?<space>\s+)|(?<number>-?[0-9][A-Za-z0-9_.+-]*)|(?<word>[\p{L}_][\p{L}\p{N}_]*)|(?<operator>[<>=!]+)|(?<string>"[^"]*")|(?<unclosed>"[^"]*)|(?<other>.)/suy;
  while (pattern.lastIndex < source.length) {
    const start = pattern.lastIndex;
    const match = pattern.exec(source);
    if (!match.groups.space) {
      const kind = Object.keys(match.groups).find(
        /** Identify the matching lexical category. */
        (name) => match.groups[name] !== undefined,
      );
      yield { kind, text: match[0], start, end: pattern.lastIndex };
    }
  }
  yield { kind: 'end', text: '', start: source.length, end: source.length };
}

/** Report the location and reason for a failed filter. */
function invalid(token, message) {
  return { error: { start: token.start, end: token.end, message } };
}

/** Read a decimal as exact integer cents after checking precision and magnitude. */
function parsePrice(token) {
  const parts = /^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(token.text);
  if (!parts) {
    return invalid(token, 'Expected a number for price.');
  }

  const [, sign, whole, fraction = ''] = parts;
  if (fraction.length > 2) {
    return invalid(token, 'Price allows at most two fractional digits.');
  }

  const cents = (whole + fraction.padEnd(2, '0')).replace(/^0+(?=[0-9])/, '');
  if (cents.length > MAX_CENTS.length || (cents.length === MAX_CENTS.length && cents > MAX_CENTS)) {
    return invalid(token, 'Price is outside the supported range (±90071992547409.91).');
  }
  return { value: Number(sign + cents) };
}

/** Validate and decode a literal for the selected field. */
function parseValue(field, token) {
  if (token.kind === 'end') {
    return invalid(token, 'Expected a value after the operator.');
  }
  if (token.kind === 'unclosed') {
    return invalid(token, 'Missing the closing double quote.');
  }
  if (field === 'price') {
    return parsePrice(token);
  }
  if (token.kind !== 'string') {
    return invalid(token, 'Expected text in double quotes for category.');
  }
  return { value: token.text.slice(1, -1) };
}

/** Validate an entire expression before applying its conditions to the catalog. */
export function filterProducts(source, products) {
  const tokens = tokenize(source);
  const conditions = [];
  let field = tokens.next().value;
  if (field.kind === 'end') {
    return { products };
  }

  while (true) {
    if (field.kind !== 'word') {
      return invalid(field, 'Expected a field name.');
    }
    if (!Object.hasOwn(fields, field.text)) {
      return invalid(field, 'Unknown field. Use price or category.');
    }

    const { operators } = fields[field.text];
    const operator = tokens.next().value;
    if (operator.kind !== 'operator') {
      return invalid(operator, 'Expected a comparison operator.');
    }
    if (!Object.hasOwn(operators, operator.text)) {
      return invalid(operator, 'This operator is unavailable for ' + field.text + '.');
    }

    const literal = parseValue(field.text, tokens.next().value);
    if (literal.error) {
      return literal;
    }
    conditions.push({ field: field.text, compare: operators[operator.text], value: literal.value });

    const separator = tokens.next().value;
    if (separator.kind === 'end') {
      break;
    }
    if (separator.kind !== 'word' || separator.text !== 'AND') {
      return invalid(separator, 'Unexpected token after a condition. Use AND to join conditions.');
    }
    field = tokens.next().value;
    if (field.kind === 'end') {
      return invalid(field, 'Expected another condition after AND.');
    }
  }

  return {
    products: products.filter(
      /** Retain products that satisfy every condition. */
      (product) => conditions.every(
        /** Apply one validated comparison to a product. */
        ({ field, compare, value }) => compare(product[field], value),
      ),
    ),
  };
}
