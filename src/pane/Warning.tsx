import type { ReactNode } from 'react';

interface WarningProps {
  /** What the button does about it, and its name. */
  act: () => void;
  action: string;
  children: ReactNode;
}

/** What went wrong with what the page shows, above it. */
export function Warning({ act, action, children }: WarningProps) {
  return (
    <div className="mx-auto max-w-page px-gutter pt-7">
      <div role="alert" className="kraft flex flex-wrap items-center gap-4 border-t-6 border-t-stamp px-5 py-4">
        <div className="min-w-0 flex-[1_1_300px]">{children}</div>
        <button type="button" className="btn" onClick={act}>
          {action}
        </button>
      </div>
    </div>
  );
}
