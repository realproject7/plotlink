import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`wallet picker at ${width}px works without a relay`, async ({ page }) => {
    const relay: string[] = [];
    const record = (url: string) => {
      if (/(^|\.)(walletconnect\.(com|org)|reown\.com|web3modal\.(com|org))$/i.test(new URL(url).hostname)) {
        relay.push(new URL(url).hostname);
      }
    };
    page.on("request", (request) => record(request.url()));
    page.on("websocket", (socket) => record(socket.url()));
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const trigger = page.getByRole("button", { name: width < 768 ? "Connect" : "connect wallet", exact: true }).first();
    await trigger.click();
    const modal = page.getByRole("dialog", { name: "Connect wallet" });
    await expect(modal).toBeVisible();
    await expect(modal.getByText(/in-app browser/)).toBeVisible();
    await expect(modal.getByRole("button", { name: "Base Account" })).toBeVisible();
    await expect(modal.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
    await expect(modal.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    await expect(modal.getByText(/WalletConnect|QR code/i)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(relay).toEqual([]);
  });
}

test("an installed wallet can decline and retry without signing", async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener("eip6963:requestProvider", () => {
      window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
        detail: {
          info: {
            uuid: "0040e3c1-8c03-452b-87c1-2bf9b5529983",
            name: "Example Wallet",
            icon: "data:image/svg+xml,<svg/>",
            rdns: "org.example.wallet",
          },
          provider: {
            on() {},
            removeListener() {},
            async request({ method }: { method: string }) {
              if (method === "eth_accounts") return [];
              if (method === "eth_chainId") return "0x2105";
              if (method === "eth_requestAccounts" || method === "wallet_requestPermissions") {
                throw Object.assign(new Error("Declined"), { code: 4001 });
              }
              throw new Error("Unsupported method");
            },
          },
        },
      }));
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "connect wallet", exact: true }).first().click();
  const wallet = page.getByRole("button", { name: "Example Wallet" });
  await wallet.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(wallet).toBeEnabled();
  await wallet.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Close wallet chooser" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});
