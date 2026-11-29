// A scan through the real session and the fake API: the bursts it finds feed
// the grid filter, the Burst sort, the badge, the right-click items and the
// panel. Previews can't be decoded in this environment, so every frame measures
// as unreadable: the burst still forms and suggests its first frame.

import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BADGE_ID, MENU_IDS, PANEL_ID, activate, deactivate } from "../src/index";
import { FILTER_ID, SORT_ID } from "../src/session";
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
  deactivate();
});

describe("a scan", () => {
  it("asks Safelight which files are RAW, by each photo's file name", async () => {
    await scanned();
    expect([...rig.rawAsked].sort()).toEqual(photos.map((p) => p.filename).sort());
  });

  it("finds the bursts and lists each with its frames", async () => {
    await scanned();
    expect(screen.getAllByText(/3 frames/)).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Frame \d/ })).toHaveLength(6);
  });

  it("marks the first frame as the keeper when previews can't be measured", async () => {
    await scanned();
    const frames = screen.getAllByRole("button", { name: /^Frame \d/ });
    expect(frames[0].getAttribute("aria-pressed")).toBe("true");
    expect(frames[1].getAttribute("aria-pressed")).toBe("false");
  });

  it("changes the keeper when another frame is clicked", async () => {
    await scanned();
    const frames = screen.getAllByRole("button", { name: /^Frame \d/ });
    fireEvent.click(frames[2]);
    expect(frames[2].getAttribute("aria-pressed")).toBe("true");
    expect(frames[0].getAttribute("aria-pressed")).toBe("false");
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

  it("badges burst members only", async () => {
    await scanned();
    const Badge = rig.badges.find((b) => b.id === BADGE_ID)!.component;
    const { container, rerender } = render(<Badge photo={photos[1]} />);
    expect(container.textContent).toBe("2/3");
    rerender(<Badge photo={photos[0]} />);
    expect(container.textContent).toBe("★ 1/3");
    rerender(<Badge photo={photos[3]} />);
    expect(container.textContent).toBe("");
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

  it("opens a frame in Develop", async () => {
    await scanned();
    fireEvent.click(screen.getAllByTitle("Open in Develop")[0]);
    expect(rig.calls).toEqual(expect.arrayContaining(["open a", "goto develop"]));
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

  it("says when the Library has changed since the scan", async () => {
    await scanned();
    expect(screen.queryByText(/changed since/)).toBeNull();
    React.act(() => rig.api.stores.useCatalogStore.setState({ photos: [...rig.api.stores.useCatalogStore.getState().photos, photo("new", 500)] }));
    expect(await screen.findByText(/changed since/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Find bursts again/ }));
    await waitFor(() => expect(screen.queryByText(/changed since/)).toBeNull());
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

describe("the panel", () => {
  it("is just the Find bursts button before a scan", () => {
    activate(rig.api);
    const Panel = rig.panels[0].component;
    render(<Panel />);
    expect(screen.getByRole("button", { name: "Find bursts" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Only bursts" })).toBeNull();
    expect(PANEL_ID).toBe(rig.panels[0].id);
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
