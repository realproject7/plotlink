"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import type { UseConnectReturnType } from "wagmi";
import type { config } from "../../lib/wagmi";
import type { Platform } from "../hooks/usePlatformDetection";

const OpenChooser = createContext<(() => void) | null>(null);

export function useWalletChooser() {
  const open = useContext(OpenChooser);
  if (!open) throw new Error("ConnectWallet requires FrameProvider");
  return open;
}

function watchInjection(update: () => void) {
  window.addEventListener("ethereum#initialized", update);
  return () => window.removeEventListener("ethereum#initialized", update);
}

type Props = {
  platform: Platform;
  connection: UseConnectReturnType<typeof config>;
  connected: boolean;
  children: ReactNode;
};

export function WalletChooser({ platform, connection, connected, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { connectors, connect, error, isPending, reset } = connection;
  const injected = useSyncExternalStore(watchInjection, () => !!window.ethereum, () => false);
  const hasNamed = connectors.some((c) => c.type === "injected" && c.id !== "injected");
  const wallets = connectors.filter((c) => {
    if (c.type === "farcasterMiniApp") return platform === "farcaster";
    if (c.type === "injected") return hasNamed ? c.id !== "injected" : injected;
    return c.type === "baseAccount";
  });

  useEffect(() => {
    if (connected) dialog.current?.close();
  }, [connected]);

  function open() {
    if (!isPending) reset();
    dialog.current?.showModal();
  }

  return (
    <OpenChooser.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="wallet-title"
        className="bg-background text-foreground border-border m-auto w-[min(22rem,92vw)] rounded-lg border p-5 text-left shadow-lg backdrop:bg-black/50"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="wallet-title" className="font-medium">Connect wallet</h2>
          <button type="button" aria-label="Close wallet chooser" className="text-muted p-2" onClick={() => dialog.current?.close()}>✕</button>
        </div>
        <div className="grid gap-2">
          {wallets.map((wallet) => (
            <button
              key={wallet.uid}
              type="button"
              disabled={isPending}
              className="border-border hover:border-accent rounded border p-3 text-left text-sm break-words disabled:opacity-50"
              onClick={() => connect({ connector: wallet })}
            >
              {wallet.id === "injected" ? "Browser wallet" : wallet.name}
            </button>
          ))}
        </div>
        {platform === "web" && !injected && !hasNamed && (
          <p className="text-muted mt-3 text-xs">To use another wallet, open PlotLink in its in-app browser or install its browser extension.</p>
        )}
        {isPending && <p role="status" className="mt-3 text-xs">Check your wallet to finish connecting.</p>}
        {error && <p role="alert" className="text-danger mt-3 text-xs">Could not connect. Check your wallet and try again.</p>}
        <p className="text-muted mt-4 text-xs">
          By connecting, you agree to our <Link className="underline" href="/terms" onClick={() => dialog.current?.close()}>Terms</Link> and{" "}
          <Link className="underline" href="/privacy" onClick={() => dialog.current?.close()}>Privacy Policy</Link>.
        </p>
      </dialog>
    </OpenChooser.Provider>
  );
}
