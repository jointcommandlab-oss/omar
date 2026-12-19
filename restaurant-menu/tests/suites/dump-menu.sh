#!/usr/bin/env bash
# Writes the menu as the app builds it to tests/suites/data/ (items.json: every dish; menu.json:
# menus, sections, add-on groups, settings). guest-walk.cjs checks the pages against these, so run
# this again after changing src/data/sample.ts.
set -euo pipefail
cd "$(dirname "$0")/../.."
cat > src/dump.test.ts <<'TS'
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { sampleData } from './data/sample';
it('dump', () => {
  const d = sampleData();
  writeFileSync('tests/suites/data/items.json', JSON.stringify(d.items.map((i) => ({ id: i.id, cat: i.categoryId, en: i.name.en, ar: i.name.ar, den: i.description.en, dar: i.description.ar, price: i.price, mods: i.modifierGroupIds, allergens: i.allergens, badges: i.badges, featured: !!i.featured })), null, 1));
  writeFileSync('tests/suites/data/menu.json', JSON.stringify({ menus: d.menus, categories: d.categories, groups: d.modifierGroups, settings: d.settings }, null, 1));
});
TS
npx vitest run src/dump.test.ts 2>&1 | grep -E "✓|×|FAIL" || true
rm -f src/dump.test.ts
