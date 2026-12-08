import { StrKey } from '@stellar/stellar-sdk';
import {
  getNetworkPassphrase,
  HORIZON_URL,
  STELLAR_NETWORK,
} from '@/lib/stellar';

const POOL_LIMIT = 10;
const AMOUNT = /^\d+(\.\d{1,7})?$/;

interface Reserve {
  asset: string;
  amount: string;
}

interface PoolRecord {
  id: string;
  fee_bp: number;
  total_shares: string;
  reserves: Reserve[];
}

export type PoolReserveSnapshot =
  | {
      status: 'available';
      source: 'Stellar Horizon';
      network: 'mainnet' | 'testnet';
      observedAt: string;
      pools: PoolRecord[];
    }
  | { status: 'unavailable'; reason: string };

export function parsePoolAssets(
  inputs: Array<string | string[] | undefined>,
): { assets: string[] } | { error: string } {
  const assets: string[] = [];
  for (const input of inputs) {
    if (Array.isArray(input)) return { error: 'Enter one asset per field.' };
    const value = input?.trim() ?? '';
    if (!value) continue;
    if (/^(xlm|native)$/i.test(value)) {
      assets.push('native');
      continue;
    }
    const match = /^([A-Za-z0-9]{1,12}):(G[A-Z2-7]{55})$/.exec(value);
    if (!match || !StrKey.isValidEd25519PublicKey(match[2])) {
      return { error: 'Enter XLM or an asset code and valid issuer in CODE:ISSUER format.' };
    }
    assets.push(value);
  }

  if (new Set(assets).size !== assets.length) {
    return { error: 'Enter two distinct assets to filter by a pair.' };
  }
  return { assets };
}

function isPool(record: unknown): record is PoolRecord {
  if (typeof record !== 'object' || record === null) return false;
  const pool = record as Partial<PoolRecord>;
  return (
    typeof pool.id === 'string' &&
    /^[a-f0-9]{64}$/i.test(pool.id) &&
    typeof pool.fee_bp === 'number' &&
    Number.isInteger(pool.fee_bp) &&
    pool.fee_bp >= 0 &&
    pool.fee_bp <= 10_000 &&
    typeof pool.total_shares === 'string' &&
    AMOUNT.test(pool.total_shares) &&
    Array.isArray(pool.reserves) &&
    pool.reserves.length === 2 &&
    pool.reserves.every(
      (reserve) =>
        reserve &&
        typeof reserve.asset === 'string' &&
        reserve.asset.length > 0 &&
        typeof reserve.amount === 'string' &&
        AMOUNT.test(reserve.amount),
    )
  );
}

export async function getPoolReserveSnapshot(
  request: typeof fetch = fetch,
  assets: readonly string[] = [],
): Promise<PoolReserveSnapshot> {
  try {
    const timeout = AbortSignal.timeout(8_000);
    const base = HORIZON_URL.endsWith('/') ? HORIZON_URL : `${HORIZON_URL}/`;
    const options = { signal: timeout, cache: 'no-store' } as const;
    const endpoint = new URL(`liquidity_pools?limit=${POOL_LIMIT}&order=desc`, base);
    if (assets.length) endpoint.searchParams.set('reserves', assets.join(','));
    const [root, pools] = await Promise.all([request(base, options), request(endpoint, options)]);
    if (!root.ok || !pools.ok) {
      return { status: 'unavailable', reason: 'Horizon could not return pool reserves.' };
    }

    const metadata = await root.json();
    if (metadata?.network_passphrase !== getNetworkPassphrase()) {
      return { status: 'unavailable', reason: 'Horizon reported a different Stellar network.' };
    }

    const body = await pools.json();
    const records: unknown = body?._embedded?.records;
    if (!Array.isArray(records) || records.length > POOL_LIMIT || !records.every(isPool)) {
      return { status: 'unavailable', reason: 'Horizon returned an invalid pool page.' };
    }
    const matchesFilter = records.every((pool) =>
      assets.every((asset) => pool.reserves.some((reserve) => reserve.asset === asset)),
    );
    if (!matchesFilter) {
      return { status: 'unavailable', reason: 'Horizon returned pools outside the requested asset filter.' };
    }

    return {
      status: 'available',
      source: 'Stellar Horizon',
      network: STELLAR_NETWORK,
      observedAt: new Date().toISOString(),
      pools: records,
    };
  } catch {
    return { status: 'unavailable', reason: 'Horizon could not return pool reserves.' };
  }
}
