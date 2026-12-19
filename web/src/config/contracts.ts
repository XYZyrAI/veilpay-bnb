import { defineChain, type Address } from 'viem';

export const BSC_TESTNET_CHAIN_ID = 97;

export const DEFAULT_BSC_TESTNET_RPC =
  import.meta.env.VITE_BSC_TESTNET_RPC_URL?.trim() ||
  'https://data-seed-prebsc-1-s1.binance.org:8545/';

export const FALLBACK_BSC_TESTNET_RPCS = [
  DEFAULT_BSC_TESTNET_RPC,
  'https://bsc-testnet-rpc.publicnode.com',
  'https://data-seed-prebsc-2-s1.binance.org:8545/',
];

export const ZAMA_RELAYER_URL =
  import.meta.env.VITE_ZAMA_RELAYER_URL?.trim() || 'https://relayer.testnet.zama.org';

/**
 * Verified BSC Testnet (chain ID 97) Zama protocol & mock token addresses.
 * Source: https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc
 * and HackQuest BNB Privacy Hackathon track specs (verified 2026-12-19).
 */
export const ZAMA_BSC_TESTNET_ADDRESSES = {
  acl: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36' as Address,
  fhevmExecutor: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08' as Address,
  inputVerifier: '0xDd378841F0125656b97818d9d371e1027Df4c424' as Address,
  kmsVerifier: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB' as Address,
  protocolConfig: '0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED' as Address,
  decryptionGateway: '0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478' as Address,
  inputVerificationGateway: '0x483b9dE06E4E4C7D35CCf5837A1668487406D955' as Address,
  confidentialTokenRegistry: '0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43' as Address,
  cUSDCMock: (import.meta.env.VITE_CUSDC_ADDRESS?.trim() ||
    '0xbD875FBC6048461f703691793049Da082CeF9e78') as Address,
  cUSDCMockImpl: '0xc2200ccdb8900a7678f0223528536332c2496795' as Address,
  USDCMock: (import.meta.env.VITE_USDC_ADDRESS?.trim() ||
    '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC') as Address,
} as const;

export const DEFAULT_VEILPAY_VAULT_ADDRESS =
  '0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C' as Address;

const rawVaultAddress =
  import.meta.env.VITE_VEILPAY_VAULT_ADDRESS?.trim() || DEFAULT_VEILPAY_VAULT_ADDRESS;
export const VEILPAY_VAULT_ADDRESS: Address | null = /^0x[a-fA-F0-9]{40}$/.test(rawVaultAddress)
  ? (rawVaultAddress as Address)
  : null;

export const IS_LIVE_VAULT = VEILPAY_VAULT_ADDRESS !== null;

export const bscTestnetChain = defineChain({
  id: BSC_TESTNET_CHAIN_ID,
  name: 'BNB Smart Chain Testnet',
  nativeCurrency: {
    decimals: 18,
    name: 'tBNB',
    symbol: 'tBNB',
  },
  rpcUrls: {
    default: { http: FALLBACK_BSC_TESTNET_RPCS },
  },
  blockExplorers: {
    default: {
      name: 'BscScan Testnet',
      url: 'https://testnet.bscscan.com',
    },
  },
  testnet: true,
});

export const BSCSCAN_BASE_URL = 'https://testnet.bscscan.com';

export const PUBLIC_LINKS = {
  github: import.meta.env.VITE_GITHUB_URL?.trim() || 'https://github.com/XYZyrAI/veilpay-bnb',
  xPost: import.meta.env.VITE_X_POST_URL?.trim() || 'https://x.com/XYZyrA0/status/2134301126845689885',
  faucetBnb: 'https://www.bnbchain.org/en/testnet-faucet',
  zamaDocs: 'https://docs.zama.org/protocol',
  nymDocs: 'https://nym.com/docs/developers/mix-fetch',
};

/**
 * Minimal Sourcify-verified ABI for live BSC Testnet cUSDCMock (ERC-7984 wrapper).
 * Exact signatures verified against EIP-1967 implementation 0xc2200ccdb8900a7678f0223528536332c2496795.
 */
export const CUSDC_ABI = [
  { name: 'name', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { name: 'symbol', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { name: 'decimals', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { name: 'rate', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { name: 'underlying', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'confidentialProtocolId', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { name: 'confidentialTotalSupply', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { name: 'inferredTotalSupply', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { name: 'paused', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  {
    name: 'confidentialBalanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'bytes32' }],
  },
  {
    name: 'isOperator',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'holder', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ type: 'bool' }],
  },
  {
    name: 'setOperator',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'operator', type: 'address' },
      { name: 'until', type: 'uint48' },
    ],
    outputs: [],
  },
  {
    name: 'wrap',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
  {
    name: 'confidentialTransfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'encryptedAmount', type: 'bytes32' },
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
  {
    name: 'confidentialTransferFrom',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'encryptedAmount', type: 'bytes32' },
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
] as const;

export const ERC20_ABI = [
  { name: 'name', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { name: 'symbol', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { name: 'decimals', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { name: 'totalSupply', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ type: 'uint256' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
] as const;
