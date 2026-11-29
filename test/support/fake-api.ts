// A stand-in Safelight API for unit tests, over real React and zustand. It has
// only what this extension uses: reading any other member throws, naming it,
// so a test shows what to add here when the extension starts using more.
//
// The catalogue is a zustand store whose applyFlag, selectAll and select record
// what they were asked, and every registration is kept for a test to read.

import * as React from "react";
import { create } from "zustand";
import { captureTimeMs } from "./capture-time";
import type {
  ButtonProps,
  CardProps,
  BadgeProps,
  CatalogPhoto,
  ConfirmDialogOptions,
  FlagStatus,
  GridFilterContribution,
  GridMenuItemContribution,
  LibrarySortContribution,
  PanelContribution,
  ProgressBarProps,
  SafelightAPI,
  SettingsContribution,
  ThumbnailBadgeContribution,
  UITokens,
  KeyActionContribution,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/session";

const TOKEN_NAMES = ["surface0", "surface1", "surface2", "surface3", "surface4", "border", "borderSubtle", "textPrimary", "textSecondary", "textMuted", "accent", "accentHover", "sliderFill", "rating", "labelRed", "labelYellow", "labelGreen", "labelBlue", "labelPurple", "white", "fontMono", "fontCode"];

export const TOKENS = Object.fromEntries(TOKEN_NAMES.map((name) => [name, `var(--${name})`])) as unknown as UITokens;

export function photo(id: string, seconds: number, over: Partial<CatalogPhoto> = {}): CatalogPhoto {
  const t = new Date(Date.UTC(2026, 10, 21, 14, 0, 0) + seconds * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    id,
    filename: `${id}.jpg`,
    folder: "shoot",
    rating: 0,
    flag: "none",
    keywords: [],
    dateCreated: t.getTime(),
    thumbnailUrl: `blob:${id}`,
    exif: {
      cameraMake: "Sony",
      cameraModel: "A7",
      dateTimeOriginal: `${t.getUTCFullYear()}:${p(t.getUTCMonth() + 1)}:${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`,
      subSecTimeOriginal: String(t.getUTCMilliseconds()).padStart(3, "0"),
    },
    ...over,
  } as CatalogPhoto;
}

export interface Rig {
  api: SafelightAPI;
  photos: CatalogPhoto[];
  panels: PanelContribution[];
  badges: ThumbnailBadgeContribution[];
  menuItems: GridMenuItemContribution[];
  keybindings: KeyActionContribution[];
  settings: SettingsContribution[];
  filters: GridFilterContribution[];
  sorts: LibrarySortContribution[];
  /** Everything the extension asked the catalogue to do, in order. */
  calls: string[];
  /** Every file name the extension asked api.library.isRawName about. */
  rawAsked: string[];
  /** Answer to the next confirmation dialogue. */
  confirm: { answer: boolean; asked: ConfirmDialogOptions[]; onAsk?: () => void };
  /** Hold every preview read until the returned function is called. */
  hold(): () => void;
  setSettings(values: Record<string, unknown>): void;
}

export function fakeApi(photos: CatalogPhoto[] = []): Rig {
  const panels: PanelContribution[] = [];
  const badges: ThumbnailBadgeContribution[] = [];
  const menuItems: GridMenuItemContribution[] = [];
  const keybindings: KeyActionContribution[] = [];
  const settings: SettingsContribution[] = [];
  const filters: GridFilterContribution[] = [];
  const sorts: LibrarySortContribution[] = [];
  const calls: string[] = [];
  const rawAsked: string[] = [];
  const confirm: Rig["confirm"] = { answer: true, asked: [] };
  const gate: { promise: Promise<void> | null } = { promise: null };
  let values: Record<string, unknown> = {};

  const catalog = create<{
    photos: CatalogPhoto[];
    selectedIds: Set<string>;
    applyFlag(ids: string[], flag: FlagStatus): Promise<void>;
    selectAll(ids?: string[]): void;
    select(id: string): void;
  }>()((set) => ({
    photos,
    selectedIds: new Set<string>(),
    applyFlag: async (ids, flag) => {
      calls.push(`flag ${flag} ${ids.join(",")}`);
      set((s) => ({ photos: s.photos.map((p) => (ids.includes(p.id) ? { ...p, flag } : p)) }));
    },
    selectAll: (ids) => void calls.push(`select ${(ids ?? []).join(",")}`),
    select: (id) => void calls.push(`open ${id}`),
  }));
  const ui = create<{ setSort(field: string, direction: string): void }>()(() => ({
    setSort: (field, direction) => void calls.push(`sort ${field} ${direction}`),
  }));

  const Button = ({ variant: _v, size: _s, active, full: _f, children, ...rest }: ButtonProps) =>
    React.createElement("button", { ...rest, "data-active": active ? "true" : undefined }, children);
  const Card = ({ children }: CardProps) => React.createElement("section", null, children);
  const Badge = ({ children }: BadgeProps) => React.createElement("span", null, children);
  const ProgressBar = ({ value }: ProgressBarProps) => React.createElement("progress", { value }, null);
  const ThumbnailBadge = ({ children, title }: { children: React.ReactNode; title?: string }) => React.createElement("span", { "data-badge": "true", title }, children);

  const members = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerThumbnailBadge: (c: ThumbnailBadgeContribution) => void badges.push(c),
    registerGridMenuItem: (c: GridMenuItemContribution) => void menuItems.push(c),
    registerKeybinding: (c: KeyActionContribution) => void keybindings.push(c),
    registerSettings: (c: SettingsContribution) => void settings.push(c),
    registerGridFilter: (c: GridFilterContribution) => void filters.push(c),
    registerLibrarySort: (c: LibrarySortContribution) => void sorts.push(c),
    settings: { get: <T>(key: string, fallback: T): T => (key in values ? (values[key] as T) : fallback) },
    library: {
      captureTimeMs,
      isRawName: (name: string) => {
        rawAsked.push(name);
        return /[.](nef|arw|cr3|raf|dng)$/i.test(name);
      },
    },
    stores: { useCatalogStore: catalog, useUIStore: ui, create },
    catalog: {
      readPreview: async () => {
        if (gate.promise) await gate.promise;
        return new Blob(["preview"]);
      },
      requestThumbnail: (id: string) => void calls.push(`thumbnail ${id}`),
      setStack: async (ids: string[], opts?: { cover?: string }) => void calls.push(`stack ${ids.join(",")} cover ${opts?.cover}`),
    },
    navigation: { goTo: (module: string) => void calls.push(`goto ${module}`) },
    components: { ThumbnailBadge },
    ui: {
      tokens: TOKENS,
      Button,
      Card,
      Badge,
      ProgressBar,
      confirmDialog: async (options: ConfirmDialogOptions) => {
        confirm.asked.push(options);
        confirm.onAsk?.();
        return confirm.answer;
      },
    },
  };

  return {
    api: strict(members, "api") as unknown as SafelightAPI,
    get photos() {
      return catalog.getState().photos;
    },
    panels,
    badges,
    menuItems,
    keybindings,
    settings,
    filters,
    sorts,
    calls,
    rawAsked,
    confirm,
    hold: () => {
      let release!: () => void;
      gate.promise = new Promise<void>((resolve) => (release = resolve));
      return () => {
        gate.promise = null;
        release();
      };
    },
    setSettings: (next) => void (values = next),
  };
}

/** Wraps a plain object so reading a member it lacks throws, naming the member. */
function strict<T extends object>(target: T, path: string): T {
  return new Proxy(target, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      const value: unknown = Reflect.get(obj, key, receiver);
      const isPlainObject = typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
      return isPlainObject && key !== "react" ? strict(value, `${path}.${key}`) : value;
    },
  });
}
