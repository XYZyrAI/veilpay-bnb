/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_VEILPAY_VAULT_ADDRESS?: string;
  readonly VITE_BSC_TESTNET_RPC_URL?: string;
  readonly VITE_ZAMA_RELAYER_URL?: string;
  readonly VITE_CUSDC_ADDRESS?: string;
  readonly VITE_USDC_ADDRESS?: string;
  readonly VITE_GITHUB_URL?: string;
  readonly VITE_X_POST_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
      isMetaMask?: boolean;
      isRabby?: boolean;
      isOkxWallet?: boolean;
    };
  }
}

export {};
