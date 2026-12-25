import { beforeEach, describe, expect, it, vi } from "vitest";

/** Une demande d'envoi immédiat n'ouvre jamais une seconde passe à côté de la première. */

let running = 0;
let maxRunning = 0;
const passes: Array<() => void> = [];

vi.mock("./syncEngine", () => ({
  listConflicts: async () => [],
  processSyncQueue: vi.fn(async () => {
    running += 1;
    maxRunning = Math.max(maxRunning, running);
    await new Promise<void>((resolve) => passes.push(resolve));
    running -= 1;
    return { succeeded: 1, conflicted: 0 };
  }),
}));
vi.mock("./syncQueue", () => ({
  countPendingAndFailed: async () => ({ pending: 0, failed: 0, blocked: 0 }),
  hasSyncableOperations: async () => true,
  listAllOperations: async () => [],
}));

import { processSyncQueue } from "./syncEngine";
import { requestSyncFlush } from "./syncFlush";
import { resetSyncRuntimeForTests, runSyncQueueOnce } from "./syncRuntime";

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  resetSyncRuntimeForTests();
  running = 0;
  maxRunning = 0;
  passes.length = 0;
  vi.mocked(processSyncQueue).mockClear();
});

describe("verrou de passe unique", () => {
  it("la demande attend la passe en cours, puis part", async () => {
    const sweep = runSyncQueueOnce("u");
    await tick();
    requestSyncFlush("u");
    requestSyncFlush("u");
    await tick();
    expect(processSyncQueue).toHaveBeenCalledTimes(1);

    passes.shift()!();
    await sweep;
    await tick();
    expect(processSyncQueue).toHaveBeenCalledTimes(2);

    passes.shift()!();
    await tick();
    passes.shift()?.();
    await tick();
    expect(maxRunning).toBe(1);
  });
});
