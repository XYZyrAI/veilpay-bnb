import type { Abi } from 'viem';
import rawAbi from './VeilPayVault.abi.json';

/**
 * Exact compiled ABI synced from contracts/abi/VeilPayVault.abi.json
 * (70 entries · solc 0.8.27 · cancun · optimizer=800 · @fhevm/solidity 0.14.9).
 */
export const VEILPAY_VAULT_ABI = rawAbi as Abi;

/**
 * Exact contract constant matching Zama FHEVM production HCU depth cap (5,000,000).
 * Measured at n=7: 7,167,480 tx HCU (35.8% of 20M) / 4,588,032 depth HCU (91.8% of 5M).
 */
export const VEILPAY_MAX_BATCH_SIZE = 7;
