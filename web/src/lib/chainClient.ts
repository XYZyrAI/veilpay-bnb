import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Address,
  type PublicClient,
  type WalletClient,
} from 'viem';
import {
  BSC_TESTNET_CHAIN_ID,
  CUSDC_ABI,
  DEFAULT_BSC_TESTNET_RPC,
  ERC20_ABI,
  VEILPAY_VAULT_ADDRESS,
  ZAMA_BSC_TESTNET_ADDRESSES,
  bscTestnetChain,
} from '../config/contracts';
import { createTransportFetch } from './nymTransport';
import type { LiveTokenTelemetry, TransportMode } from '../types/veilpay';

export function buildPublicClient(mode: TransportMode, rpcUrl = DEFAULT_BSC_TESTNET_RPC): PublicClient {
  const fetchFn = createTransportFetch(mode);
  const timeout = mode === 'clearnet' ? 15_000 : 60_000;
  return createPublicClient({
    chain: bscTestnetChain,
    transport: http(rpcUrl, {
      fetchFn,
      timeout,
      retryCount: mode === 'clearnet' ? 2 : 0,
    }),
  });
}

export function buildWalletClient(account?: Address): WalletClient {
  if (!window.ethereum) {
    throw new Error('No injected EVM wallet found (install MetaMask, Rabby, or OKX Wallet).');
  }
  return createWalletClient({
    account,
    chain: bscTestnetChain,
    transport: custom(window.ethereum),
  });
}

export async function connectInjectedWallet(): Promise<{ address: Address; chainId: number }> {
  if (!window.ethereum) {
    throw new Error('No wallet detected. Install MetaMask, Rabby, or OKX Wallet to connect.');
  }
  const accounts = (await window.ethereum.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet connection returned no accounts.');
  }
  const chainHex = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
  return {
    address: accounts[0] as Address,
    chainId: parseInt(chainHex, 16),
  };
}

export async function switchOrAddBscTestnet(): Promise<void> {
  if (!window.ethereum) {
    throw new Error('No injected wallet detected.');
  }
  const hexChainId = `0x${BSC_TESTNET_CHAIN_ID.toString(16)}`;
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: hexChainId,
            chainName: bscTestnetChain.name,
            nativeCurrency: bscTestnetChain.nativeCurrency,
            rpcUrls: [DEFAULT_BSC_TESTNET_RPC, 'https://bsc-testnet-rpc.publicnode.com'],
            blockExplorerUrls: ['https://testnet.bscscan.com'],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function fetchLiveTelemetry(
  mode: TransportMode,
  walletAddress: Address | null,
): Promise<LiveTokenTelemetry> {
  const started = performance.now();
  const baseRpc = mode === 'clearnet' ? 'https://bsc-testnet-rpc.publicnode.com' : DEFAULT_BSC_TESTNET_RPC;

  try {
    const client = buildPublicClient(mode, baseRpc);
    const cUsdc = ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock;
    const usdc = ZAMA_BSC_TESTNET_ADDRESSES.USDCMock;

    const [
      blockNumber,
      cUsdcName,
      cUsdcSymbol,
      cUsdcDecimals,
      cUsdcRate,
      protocolId,
      inferredTotalSupply,
      paused,
      totalSupplyHandle,
      usdcSymbol,
      usdcDecimals,
      usdcTotalSupply,
    ] = await Promise.all([
      client.getBlockNumber(),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'name' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'symbol' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'decimals' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'rate' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'confidentialProtocolId' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'inferredTotalSupply' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'paused' }),
      client.readContract({ address: cUsdc, abi: CUSDC_ABI, functionName: 'confidentialTotalSupply' }),
      client.readContract({ address: usdc, abi: ERC20_ABI, functionName: 'symbol' }),
      client.readContract({ address: usdc, abi: ERC20_ABI, functionName: 'decimals' }),
      client.readContract({ address: usdc, abi: ERC20_ABI, functionName: 'totalSupply' }),
    ]);

    let walletUsdcBalance: bigint | null = null;
    let walletUsdcAllowance: bigint | null = null;
    let walletCUsdcHandle: `0x${string}` | null = null;
    let isVaultOperator: boolean | null = null;

    if (walletAddress) {
      const [bal, allow, handle] = await Promise.all([
        client.readContract({ address: usdc, abi: ERC20_ABI, functionName: 'balanceOf', args: [walletAddress] }),
        client.readContract({
          address: usdc,
          abi: ERC20_ABI,
          functionName: 'allowance',
          args: [walletAddress, cUsdc],
        }),
        client.readContract({
          address: cUsdc,
          abi: CUSDC_ABI,
          functionName: 'confidentialBalanceOf',
          args: [walletAddress],
        }),
      ]);
      walletUsdcBalance = bal;
      walletUsdcAllowance = allow;
      walletCUsdcHandle = handle;

      if (VEILPAY_VAULT_ADDRESS) {
        isVaultOperator = await client.readContract({
          address: cUsdc,
          abi: CUSDC_ABI,
          functionName: 'isOperator',
          args: [walletAddress, VEILPAY_VAULT_ADDRESS],
        });
      }
    }

    return {
      blockNumber,
      cUsdcName,
      cUsdcSymbol,
      cUsdcDecimals: Number(cUsdcDecimals),
      cUsdcRate,
      protocolId,
      inferredTotalSupply,
      paused,
      totalSupplyHandle,
      usdcSymbol,
      usdcDecimals: Number(usdcDecimals),
      usdcTotalSupply,
      walletUsdcBalance,
      walletUsdcAllowance,
      walletCUsdcHandle,
      isVaultOperator,
      fetchedVia: mode,
      latencyMs: Math.round(performance.now() - started),
      fetchedAt: new Date().toISOString(),
      error: null,
    };
  } catch (err) {
    return {
      blockNumber: null,
      cUsdcName: 'cUSDCMock',
      cUsdcSymbol: 'cUSDCMock',
      cUsdcDecimals: 6,
      cUsdcRate: null,
      protocolId: null,
      inferredTotalSupply: null,
      paused: null,
      totalSupplyHandle: null,
      usdcSymbol: 'USDCMock',
      usdcDecimals: 6,
      usdcTotalSupply: null,
      walletUsdcBalance: null,
      walletUsdcAllowance: null,
      walletCUsdcHandle: null,
      isVaultOperator: null,
      fetchedVia: mode,
      latencyMs: Math.round(performance.now() - started),
      fetchedAt: new Date().toISOString(),
      error: err instanceof Error ? err.message.slice(0, 260) : String(err),
    };
  }
}
