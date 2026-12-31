// A scan through the real session and the fake API: the bursts it finds feed
// the grid filter, the Burst sort, the badge, the right-click items and the
// panel. Previews can't be decoded in this environment, so every frame measures
// as unreadable: the burst still forms and suggests its first frame.

import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BADGE_ID, MENU_IDS, PANEL_ID, activate, deactivate } from "../src/index";
import { COVER_SETTLE_MS, FILTER_ID, SORT_ID } from "../src/session";
import { fakeApi, photo, type Rig } from "./support/fake-api";

const photos = [photo("a", 0), photo("b", 0.2), photo("c", 0.4), photo("lone", 60), photo("d", 120), photo("e", 120.3), photo("f", 120.6)];

let rig: Rig;

async function scanned(): Promise<Rig> {
  rig = fakeApi(photos);
  activate(rig.api);
  const Panel = rig.panels[0].component;
  render(<Panel />);
  fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
  await waitFor(() => expect(screen.getByText(/2 bursts, 6 frames/)).toBeTruthy());
  return rig;
}

beforeEach(() => {
  rig = fakeApi(photos);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  deactivate();
});

describe("a scan", () => {
  it("asks Safelight which files are RAW, by each photo's file name", async () => {
    await scanned();
    expect([...rig.rawAsked].sort()).toEqual(photos.map((p) => p.filename).sort());
  });

  it("finds the bursts and lists each with its frames as Library thumbnails", async () => {
    await scanned();
    expect(screen.getAllByText(/3 frames/)).toHaveLength(2);
    const strips = screen.getAllByRole("listbox", { name: "Frames of this burst" });
    expect(strips).toHaveLength(2);
    expect(within(strips[0]).getAllByRole("option").map((o) => o.getAttribute("data-photo-id"))).toEqual(["a", "b", "c"]);
    expect(screen.getAllByRole("option")).toHaveLength(6);
  });

  it("marks the first frame as the keeper when previews can't be measured", async () => {
    await scanned();
    const frames = screen.getAllByRole("option");
    expect(frames[0].getAttribute("aria-selected")).toBe("true");
    expect(frames[1].getAttribute("aria-selected")).toBe("false");
  });

  it("changes the keeper when another frame is clicked", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[2]);
    const frames = screen.getAllByRole("option");
    expect(frames[2].getAttribute("aria-selected")).toBe("true");
    expect(frames[0].getAttribute("aria-selected")).toBe("false");
  });

  it("tells assistive tech whether Only bursts is on", async () => {
    await scanned();
    const toggle = () => screen.getByRole("button", { name: "Only bursts" });
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });

  it("lets Only bursts hide the photos outside every burst", async () => {
    await scanned();
    const filter = () => rig.filters[rig.filters.length - 1];
    expect(filter().id).toBe(FILTER_ID);
    expect(filter().test(photos[3])).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Only bursts" }));
    expect(filter().test(photos[3])).toBe(false);
    expect(filter().test(photos[0])).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Only bursts" }));
    expect(filter().test(photos[3])).toBe(true);
  });

  it("sorts bursts together at their start", async () => {
    await scanned();
    const sort = rig.sorts[rig.sorts.length - 1];
    expect(sort.id).toBe(SORT_ID);
    const order = [...photos].reverse().sort(sort.compare).map((p) => p.id);
    expect(order).toEqual(["a", "b", "c", "lone", "d", "e", "f"]);
    fireEvent.click(screen.getByRole("button", { name: "Sort by burst" }));
    expect(rig.calls).toContain(`sort ${SORT_ID} asc`);
  });

  it("measures a frame again when its file was saved over since the last scan, and no other", async () => {
    const pixels = { data: new Uint8ClampedArray(64 * 48 * 4).fill(128) };
    vi.stubGlobal("createImageBitmap", async () => ({ width: 64, height: 48, close: () => undefined }));
    vi.stubGlobal("OffscreenCanvas", class {
      getContext = () => ({ drawImage: () => undefined, getImageData: () => pixels });
    });
    await scanned();
    const again = async () => {
      rig.previewReads.length = 0;
      fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
      await waitFor(() => expect(screen.getByRole("button", { name: /Find bursts/ })).toBeTruthy());
      return [...rig.previewReads];
    };
    expect(await again()).toEqual([]);
    const saved = { fileRevision: "c7028d94d949fde5.mybb2eqc", fileModified: 1 };
    rig.catalog.setState((s) => ({ photos: s.photos.map((p) => (p.id === "b" ? { ...p, ...saved } : p)) }));
    expect(await again()).toEqual(["b"]);
    expect(await again()).toEqual([]);
  });

  it("badges burst members only", async () => {
    await scanned();
    const Badge = rig.badges.find((b) => b.id === BADGE_ID)!.component;
    const { container, rerender } = render(<Badge photo={photos[1]} />);
    expect(container.textContent).toBe("2/3");
    rerender(<Badge photo={photos[0]} />);
    expect(container.textContent).toBe("★\u00a01/3");
    rerender(<Badge photo={photos[3]} />);
    expect(container.textContent).toBe("");
  });

  it("badges a photo already in the grid when a scan finds it in a burst", async () => {
    rig = fakeApi(photos);
    activate(rig.api);
    const Badge = rig.badges.find((b) => b.id === BADGE_ID)!.component;
    const { container } = render(<Badge photo={photos[1]} />);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(container.textContent).toBe("2/3"));
  });

  it("keeps the keeper's badge on one line however large the text: the star and the place never part", async () => {
    await scanned();
    const Badge = rig.badges.find((b) => b.id === BADGE_ID)!.component;
    const { container } = render(<Badge photo={photos[0]} />);
    expect(container.textContent).not.toContain(" ");
  });
});

