// Spec: "keep" flags the burst's kept frame pick and every other frame reject,
// all files of a frame alike; nothing is ever deleted. "Undo" reverses only the
// last keep, and only for photos still flagged as that keep left them: a flag
// the person has changed since is theirs. The undo is kept until it has
// succeeded. "Stack" puts every file of the burst in one stack covered by the
// keeper. "Select" selects every file of the burst.

import { describe, expect, it } from "vitest";
import { createActions, type ActionHost } from "../src/actions";
import type { Burst } from "../src/engine";
import type { FlagStatus } from "../src/safelight";

const burst: Burst = {
  id: "a",
  keeperId: "b",
  startMs: 0,
  endMs: 200,
  frames: [
    { id: "a", ids: ["a"], timeMs: 0, score: 0.5 },
    { id: "b", ids: ["b", "b-jpg"], timeMs: 100, score: 1 },
    { id: "c", ids: ["c"], timeMs: 200, score: 0.2 },
  ],
};

function rig(flags: Record<string, FlagStatus> = {}) {
  const current = new Map(Object.entries(flags));
  const calls: string[] = [];
  const fail = { next: false };
  const host: ActionHost = {
    flagOf: (id) => current.get(id) ?? "none",
    applyFlag: async (ids, flag) => {
      if (fail.next) {
        fail.next = false;
        throw new Error("write failed");
      }
      calls.push(`flag ${flag} ${ids.join(",")}`);
      for (const id of ids) current.set(id, flag);
    },
    select: (ids) => void calls.push(`select ${ids.join(",")}`),
    setStack: async (ids, cover) => void calls.push(`stack ${ids.join(",")} cover ${cover}`),
  };
  return { actions: createActions(host), calls, current, fail };
}

describe("keep", () => {
  it("picks the kept frame's files and rejects every other frame's", async () => {
    const { actions, current } = rig();
    await actions.keep(burst, "b");
    expect(current.get("b")).toBe("pick");
    expect(current.get("b-jpg")).toBe("pick");
    expect(current.get("a")).toBe("reject");
    expect(current.get("c")).toBe("reject");
  });

  it("flags in two calls, not one per photo", async () => {
    const { actions, calls } = rig();
    await actions.keep(burst, "b");
    expect(calls).toEqual(["flag pick b,b-jpg", "flag reject a,c"]);
  });

  it("does nothing for a keeper that is not in the burst", async () => {
    const { actions, calls } = rig();
    await actions.keep(burst, "nope");
    expect(calls).toEqual([]);
    expect(actions.canUndo()).toBe(false);
  });
});

describe("keepAll", () => {
  it("flags many bursts in two writes", async () => {
    const other: Burst = { ...burst, id: "x", frames: [{ id: "x", ids: ["x"], timeMs: 0, score: 1 }, { id: "y", ids: ["y"], timeMs: 1, score: 1 }] };
    const { actions, calls } = rig();
    await actions.keepAll([{ burst, keeperId: "b" }, { burst: other, keeperId: "y" }]);
    expect(calls).toEqual(["flag pick b,b-jpg,y", "flag reject a,c,x"]);
  });
});

describe("undo", () => {
  it("restores each photo's flag from before the keep", async () => {
    const { actions, current } = rig({ a: "pick", c: "reject" });
    await actions.keep(burst, "b");
    await actions.undo();
    expect(current.get("a")).toBe("pick");
    expect(current.get("b")).toBe("none");
    expect(current.get("c")).toBe("reject");
  });

  it("undoes only the last keep", async () => {
    const { actions, current } = rig();
    await actions.keep(burst, "b");
    await actions.keep(burst, "c");
    await actions.undo();
    expect(current.get("a")).toBe("reject");
    expect(current.get("b")).toBe("pick");
    expect(current.get("c")).toBe("reject");
    expect(actions.canUndo()).toBe(false);
  });

  it("leaves alone a flag the person changed after the keep", async () => {
    const { actions, current } = rig();
    await actions.keep(burst, "b");
    current.set("a", "pick");
    await actions.undo();
    expect(current.get("a")).toBe("pick");
    expect(current.get("c")).toBe("none");
    expect(current.get("b")).toBe("none");
  });

  it("can only be done once, and says whether there is anything to undo", async () => {
    const { actions, calls } = rig();
    expect(actions.canUndo()).toBe(false);
    await actions.keep(burst, "b");
    expect(actions.canUndo()).toBe(true);
    await actions.undo();
    expect(actions.canUndo()).toBe(false);
    const before = calls.length;
    await actions.undo();
    expect(calls).toHaveLength(before);
  });

  it("stays available when a write fails, so it can be tried again", async () => {
    const { actions, current, fail } = rig();
    await actions.keep(burst, "b");
    fail.next = true;
    await expect(actions.undo()).rejects.toThrow("write failed");
    expect(actions.canUndo()).toBe(true);
    await actions.undo();
    expect(current.get("a")).toBe("none");
    expect(actions.canUndo()).toBe(false);
  });
});

describe("stack and select", () => {
  it("stacks every file, covered by the keeper", async () => {
    const { actions, calls } = rig();
    await actions.stack(burst, "b");
    expect(calls).toEqual(["stack a,b,b-jpg,c cover b"]);
  });

  it("selects every file", () => {
    const { actions, calls } = rig();
    actions.select(burst);
    expect(calls).toEqual(["select a,b,b-jpg,c"]);
  });
});
