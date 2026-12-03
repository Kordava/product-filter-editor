# Product Filter Editor

Write and check filter expressions against a fixed sample catalog. The browser editor updates the table as you type. If it finds an error, it marks the exact text to correct.

```text
price < 100 AND category = "books"

ID    Product   Category   Price
B80   Book      books      80.00
```

[Run and verify the demo](#run-and-verify-the-demo)

## Run and verify the demo

Use a POSIX shell, CPython 3.12.x, and Google Chrome. The demo and browser suite were verified with CPython 3.12.3 and Chrome 158.0.8127.88 on Linux. Start in the `product-filter-editor` directory of a clean source copy and install the static files into a new local directory.

```sh
install_dir="$(mktemp -d)"
cp -R web/. "$install_dir"/
python3.12 -m http.server 8000 --bind 127.0.0.1 --directory "$install_dir"
```

The server is ready when it prints that it is serving HTTP on 127.0.0.1 port 8000. Open <http://127.0.0.1:8000/> in Chrome. The sample catalog initially contains these rows.

| ID | Product | Category | Price |
| --- | --- | --- | ---: |
| B80 | Book | books | 80.00 |
| B100 | Book | books | 100.00 |
| G80 | Game | games | 80.00 |

1. Enter `price < 100 AND category = "books"`. The table shows only B80.
2. Enter `prcie < 100 AND category = "books"`. The editor marks `prcie`, reports an unknown field, and hides the table.
3. Enter `price < "cheap" AND category = "books"`. The editor marks `"cheap"`, including both quotes, and asks for a number.
4. Restore the first expression. B80 returns and the mark disappears. Clear the editor to see all three products again.

Press Ctrl+C in the server terminal. In the same shell, run the automated demo against the files you installed.

```sh
python3.12 tests/run.py --demo "$install_dir"
```

Expect `Browser checks passed.` after Chrome confirms the three initial rows, the example match, and both errors.

## Exact price comparisons

The [filter module](web/filter.js) checks the decimal digits and stores prices as integer cents. JavaScript rounds `90071992547409.90` and `90071992547409.91` to the same floating-point value. Checking the digits first preserves comparisons exactly for decimal inputs from −90071992547409.91 through 90071992547409.91, inclusive, with up to two fractional digits. The [browser checks for decimal inputs](tests/browser.js#L60) cover equality at 80.00, both limits, and whole-literal diagnostics for excess precision and out-of-range values.

## Run the tests

From the same source directory, run the full suite with CPython 3.12 and Chrome installed. If Chrome is installed under a different executable name, set `CHROME` to that executable.

```sh
python3.12 tests/run.py
```

The suite serves the application on a temporary loopback port and checks filtering, field hints, exact error ranges, recovery, and diagnostic alignment in Chrome. It exits with status 0 and prints `Browser checks passed.` when all checks pass.