describe("the actions", () => {
  it("keeps the best frame of a burst by flagging, never deleting", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Keep best" })[0]);
    await waitFor(() => expect(rig.calls).toContain("flag reject b,c"));
    expect(rig.calls).toContain("flag pick a");
    fireEvent.click(screen.getByRole("button", { name: "Undo flags" }));
    await waitFor(() => expect(rig.calls).toContain("flag none a,b,c"));
  });

  it("selects and stacks a burst", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Select" })[1]);
    expect(rig.calls).toContain("select d,e,f");
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(rig.calls).toContain("stack a,b,c cover a"));
  });

  it("asks before flagging every burst, and flags nothing if declined", async () => {
    await scanned();
    rig.confirm.answer = false;
    fireEvent.click(screen.getByRole("button", { name: "Keep best of all" }));
    await waitFor(() => expect(rig.confirm.asked).toHaveLength(1));
    expect(rig.calls.some((c) => c.startsWith("flag"))).toBe(false);
    rig.confirm.answer = true;
    fireEvent.click(screen.getByRole("button", { name: "Keep best of all" }));
    await waitFor(() => expect(rig.calls).toContain("flag pick a,d"));
    expect(rig.calls).toContain("flag reject b,c,e,f");
  });

  it("offers the right-click items only on a burst photo, and acts on its burst", async () => {
    await scanned();
    const item = (id: string) => rig.menuItems.find((m) => m.id === id)!;
    expect(item(MENU_IDS.select).enabled!(["lone"])).toBe(false);
    expect(item(MENU_IDS.select).enabled!(["b"])).toBe(true);
    item(MENU_IDS.keep).onClick(["b"]);
    await waitFor(() => expect(rig.calls).toContain("flag pick b"));
    expect(rig.calls).toContain("flag reject a,c");
  });

  it("keeps the right-clicked frame only when the menu targets a single frame", async () => {
    await scanned();
    const keep = rig.menuItems.find((m) => m.id === MENU_IDS.keep)!;
    expect(keep.enabled!(["a", "b", "c"])).toBe(false);
    keep.onClick(["a", "b", "c"]);
    await Promise.resolve();
    expect(rig.calls.some((c) => c.startsWith("flag"))).toBe(false);
    expect(keep.enabled!(["c"])).toBe(true);
  });

  it("greys Keep this frame when the menu targets a photo outside every burst, which may be the one right-clicked", async () => {
    await scanned();
    const keep = rig.menuItems.find((m) => m.id === MENU_IDS.keep)!;
    expect(keep.enabled!(["lone", "c"])).toBe(false);
    keep.onClick(["lone", "c"]);
    await Promise.resolve();
    expect(rig.calls.some((c) => c.startsWith("flag"))).toBe(false);
  });

  it("offers Select and Stack when any targeted photo is in a burst", async () => {
    await scanned();
    const select = rig.menuItems.find((m) => m.id === MENU_IDS.select)!;
    expect(select.enabled!(["lone", "e"])).toBe(true);
    select.onClick(["lone", "e"]);
    expect(rig.calls).toContain("select d,e,f");
  });

  it("opens a frame in Develop", async () => {
    await scanned();
    fireEvent.doubleClick(screen.getAllByRole("option")[0]);
    expect(rig.calls).toEqual(expect.arrayContaining(["open a", "goto develop"]));
  });

  it("leaves the keeper alone when a frame is double-clicked to open it", async () => {
    await scanned();
    const doubleClick = (el: HTMLElement) => {
      fireEvent.click(el, { detail: 1 });
      fireEvent.click(el, { detail: 2 });
      fireEvent.doubleClick(el, { detail: 2 });
    };
    doubleClick(screen.getAllByRole("option")[2]);
    expect(rig.calls).toEqual(expect.arrayContaining(["open c", "goto develop"]));
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected")).slice(0, 3)).toEqual(["true", "false", "false"]);

    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    doubleClick(screen.getAllByRole("option")[2]);
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected")).slice(0, 3)).toEqual(["false", "true", "false"]);
  });

  it("makes each burst's keeper a tab stop that Enter opens in Develop", async () => {
    await scanned();
    const tabs = () => screen.getAllByRole("option").map((o) => o.tabIndex);
    expect(tabs()).toEqual([0, -1, -1, 0, -1, -1]);
    fireEvent.click(screen.getAllByRole("option")[2], { detail: 1 });
    expect(tabs()).toEqual([-1, -1, 0, 0, -1, -1]);
    fireEvent.keyDown(screen.getAllByRole("option")[2], { key: "Enter" });
    expect(rig.calls).toEqual(expect.arrayContaining(["open c", "goto develop"]));
  });
});

