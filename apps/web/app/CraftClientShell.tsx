'use client';

import dynamic from 'next/dynamic';

const CraftApp = dynamic(() => import('../src/App'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-[#101217] text-[#F1EEE6] flex items-center justify-center font-mono text-xs uppercase tracking-[0.18em]">
      Booting CRAFT 99 Bellum Universe…
    </div>
  ),
});

export function CraftClientShell() {
  return <CraftApp />;
}
