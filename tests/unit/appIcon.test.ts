import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  HUE_ICON_NAMES,
  ICON_SETS,
  accentForHue,
  hueIconAccents,
  hueIconNames,
  iconNameForHue,
  iconSetFor,
} from '../../src/utils/accentColor.ts';
import { ICON_FOR_THEME, THEME_IS_DARK, iconForTheme, shouldChangeIcon } from '../../src/utils/appIcon.ts';

const THEMES = Object.keys(ICON_FOR_THEME);

const PLUGIN = '@variant-systems/expo-dynamic-app-icon';

function pluginIcons(): Record<string, { image: string }> {
  const config = JSON.parse(readFileSync('app.json', 'utf8'));
  const entry = (config.expo.plugins as unknown[]).find((plugin) => Array.isArray(plugin) && plugin[0] === PLUGIN) as
    | [string, Record<string, { image: string }>]
    | undefined;
  assert.ok(entry, 'app.json must list the dynamic app icon plugin');
  return entry[1];
}

test('every theme has an icon declared in app.json', () => {
  const declared = pluginIcons();
  for (const icon of Object.values(ICON_FOR_THEME)) {
    assert.ok(declared[icon], `app.json has no icon named "${icon}"`);
  }
});

test('every colour-wheel icon of the dark and the light set is declared in app.json', () => {
  const declared = pluginIcons();
  for (const set of ICON_SETS) {
    for (const icon of hueIconNames(set)) assert.ok(declared[icon], `app.json has no icon named "${icon}" (${set})`);
  }
});

test('app.json declares no icon that no theme and no wheel colour uses', () => {
  const used = new Set([...Object.values(ICON_FOR_THEME), ...ICON_SETS.flatMap((set) => hueIconNames(set))]);
  for (const name of Object.keys(pluginIcons())) assert.ok(used.has(name), `icon "${name}" belongs to no theme or hue`);
});

test('no icon name is used twice once the case is dropped (Android names the resource in lower case)', () => {
  const names = Object.keys(pluginIcons()).map((name) => name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
});

test('every declared icon image exists', () => {
  for (const [name, { image }] of Object.entries(pluginIcons())) {
    assert.ok(existsSync(image), `icon "${name}" points at a missing file: ${image}`);
  }
});

test('iconForTheme looks the theme up', () => {
  assert.equal(iconForTheme('ocean'), 'ocean');
  assert.equal(iconForTheme('cyber'), 'cyber');
});

test('the icon is only changed when it differs from the last one set', () => {
  assert.equal(shouldChangeIcon(null, 'ocean'), true);
  assert.equal(shouldChangeIcon(undefined, 'ocean'), true);
  assert.equal(shouldChangeIcon('forest', 'ocean'), true);
  assert.equal(shouldChangeIcon('ocean', 'ocean'), false);
});

test('there are two sets of 12 wheel icons, a dark one and a light one, and the dark one keeps the names the first set had', () => {
  assert.deepEqual(ICON_SETS, ['cyber', 'monochrome']);
  assert.deepEqual(hueIconNames('cyber'), HUE_ICON_NAMES);
  assert.equal(hueIconNames('cyber')[0], 'hue000');
  assert.equal(hueIconNames('monochrome')[1], 'monochromehue030');
  const all = ICON_SETS.flatMap((set) => hueIconNames(set));
  assert.equal(all.length, 24);
  assert.equal(new Set(all).size, all.length);
  for (const name of all) assert.match(name, /^[a-z][a-z0-9]*$/, name); // Android resource names
});

test('a dark theme gets the dark set and a light theme the light one', () => {
  assert.equal(iconSetFor(true), 'cyber');
  assert.equal(iconSetFor(false), 'monochrome');
  assert.equal(iconNameForHue(186), 'hue180'); // no theme given: the dark set
  assert.equal(iconNameForHue(186, true), 'hue180');
  assert.equal(iconNameForHue(186, false), 'monochromehue180');
  assert.equal(iconNameForHue(345, false), 'monochromehue000'); // wraps round like the dark set
  for (const theme of THEMES) {
    const set = hueIconNames(iconSetFor(THEME_IS_DARK[theme as keyof typeof THEME_IS_DARK]));
    assert.equal(iconNameForHue(14, THEME_IS_DARK[theme as keyof typeof THEME_IS_DARK]), set[0], theme);
    assert.equal(iconNameForHue(15, THEME_IS_DARK[theme as keyof typeof THEME_IS_DARK]), set[1], theme);
  }
  // so Cyber, Ocean, Forest and Sunset use the first and Monochrome and Candy the second
  const light = THEMES.filter((theme) => !THEME_IS_DARK[theme as keyof typeof THEME_IS_DARK]).sort();
  assert.deepEqual(light, ['candy', 'monochrome']);
});

test("each set's wheel icons are painted in the accent the app shows on that kind of theme", () => {
  // Monochrome is light, so its red is the darker one the app uses on a light theme, not Cyber's bright red
  const dark = hueIconAccents(true);
  const light = hueIconAccents(false);
  assert.equal(dark[0].accent, accentForHue(0, true));
  assert.equal(light[0].accent, accentForHue(0, false));
  assert.notEqual(light[0].accent, dark[0].accent);
  assert.deepEqual(dark.map((entry) => entry.name), hueIconNames('cyber'));
  assert.deepEqual(light.map((entry) => entry.name), hueIconNames('monochrome'));
});

test("the table of dark themes agrees with each theme's own isDark", () => {
  const source = readFileSync('src/hooks/themeContext.tsx', 'utf8');
  for (const theme of THEMES) {
    const block = new RegExp(`['"]?${theme}['"]?: \\{[^}]*isDark: (true|false)`).exec(source);
    assert.ok(block, `no ${theme} theme found in themeContext.tsx`);
    assert.equal(block[1] === 'true', THEME_IS_DARK[theme as keyof typeof THEME_IS_DARK], theme);
  }
});