describe("keeping the panel quick", () => {
  it("leaves the frame tiles alone while a rescan reports its progress", async () => {
    await scanned();
    const release = rig.hold();
    const before = rig.renders.thumbnail;
    fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    await screen.findByRole("button", { name: "Stop" });
    expect(rig.renders.thumbnail).toBe(before);
    release();
    await waitFor(() => expect(screen.getByRole("button", { name: /Find bursts again/ }).hasAttribute("disabled")).toBe(false));
    expect(rig.renders.thumbnail - before).toBeLessThanOrEqual(6);
  });
});

describe("keeping the results honest", () => {
  it("sorts a photo with no EXIF time by its own clock on the same scale as the bursts", async () => {
    const local = new Date(2026, 10, 21, 14, 0, 30).getTime();
    const noExif = photo("noexif", 0, { exif: {}, dateCreated: local });
    rig = fakeApi([...photos, noExif]);
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText(/2 bursts, 6 frames/)).toBeTruthy());
    const sort = rig.sorts[rig.sorts.length - 1];
    const order = rig.api.stores.useCatalogStore.getState().photos.slice().sort(sort.compare).map((p) => p.id);
    expect(order).toEqual(["a", "b", "c", "noexif", "lone", "d", "e", "f"]);
  });

  it("stops a scan on request and keeps nothing from it", async () => {
    rig = fakeApi(photos);
    activate(rig.api);
    const release = rig.hold();
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    release();
    await waitFor(() => expect(screen.getByText("Stopped.")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Only bursts" })).toBeNull();
  });

  it("doesn't call the Library changed for a virtual copy, which no burst holds", async () => {
    await scanned();
    React.act(() => rig.api.stores.useCatalogStore.setState({ photos: [...rig.api.stores.useCatalogStore.getState().photos, photo("copy", 0, { copyOf: "a" })] }));
    await Promise.resolve();
    expect(screen.queryByText(/changed since/)).toBeNull();
  });

  it("says when the Library has changed since the scan", async () => {
    await scanned();
    expect(screen.queryByText(/changed since/)).toBeNull();
    React.act(() => rig.api.stores.useCatalogStore.setState({ photos: [...rig.api.stores.useCatalogStore.getState().photos, photo("new", 500)] }));
    expect(await screen.findByText(/changed since/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    await waitFor(() => expect(screen.queryByText(/changed since/)).toBeNull());
  });

  it("keeps the frames the person chose when bursts are found again", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[2], { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Find bursts again/ }).hasAttribute("disabled")).toBe(false));
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"))).toEqual(["false", "false", "true", "true", "false", "false"]);
  });

  it("flags nothing from results that a new scan replaced while the person was confirming", async () => {
    await scanned();
    rig.confirm.onAsk = () => fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    fireEvent.click(screen.getByRole("button", { name: "Keep best of all" }));
    await waitFor(() => expect(rig.confirm.asked).toHaveLength(1));
    await waitFor(() => expect(screen.getByText(/2 bursts, 6 frames/)).toBeTruthy());
    expect(rig.calls.some((c) => c.startsWith("flag"))).toBe(false);
  });
});

