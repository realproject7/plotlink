import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FrameProvider } from "../FrameProvider";
import { ConnectWallet } from "../ConnectWallet";
import { detectPlatform } from "../../../lib/farcaster-detect";

const farcaster = { id: "farcaster", uid: "fc", type: "farcasterMiniApp", name: "Farcaster" };
const injected = { id: "injected", uid: "browser", type: "injected", name: "Injected" };
const base = { id: "baseAccount", uid: "base", type: "baseAccount", name: "Base Account" };
const connect = vi.fn();
const disconnect = vi.fn();
const account = { isConnected: false, address: "0x" + "1".repeat(40) };
const connectors = [injected, base, farcaster];

vi.mock("wagmi", () => ({
  useConnect: () => ({ connectors, connect, reset: vi.fn() }),
  useAccount: () => account,
  useDisconnect: () => ({ disconnect }),
}));
vi.mock("../../../lib/farcaster-detect", () => ({ detectPlatform: vi.fn() }));
vi.mock("../../hooks/useConnectedIdentity", () => ({ useConnectedIdentity: () => ({ profile: null }) }));

beforeEach(() => {
  account.isConnected = false;
  vi.stubGlobal("ethereum", {});
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) { this.open = false; },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) { this.open = true; },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.clearAllMocks();
});

describe("Wallet chooser", () => {
  it.each([["base", injected], ["farcaster", farcaster]] as const)(
    "reuses the %s connector for auto-connect and a manual retry",
    async (platform, connector) => {
      vi.mocked(detectPlatform).mockResolvedValue(platform);
      render(<FrameProvider><ConnectWallet compact /></FrameProvider>);
      await waitFor(() => expect(connect).toHaveBeenCalledWith({ connector }));
      fireEvent.click(screen.getByText("Connect"));
      fireEvent.click(screen.getByText(platform === "base" ? "Browser wallet" : "Farcaster"));
      expect(connect).toHaveBeenCalledTimes(2);
      expect(connect).toHaveBeenLastCalledWith({ connector });
    },
  );

  it("closes on connection and preserves profile and disconnect actions", async () => {
    vi.mocked(detectPlatform).mockResolvedValue("web");
    const app = () => <FrameProvider><ConnectWallet /></FrameProvider>;
    const { rerender } = render(app());
    fireEvent.click(await screen.findByText("connect wallet"));
    fireEvent.click(screen.getByText("Base Account"));
    expect(connect).toHaveBeenCalledWith({ connector: base });
    account.isConnected = true;
    rerender(app());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/profile/" + account.address);
    fireEvent.click(screen.getByTitle("Disconnect wallet"));
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("uses a single chooser and prefers announced wallets over the generic one", async () => {
    vi.mocked(detectPlatform).mockResolvedValue("web");
    const wallet = { ...injected, id: "org.example", uid: "named", name: "Installed wallet" };
    connectors.push(wallet);
    try {
      render(<FrameProvider><ConnectWallet /><ConnectWallet compact /></FrameProvider>);
      fireEvent.click(await screen.findByText("Connect"));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(screen.queryByText("Browser wallet")).toBeNull();
      expect(screen.queryByText("Farcaster")).toBeNull();
      expect(connect).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText(wallet.name));
      expect(connect).toHaveBeenCalledWith({ connector: wallet });
    } finally {
      connectors.pop();
    }
  });
});
