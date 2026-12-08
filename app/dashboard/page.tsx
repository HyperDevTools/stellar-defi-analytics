import Link from 'next/link';
import { Suspense } from 'react';
import { PoolReserves } from '@/components/PoolReserves';
import { TVLCard } from '@/components/TVLCard';
import { getPoolReserveSnapshot, parsePoolAssets } from '@/lib/poolReserves';

export const dynamic = 'force-dynamic';

async function DashboardPools({ assets }: { assets: string[] }) {
  const snapshot = await getPoolReserveSnapshot(fetch, assets);
  return <PoolReserves snapshot={snapshot} filtered={assets.length > 0} />;
}

type PoolSearch = { asset?: string | string[]; pairedWith?: string | string[] };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<PoolSearch>;
}) {
  const { asset, pairedWith } = await searchParams;
  const filter = parsePoolAssets([asset, pairedWith]);

  return (
    <main className="min-h-screen p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link href="/" className="text-sm text-blue-600 hover:underline">
          &larr; Back to home
        </Link>
        <h1 className="text-3xl font-bold">Stellar DeFi dashboard</h1>
        <form
          action="/dashboard"
          className="flex flex-wrap items-end gap-3"
          aria-label="Filter liquidity pools"
        >
          <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm">
            Reserve asset
            <input
              name="asset"
              placeholder="XLM or CODE:ISSUER"
              maxLength={69}
              defaultValue={typeof asset === 'string' ? asset.slice(0, 69) : ''}
              className="rounded border border-gray-300 p-2"
            />
          </label>
          <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm">
            Paired with (optional)
            <input
              name="pairedWith"
              placeholder="XLM or CODE:ISSUER"
              maxLength={69}
              defaultValue={typeof pairedWith === 'string' ? pairedWith.slice(0, 69) : ''}
              className="rounded border border-gray-300 p-2"
            />
          </label>
          <button className="rounded bg-blue-700 px-4 py-2 text-white" type="submit">
            Filter pools
          </button>
          {(asset || pairedWith) && (
            <Link href="/dashboard" className="p-2 text-blue-700 underline">Clear</Link>
          )}
        </form>
        {'error' in filter ? (
          <p role="alert">{filter.error}</p>
        ) : (
          <Suspense fallback={<p role="status">Loading Stellar liquidity pool reserves…</p>}>
            <DashboardPools assets={filter.assets} />
          </Suspense>
        )}
        <TVLCard />
      </div>
    </main>
  );
}