describe("following the Library after a scan", () => {
  const flag = (ids: string[], status: "pick" | "reject" | "none") => React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(ids, status));
  const keepers = () => screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"));
  const stackOf = (id: string) => rig.api.catalog.stackOf(id);
  // A cover move asked for by a click waits out a double-click first.
  const settled = { timeout: COVER_SETTLE_MS + 1000 };

  it("suggests a frame flagged pick after the scan, and stacks the burst behind it", async () => {
    await scanned();
    await flag(["c"], "pick");
    expect(keepers().slice(0, 3)).toEqual(["false", "false", "true"]);
    const Badge = rig.badges.find((b) => b.id === BADGE_ID)!.component;
    const { container } = render(<Badge photo={photos[2]} />);
    expect(container.textContent).toBe("★\u00a03/3");
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(rig.calls).toContain("stack a,b,c cover c"));
  });

  it("goes back to the earlier suggestion when the flag is taken off, and passes over a frame rejected since", async () => {
    await scanned();
    await flag(["c"], "pick");
    await flag(["c"], "none");
    expect(keepers().slice(0, 3)).toEqual(["true", "false", "false"]);
    await flag(["a"], "reject");
    expect(keepers().slice(0, 3)).toEqual(["false", "true", "false"]);
  });

  it("follows flags without calling the Library changed: the results are still current", async () => {
    await scanned();
    await flag(["b"], "pick");
    expect(screen.queryByText(/changed since/)).toBeNull();
  });

  it("moves the cover of a burst it stacked to the frame chosen since", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    await waitFor(() => expect(stackOf("a")?.cover).toBe("b"), settled);
    expect(stackOf("a")?.ids).toEqual(["a", "b", "c"]);
  });

  it("moves a stacked burst's cover when a flag moves the suggestion", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[1]);
    await waitFor(() => expect(stackOf("d")?.cover).toBe("d"));
    await flag(["f"], "pick");
    await waitFor(() => expect(stackOf("d")?.cover).toBe("f"));
  });

  it("keeps a stack the person opened open when its cover moves, so the frame they were on stays in view", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    const opened = stackOf("a")!.stackId;
    React.act(() => rig.api.stores.useUIStore.getState().toggleStack(opened));
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    await waitFor(() => expect(stackOf("a")?.cover).toBe("b"), settled);
    await waitFor(() => expect(rig.api.stores.useUIStore.getState().expandedStacks.has(stackOf("a")!.stackId)).toBe(true), settled);
    expect(rig.api.stores.useUIStore.getState().expandedStacks.has(opened)).toBe(false);
  });

  it("leaves a closed stack closed when its cover moves", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    await waitFor(() => expect(stackOf("a")?.cover).toBe("b"), settled);
    expect(rig.api.stores.useUIStore.getState().expandedStacks.size).toBe(0);
  });

  it("leaves the cover the person set alone on the first scan, as after reopening the project: the suggestion hasn't moved", async () => {
    rig = fakeApi(photos);
    await rig.api.catalog.setStack(["a", "b", "c"], { cover: "b" });
    const made = rig.calls.length;
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText(/2 bursts, 6 frames/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Find bursts again/ }).hasAttribute("disabled")).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, COVER_SETTLE_MS + 50));
    expect(rig.calls.slice(made).some((c) => c.startsWith("stack"))).toBe(false);
    expect(stackOf("a")?.cover).toBe("b");
  });

  it("still moves that cover once a flag moves the suggestion after the first scan", async () => {
    rig = fakeApi(photos);
    await rig.api.catalog.setStack(["a", "b", "c"], { cover: "b" });
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText(/2 bursts, 6 frames/)).toBeTruthy());
    await flag(["c"], "pick");
    await waitFor(() => expect(stackOf("a")?.cover).toBe("c"));
  });

  it("opens a closed stack whose selected cover moves, so the selected photo stays in view", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    React.act(() => rig.api.stores.useCatalogStore.setState({ selectedIds: new Set(["a"]) }));
    await flag(["a"], "reject");
    await waitFor(() => expect(stackOf("a")?.cover).toBe("b"));
    await waitFor(() => expect(rig.api.stores.useUIStore.getState().expandedStacks.has(stackOf("a")!.stackId)).toBe(true));
  });

  it("leaves a closed stack closed when the selection still shows on its new cover", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    React.act(() => rig.api.stores.useCatalogStore.setState({ selectedIds: new Set(["a", "b", "c"]) }));
    await flag(["a"], "reject");
    await waitFor(() => expect(stackOf("a")?.cover).toBe("b"));
    expect(rig.api.stores.useUIStore.getState().expandedStacks.size).toBe(0);
  });

  it("leaves the stack untouched when a frame is double-clicked to open it: the keeper ends where it was", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("button", { name: "Stack" })[0]);
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"));
    const stackId = stackOf("a")!.stackId;
    const made = rig.calls.length;
    const tile = screen.getAllByRole("option")[2];
    fireEvent.click(tile, { detail: 1 });
    // A person's second click comes a moment after the first.
    await React.act(() => new Promise((resolve) => setTimeout(resolve, 150)));
    fireEvent.click(tile, { detail: 2 });
    fireEvent.doubleClick(tile, { detail: 2 });
    await new Promise((resolve) => setTimeout(resolve, COVER_SETTLE_MS + 50));
    expect(rig.calls.slice(made).filter((c) => c.startsWith("stack"))).toEqual([]);
    expect(stackOf("a")?.stackId).toBe(stackId);
    expect(stackOf("a")?.cover).toBe("a");
  });

  it("moves the cover to the frame clicked even when it is already the keeper", async () => {
    await scanned();
    await React.act(() => rig.api.catalog.setStack(["a", "b", "c"], { cover: "b" }));
    fireEvent.click(screen.getAllByRole("option")[0], { detail: 1 });
    await waitFor(() => expect(stackOf("a")?.cover).toBe("a"), settled);
  });

  it("leaves a stack holding photos from outside the burst as the person made it", async () => {
    await scanned();
    await React.act(() => rig.api.catalog.setStack(["a", "b", "c", "lone"], { cover: "lone" }));
    const made = rig.calls.length;
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    await new Promise((resolve) => setTimeout(resolve, COVER_SETTLE_MS + 50));
    expect(rig.calls.slice(made).some((c) => c.startsWith("stack"))).toBe(false);
    expect(stackOf("a")?.cover).toBe("lone");
  });
});

