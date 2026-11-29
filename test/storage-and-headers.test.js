import test from "node:test";
import assert from "node:assert/strict";
import { getHeaderCountText, parseHeaderLine } from "../src/header-utils.js";
import {
  deleteServer,
  generateServerId,
  getServer,
  isDuplicate,
  loadServers,
  saveServer,
  updateRetryCount,
  updateServerStatus,
} from "../src/mcp-storage.js";
import {
  addResult,
  clearAllResults,
  deleteResult,
  getResult,
  getStorageStats,
  loadResults,
  updateResult,
} from "../src/playground-storage.js";

function createChromeStorageMock() {
  const store = new Map();
  return {
    storage: {
      sync: {
        async get(keys) {
          const keyList = Array.isArray(keys) ? keys : [keys];
          const out = {};
          for (const key of keyList) {
            if (store.has(key)) {
              out[key] = structuredClone(store.get(key));
            }
          }
          return out;
        },
        async set(obj) {
          for (const [key, val] of Object.entries(obj)) {
            store.set(key, structuredClone(val));
          }
        },
        async remove(keys) {
          const keyList = Array.isArray(keys) ? keys : [keys];
          for (const key of keyList) {
            store.delete(key);
          }
        },
      },
    },
  };
}

test("header-utils parses pasted headers and formats counts", () => {
  assert.deepEqual(parseHeaderLine('"Authorization": "Bearer abc123"'), {
    key: "Authorization",
    value: "Bearer abc123",
  });
  assert.deepEqual(parseHeaderLine("'X-API-Key': 'secret-1'"), {
    key: "X-API-Key",
    value: "secret-1",
  });
  assert.deepEqual(parseHeaderLine("X-Custom: foo:bar:baz"), {
    key: "X-Custom",
    value: "foo:bar:baz",
  });
  assert.equal(parseHeaderLine("not-a-header"), null);
  assert.equal(parseHeaderLine(null), null);

  assert.equal(getHeaderCountText({}), "");
  assert.equal(getHeaderCountText(null), "");
  assert.equal(
    getHeaderCountText({ Authorization: "Bearer x" }),
    "1 custom header configured"
  );
  assert.equal(
    getHeaderCountText({ A: "1", B: "2" }),
    "2 custom headers configured"
  );
});

test("mcp-storage validates, saves, updates, detects duplicates, and deletes servers", async () => {
  const originalChrome = globalThis.chrome;
  globalThis.chrome = createChromeStorageMock();

  try {
    const id = generateServerId();
    assert.match(id, /^[0-9a-f-]{36}$/i);

    await assert.rejects(
      () => saveServer({ id, name: "broken" }),
      /missing required fields/
    );
    await assert.rejects(
      () => saveServer({ id, name: "bad-hdr", url: "https://a.test", headers: [] }),
      /plain object/
    );
    await assert.rejects(
      () =>
        saveServer({
          id,
          name: "bad-val",
          url: "https://a.test",
          headers: { "X-Num": 42 },
        }),
      /must be strings/
    );

    await saveServer({
      id,
      name: "demo",
      url: "https://mcp.example.com",
      headers: { Authorization: "Bearer tok" },
    });

    const saved = await getServer(id);
    assert.equal(saved?.name, "demo");
    assert.equal(saved?.connected, false);
    assert.equal(saved?.autoReconnect, true);
    assert.equal(saved?.maxRetries, 3);

    assert.equal(await isDuplicate("demo", "https://other.example.com"), true);
    assert.equal(await isDuplicate("other", "https://mcp.example.com"), true);
    assert.equal(await isDuplicate("demo", "https://mcp.example.com", id), false);

    await updateRetryCount(id, 2);
    assert.equal((await getServer(id))?.retryCount, 2);

    await updateServerStatus(id, true);
    const connected = await getServer(id);
    assert.equal(connected?.connected, true);
    assert.equal(connected?.retryCount, 0);
    assert.equal(typeof connected?.lastConnected, "number");

    await deleteServer(id);
    assert.deepEqual(await loadServers(), {});
  } finally {
    if (originalChrome === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = originalChrome;
    }
  }
});

test("playground-storage persists, orders, updates, deletes, and reports stats", async () => {
  const originalChrome = globalThis.chrome;
  globalThis.chrome = createChromeStorageMock();

  try {
    await addResult({ id: "r1", type: "tool", command: "first", content: { a: 1 } });
    await addResult({ id: "r2", type: "prompt", command: "second", content: { b: 2 } });

    const results = await loadResults();
    assert.deepEqual(
      results.map((r) => r.id),
      ["r2", "r1"]
    );

    await updateResult("r1", { status: "complete", id: "attempted-override" });
    const updated = await getResult("r1");
    assert.equal(updated?.id, "r1");
    assert.equal(updated?.status, "complete");

    const stats = await getStorageStats();
    assert.equal(stats.resultCount, 2);
    assert.ok(stats.estimatedSize > 0);
    assert.ok(stats.percentUsed > 0);

    await deleteResult("r2");
    assert.equal((await loadResults()).length, 1);

    await clearAllResults();
    assert.deepEqual(await loadResults(), []);
  } finally {
    if (originalChrome === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = originalChrome;
    }
  }
});
