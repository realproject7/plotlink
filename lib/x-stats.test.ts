import { afterEach, expect, it, vi } from "vitest";
import { fetchXStats } from "./x-stats";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("keeps normalized profile reads on the selected host and key", async () => {
  const request = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      data: { name: "Writer", followers: 12, following: 3, isBlueVerified: true },
    }),
  });
  vi.stubGlobal("fetch", request);
  vi.stubEnv("TWITTERAPI_IO_KEY", "old");
  vi.stubEnv("BLIPBIRD_API_KEY", "new");
  vi.stubEnv("X_STATS_PROVIDER", "");
  await fetchXStats("Writer");
  vi.stubEnv("X_STATS_PROVIDER", "blipbird");
  expect(await fetchXStats(" @Writer ")).toEqual({
    displayName: "Writer", followers: 12, following: 3, isVerified: true,
  });
  expect(request.mock.calls.map(([url, opts]) => [url, opts.headers["X-API-Key"]])).toEqual([
    ["https://api.twitterapi.io/twitter/user/info?userName=writer", "old"],
    ["https://api.blipbird.com/twitter/user/info?userName=writer", "new"],
  ]);
});

it("leaves stats unavailable on a missing key or missing profile without failover", async () => {
  const request = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ status: "error", msg: "user not found" }),
  });
  vi.stubGlobal("fetch", request);
  vi.stubEnv("X_STATS_PROVIDER", "blipbird");
  vi.stubEnv("TWITTERAPI_IO_KEY", "old");
  vi.stubEnv("BLIPBIRD_API_KEY", "");
  expect(await fetchXStats("writer")).toBeNull();
  expect(request).not.toHaveBeenCalled();
  vi.stubEnv("BLIPBIRD_API_KEY", "new");
  expect(await fetchXStats("writer")).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