describe("a RAW and its JPEG", () => {
  const pairs = ["a", "b", "c"].flatMap((id, i) => [photo(id, i * 0.2, { filename: `${id}.arw` }), photo(`${id}-jpg`, i * 0.2, { filename: `${id}.jpg` })]);
  const keepers = () => screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"));

  async function scannedPairs(): Promise<void> {
    rig = fakeApi(pairs);
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText(/1 burst, 3 frames/)).toBeTruthy());
  }

  it("suggests the frame whose JPEG was flagged pick", async () => {
    await scannedPairs();
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["c-jpg"], "pick"));
    expect(keepers()).toEqual(["false", "false", "true"]);
  });

  it("suggests the frame whose JPEG carries the top rating", async () => {
    await scannedPairs();
    React.act(() => rig.api.stores.useCatalogStore.setState((s) => ({ photos: s.photos.map((p) => (p.id === "b-jpg" ? { ...p, rating: 5 } : p.id === "c" ? { ...p, rating: 3 } : p)) })));
    expect(keepers()).toEqual(["false", "true", "false"]);
  });
});

describe("the keeper's tooltip", () => {
  const tipOf = (i: number) => screen.getAllByRole("option")[i].parentElement?.getAttribute("title") ?? "";

  it("says why the frame is suggested: the score, a pick or a rating", async () => {
    await scanned();
    expect(tipOf(0)).toMatch(/sharpest, best exposed/);
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["c"], "pick"));
    expect(tipOf(2)).toMatch(/flagged pick/);
    expect(tipOf(2)).not.toMatch(/sharpest/);
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["c"], "none"));
    React.act(() => rig.api.stores.useCatalogStore.setState((s) => ({ photos: s.photos.map((p) => (p.id === "b" ? { ...p, rating: 3 } : p)) })));
    expect(tipOf(1)).toMatch(/highest rated/);
    expect(tipOf(1)).not.toMatch(/sharpest/);
  });

  it("calls the person's own pick their choice", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    expect(tipOf(1)).toMatch(/Your choice of keeper/);
  });

  it("calls the keeper the person's choice even when the suggestion has moved onto it", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["b"], "pick"));
    expect(tipOf(1)).toMatch(/Your choice of keeper/);
    expect(tipOf(1)).not.toMatch(/Suggested/);
  });

  it("records no choice when the suggested frame is clicked, so a pick flagged later still moves the keeper", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[0], { detail: 1 });
    expect(tipOf(0)).toMatch(/sharpest, best exposed/);
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["c"], "pick"));
    expect(screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected")).slice(0, 3)).toEqual(["false", "false", "true"]);
    expect(tipOf(2)).toMatch(/flagged pick/);
  });

  it("clicking the suggested frame puts back the suggestion over an earlier choice", async () => {
    await scanned();
    fireEvent.click(screen.getAllByRole("option")[1], { detail: 1 });
    fireEvent.click(screen.getAllByRole("option")[0], { detail: 1 });
    expect(tipOf(0)).toMatch(/sharpest, best exposed/);
    await React.act(() => rig.api.stores.useCatalogStore.getState().applyFlag(["c"], "pick"));
    expect(tipOf(2)).toMatch(/flagged pick/);
  });
});

