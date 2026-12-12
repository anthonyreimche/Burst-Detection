// Burst Detection in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel, badge, status lines and the
// confirmation read it through api.i18n, and what it registers (the panel's
// title, the right-click items, the shortcut, the sort, Preferences ▸ Burst
// Detection) Safelight translates under the same keys. Every locale file
// translates every key the extension shows; en.json holds only the English
// plural forms.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { activate, deactivate } from "../src/index";
import { fakeApi, locale, photo, type Message, type Rig } from "./support/fake-api";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = join(ROOT, "locales");
const TRANSLATIONS = manifest.languages.available.filter((code) => code !== "en");

const placeholders = (message: Message) => {
  const texts = typeof message === "string" ? [message] : Object.values(message).filter((t) => t !== undefined);
  return [...new Set(texts.flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))].sort();
};

/** Every literal key in the source: t("…") calls and the status lines the
 *  session stores as { key: "…" }, so a state no render below reaches (a scan
 *  that fails, a cover that can't move) is still checked. */
function sourceKeys(): string[] {
  const dir = join(ROOT, "src");
  return readdirSync(dir)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".d.ts"))
    .flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/(?:\bt\(|\{ key: )("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string));
}

const frames = [photo("a", 0), photo("b", 0.2), photo("c", 0.4), photo("lone", 60), photo("d", 120), photo("e", 120.3), photo("f", 120.6)];
/** More bursts than the panel lists at once. */
const many = Array.from({ length: 41 }, (_, i) => [0, 0.2, 0.4].map((s) => photo(`m${i}-${s}`, i * 60 + s))).flat();

afterEach(() => {
  cleanup();
  deactivate();
});

async function open(photos: ReturnType<typeof photo>[], options?: Parameters<typeof fakeApi>[1]): Promise<Rig> {
  const rig = fakeApi(photos, options);
  activate(rig.api);
  const Panel = rig.panels[0].component;
  render(<Panel />);
  return rig;
}

const scan = () => fireEvent.click(screen.getAllByRole("button")[0]);
const idle = () => waitFor(() => expect(screen.getAllByRole("button")[0].hasAttribute("disabled")).toBe(false));

/** Every key Burst Detection shows: what it registers, and what its panel,
 *  badge and confirmation ask for in every state they have. */
async function shownKeys(): Promise<Set<string>> {
  const keys = new Set<string>([manifest.name]);
  const asked: Set<string>[] = [];

  const rig = await open(frames);
  asked.push(rig.asked);
  for (const p of rig.panels) keys.add(p.title);
  for (const m of rig.menuItems) if (typeof m.label === "string") keys.add(m.label);
  for (const k of rig.keybindings) keys.add(k.label);
  for (const s of rig.sorts) keys.add(s.label);
  for (const s of rig.settings) {
    if (s.title) keys.add(s.title);
    for (const f of s.fields) {
      keys.add(f.label);
      if (f.hint) keys.add(f.hint);
      if (f.type === "select") for (const o of f.options) keys.add(o.label);
    }
  }
  const release = rig.hold();
  scan();
  await screen.findByRole("button", { name: "Stop" });
  release();
  await idle();
  const Badge = rig.badges[0].component;
  render(<Badge photo={frames[0]} />);
  render(<Badge photo={frames[1]} />);
  fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
  await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["e"], "pick"));
  rig.confirm.answer = false;
  fireEvent.click(screen.getByRole("button", { name: "Keep best of all" }));
  await waitFor(() => expect(rig.confirm.asked).toHaveLength(1));
  await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["e"], "none"));
  React.act(() => rig.api.stores.useCatalogStore.setState((s) => ({ photos: s.photos.map((p) => (p.id === "f" ? { ...p, rating: 4 } : p)) })));
  await waitFor(() => expect(rig.asked.has("Suggested keeper: your highest rated frame")).toBe(true));
  React.act(() => rig.api.stores.useCatalogStore.setState((s) => ({ photos: [...s.photos, photo("new", 500)] })));
  await screen.findByText("The Library has changed since this scan.");
  cleanup();

  const stopped = await open(frames);
  asked.push(stopped.asked);
  const hold = stopped.hold();
  scan();
  fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
  hold();
  await screen.findByText("Stopped.");
  cleanup();

  const none = await open([photo("a", 0), photo("b", 60)]);
  asked.push(none.asked);
  scan();
  await screen.findByText("No bursts found.");
  cleanup();

  const long = await open(many);
  asked.push(long.asked);
  scan();
  await screen.findByRole("button", { name: /Show more/ });

  for (const set of asked) for (const k of set) keys.add(k);
  for (const k of sourceKeys()) keys.add(k);
  return keys;
}

describe("Burst Detection in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    for (const code of TRANSLATIONS) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
    const en = locale("en");
    expect(Object.keys(en).filter((k) => !keys.includes(k)), "en has unused").toEqual([]);
    for (const [k, message] of Object.entries(en)) {
      expect(typeof message, `en ${k} is a plural message`).toBe("object");
      expect(placeholders(message), `en ${k}`).toEqual(placeholders(k));
    }
  });

  it("finds bursts and counts them in the language in use", async () => {
    const fr = locale("fr");
    await open(frames, { language: "fr", messages: fr });
    fireEvent.click(screen.getByRole("button", { name: "Rechercher les rafales" }));
    expect(await screen.findByText("2 rafales, 6 images.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rafales seulement" })).toBeTruthy();
    expect(screen.getAllByRole("listbox", { name: "Images de cette rafale" })).toHaveLength(2);
  });

  it("counts one burst in English with its singular form", async () => {
    await open(frames.slice(0, 3));
    scan();
    expect(await screen.findByText("1 burst, 3 frames.")).toBeTruthy();
  });

  it("asks before flagging in the language in use", async () => {
    const de = locale("de");
    const rig = await open(frames, { language: "de", messages: de });
    rig.confirm.answer = false;
    scan();
    await screen.findByText("2 Serien, 6 Bilder.");
    fireEvent.click(screen.getByRole("button", { name: "Bestes aus allen behalten" }));
    await waitFor(() => expect(rig.confirm.asked).toHaveLength(1));
    expect(rig.confirm.asked[0].title).toBe("Das beste Bild jeder Serie behalten?");
    expect(rig.confirm.asked[0].message).toMatch(/und 4 weitere Bilder als „Abgelehnt“/);
  });
});
