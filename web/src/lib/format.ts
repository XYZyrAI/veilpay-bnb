import { formatUnits, keccak256, parseUnits, stringToHex, isAddress } from 'viem';
import { BSCSCAN_BASE_URL } from '../config/contracts';

export function shortAddress(addr: string | null | undefined, start = 6, end = 4): string {
  if (!addr) return '—';
  if (addr.length <= start + end + 2) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function shortHandle(handle: string | null | undefined): string {
  if (!handle) return '—';
  if (/^0x0+$/.test(handle)) return '0x0000…0000 (uninitialized)';
  return `${handle.slice(0, 12)}…${handle.slice(-8)}`;
}

export function formatUsdc(value: bigint | null | undefined, decimals = 6): string {
  if (value === null || value === undefined) return '—';
  const num = Number(formatUnits(value, decimals));
  if (!Number.isFinite(num)) return formatUnits(value, decimals);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatNumberUsdc(value: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseUsdcToBigInt(input: string, decimals = 6): bigint | null {
  const clean = input.trim().replace(/,/g, '');
  if (!clean || !/^\d+(\.\d{1,6})?$/.test(clean)) return null;
  try {
    return parseUnits(clean, decimals);
  } catch {
    return null;
  }
}

export function isValidEvmAddress(addr: string): addr is `0x${string}` {
  return isAddress(addr.trim());
}

/**
 * Generates a deterministic mock bytes32 ciphertext handle strictly for
 * Interactive Audit Preview mode (never submitted on-chain or misrepresented as real FHE).
 */
export function makePreviewHandle(seed: string): `0x${string}` {
  return keccak256(stringToHex(`VEILPAY_PREVIEW_HANDLE:${seed}`));
}

export function makeMemoHash(label: string): `0x${string}` {
  return keccak256(stringToHex(label.trim() || 'PAYROLL_MEMO'));
}

export function bscScanAddressUrl(addr: string): string {
  return `${BSCSCAN_BASE_URL}/address/${addr}`;
}

export function bscScanTxUrl(hash: string): string {
  return `${BSCSCAN_BASE_URL}/tx/${hash}`;
}

export function redactIpClass(ip: string): string {
  if (!ip) return 'x.x.x.x (redacted)';
  return ip.includes(':') ? 'x:x:x:x::/64 (IPv6 ISP redacted)' : 'x.x.x.x (IPv4 ISP redacted)';
}