describe("the panel", () => {
  it("is just the Find bursts button before a scan", () => {
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    expect(screen.getByRole("button", { name: "Find bursts" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Only bursts" })).toBeNull();
    expect(PANEL_ID).toBe(rig.panels[0].id);
  });

  it("sets its status and each burst's time in the kit's text, which follows Larger text", async () => {
    await scanned();
    const status = screen.getByText(/2 bursts, 6 frames/);
    expect(status.getAttribute("data-kit-text")).toBe("sm");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.getAttribute("style")).toBeNull();
    const meta = screen.getAllByTitle(/, over 0\.\d/);
    expect(meta).toHaveLength(2);
    for (const line of meta) {
      expect(line.textContent).toMatch(/ · 0\.\d\u00a0s$/);
      expect(line.getAttribute("data-kit-text")).toBe("sm");
      expect(line.getAttribute("data-truncate")).toBe("true");
      expect(line.getAttribute("style")).toBeNull();
    }
    React.act(() => rig.api.stores.useCatalogStore.setState({ photos: [...rig.api.stores.useCatalogStore.getState().photos, photo("new", 500)] }));
    expect((await screen.findByText(/changed since/)).getAttribute("data-kit-text")).toBe("sm");
  });

  it("says when there are no bursts", async () => {
    rig = fakeApi([photo("a", 0), photo("b", 60)]);
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText("No bursts found.")).toBeTruthy());
  });

  it("scans with the settings in force", async () => {
    rig = fakeApi(photos);
    rig.setSettings({ minFrames: 4 });
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    fireEvent.click(screen.getByRole("button", { name: /Find bursts/ }));
    await waitFor(() => expect(screen.getByText("No bursts found.")).toBeTruthy());
  });
});
