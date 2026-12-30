import { LoaderCircle } from 'lucide-react';

// what a page shows while it waits for data
export function Loading({ title }: { title: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <LoaderCircle size={28} strokeWidth={2.4} className="animate-spin text-peachDark" />
      <p className="text-sm font-bold text-textMuted">{title}</p>
    </div>
  );
}
