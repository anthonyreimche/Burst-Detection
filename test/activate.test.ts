// What activate() registers: the Burst Detection panel in the Library, the grid filter
// and the Burst sort from the start (they stand aside until a scan), the
// thumbnail badge, three right-click items, a shortcut and the settings, all
// named under the manifest's id.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { BADGE_ID, KEYBINDING_ID, MENU_IDS, PANEL_ID, activate, deactivate } from "../src/index";
import { FILTER_ID, SORT_ID } from "../src/session";
import { SETTINGS_FIELDS } from "../src/settings";
import { fakeApi, photo } from "./support/fake-api";

afterEach(() => deactivate());

describe("activate", () => {
  it("registers the panel in the Library's right rail", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.panels).toHaveLength(1);
    expect(rig.panels[0]).toMatchObject({ id: PANEL_ID, title: manifest.name, defaultDock: { module: "library", direction: "right" } });
  });

  it("names the panel in the README as the app shows it, by the extension's name", () => {
    const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8");
    expect(readme).toContain(`**${manifest.name}** panel`);
    expect(readme).not.toContain("**Bursts** panel");
  });

  it("tells in the README that bursts merged by a new scan go back to the suggestion", () => {
    const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8");
    expect(readme).toMatch(/two bursts[^.]*become one[^.]*suggest/i);
  });

  it("tells in the README that found bursts and chosen frames last only while the project is open, and flags stay", () => {
    const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8");
    expect(readme).toMatch(/only while the project is open/i);
    expect(readme).toMatch(/flags[^.]*stay/i);
  });

  it("promises no keyboard route the Library doesn't give: Tab never reaches the panel there", () => {
    const readme = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8");
    expect(readme).not.toMatch(/tab stop/i);
  });

  it("registers the badge, the right-click items, the shortcut and the settings", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.badges.map((b) => b.id)).toEqual([BADGE_ID]);
    expect(rig.menuItems.map((m) => m.id)).toEqual([MENU_IDS.select, MENU_IDS.keep, MENU_IDS.stack]);
    expect(rig.keybindings.map((k) => [k.id, k.defaultCombo])).toEqual([[KEYBINDING_ID, "Ctrl+Alt+B"]]);
    expect(rig.settings[0].fields).toBe(SETTINGS_FIELDS);
  });

  it("registers a filter that hides nothing and a time sort before any scan", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.filters.map((f) => f.id)).toEqual([FILTER_ID]);
    expect(rig.filters[0].test(photo("a", 0))).toBe(true);
    expect(rig.sorts.map((s) => [s.id, s.label])).toEqual([[SORT_ID, "Burst"]]);
    expect(rig.sorts[0].compare(photo("a", 0), photo("b", 5))).toBeLessThan(0);
  });

  it("names every contribution under the manifest's id", () => {
    const rig = fakeApi();
    activate(rig.api);
    const ids = [PANEL_ID, BADGE_ID, KEYBINDING_ID, FILTER_ID, SORT_ID, ...Object.values(MENU_IDS)];
    for (const id of ids) expect(id.startsWith(`${manifest.id}.`)).toBe(true);
  });

  it("is a Library extension that needs api.library.isRawName", () => {
    expect(manifest.categories).toContain("library");
    const [major, minor, patch] = manifest.minAppVersion.split(".").map(Number);
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThanOrEqual(3_002_009);
  });
});
