# Tests

`npm test` runs the unit tests and `server/api.test.mjs` (the real server against a stand-in for
the payment company). The suites here drive real browsers and need Playwright with Chromium
(`require('playwright')`), which is not in `package.json`.

## The evening: ordering, the cashier screen, paying

```bash
npm run build
node tests/e2e/table-ordering.cjs <outDir>                        # owner, cashier's iPad, guests
MENU_E2E_FRONT=https node tests/e2e/table-ordering.cjs <outDir>   # the same behind an HTTPS front (needs caddy)
```

The HTTPS run is the only one in which the page's offline worker (`public/sw.js`) is active: run
it after changing that file or what the server answers.

## The other suites (`tests/suites/`)

```bash
npm run build:artifact && npm run build:site
npx vite preview --port 4173 --strictPort --host 127.0.0.1 &          # dist/
(cd dist-artifact && python3 -m http.server 4180 --bind 127.0.0.1) &   # the single-page build

node tests/suites/local.cjs <out>                                  # the plain site on one device
node tests/suites/cloud.cjs <out> public/photos/7up-diet.jpg       # the single-page build, with mock-claude.js standing in for its host
node tests/suites/qr.cjs <out>                                     # QR codes (needs both servers)
node tests/suites/public.cjs <out>                                 # what a guest sees on a public address
node tests/suites/cashier-no-server.cjs                            # /#cashier where there is no menu server
node tests/suites/guest-walk.cjs <out> http://127.0.0.1:4173/ files   # every dish and photo, as a guest
node tests/suites/guest-walk.cjs <out> http://127.0.0.1:4180/ blob
```

Stop the two preview servers afterwards.

`guest-walk.cjs` compares the pages with `tests/suites/data/*.json`. After changing
`src/data/sample.ts`, write them again: `bash tests/suites/dump-menu.sh`.

## The installed copy

`server-install.cjs` runs the tree the installer lays out, with its own Node, behind Caddy.
A trial install touches nothing on the machine:

```bash
bash tests/suites/trial-install.sh /tmp/inst          # from the working tree
node tests/suites/server-install.cjs <out> /tmp/inst
MENU_NODE=/tmp/inst/opt/offcafe-menu/node/bin/node node tests/e2e/table-ordering.cjs <out> \
  /tmp/inst/opt/offcafe-menu/current/site /tmp/inst/opt/offcafe-menu/current
```

What is set in the environment reaches the installer (`MENU_FRONT=tunnel DOMAIN=menu.example.com
bash tests/suites/trial-install.sh /tmp/inst`). To install from the pushed branch instead of the
working tree: `MENU_NO_SYSTEM=1 MENU_ROOT=/tmp/inst bash deploy/install.sh`.

## Moving the menu to another repository

`deploy/install.sh` names the repository, branch and folder the server installs from (`REPO`,
`BRANCH`, `SUB`). In a repository where the menu is the whole repository:

```bash
bash scripts/rehome.sh owner/name main     # sets them, and the install command in README.md
```

The installer of the repository the menu moved away from names the new one in `MOVED_TO`: once
that address answers with an installer it hands over to it, so a server set up from the old
place follows at its next `offcafe-menu update`.

## Good to know

- Node's `fetch` refuses port 4190; the suites use 4321, 4331, 4351 to 4353.
- Open pages with `load` and a bounded wait, not `networkidle` alone: a font from outside can stall.
- The made-up payment keys are put together at run time so no scanner takes them for real ones.
