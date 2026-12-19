import type { Address, Hex, PublicClient, WalletClient } from 'viem';
import { ZAMA_RELAYER_URL } from '../config/contracts';

/**
 * Lazy wrapper around @zama-fhe/sdk@3.9.2 (replacing deprecated @zama-fhe/relayer-sdk).
 * Dynamically imported so initial page load stays fast and WASM/worker assets only
 * download when the user encrypts an amount or decrypts an authorized handle.
 */
async function createZamaClient(publicClient: PublicClient, walletClient: WalletClient) {
  const [{ ZamaSDK }, { web }, { createConfig }, { bscTestnet }] = await Promise.all([
    import('@zama-fhe/sdk'),
    import('@zama-fhe/sdk/web'),
    import('@zama-fhe/sdk/viem'),
    import('@zama-fhe/sdk/chains'),
  ]);

  const chain = {
    ...bscTestnet,
    relayerUrl: ZAMA_RELAYER_URL,
  };

  const config = createConfig({
    chains: [chain],
    publicClient,
    walletClient,
    relayers: {
      [chain.id]: web({
        offloadEncrypt: 'auto',
      }),
    },
  });

  return new ZamaSDK(config);
}

export interface EncryptedUint64Input {
  handle: `0x${string}`;
  inputProof: Hex;
}

export async function encryptUint64ForContract(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  contractAddress: Address;
  userAddress: Address;
  amount: bigint;
}): Promise<EncryptedUint64Input> {
  const sdk = await createZamaClient(params.publicClient, params.walletClient);
  const result = await sdk.encrypt({
    contractAddress: params.contractAddress,
    userAddress: params.userAddress,
    values: [{ type: 'euint64', value: params.amount }],
  });

  const handle = result.encryptedValues[0];
  if (!handle) {
    throw new Error('Zama SDK returned no encrypted handle.');
  }
  return {
    handle: handle as `0x${string}`,
    inputProof: result.inputProof,
  };
}

export async function decryptAuthorizedHandle(params: {
  publicClient: PublicClient;
  walletClient: WalletClient;
  contractAddress: Address;
  handle: `0x${string}`;
}): Promise<bigint | boolean | string> {
  // Zero handle short-circuits cleanly without unnecessary relayer roundtrip
  if (/^0x0+$/.test(params.handle)) {
    return 0n;
  }

  const sdk = await createZamaClient(params.publicClient, params.walletClient);
  const values = await sdk.decryption.decryptValues([
    {
      encryptedValue: params.handle,
      contractAddress: params.contractAddress,
    },
  ]);

  const clear = values[params.handle];
  if (clear === undefined) {
    throw new Error('Relayer returned no decrypted value for this handle.');
  }
  return typeof clear === 'string' || typeof clear === 'bigint' || typeof clear === 'boolean'
    ? clear
    : String(clear);
}
