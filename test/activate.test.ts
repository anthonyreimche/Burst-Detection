// What activate() registers: the Bursts panel in the Library, the grid filter
// and the Burst sort from the start (they stand aside until a scan), the
// thumbnail badge, three right-click items, a shortcut and the settings, all
// named under the manifest's id.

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
    expect(rig.panels[0]).toMatchObject({ id: PANEL_ID, title: "Bursts", defaultDock: { module: "library", direction: "right" } });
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

  it("is a Library extension that needs the thumbnail badge API", () => {
    expect(manifest.categories).toContain("library");
    expect(manifest.minAppVersion).toBe("3.2.6");
  });
});
