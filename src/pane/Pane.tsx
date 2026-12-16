import { useId, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { drawerColor } from '@/shared/ui/drawer-colors';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import type { PaneMessages } from './messages';
import { summaryOf } from './vault-summary';

export interface PaneProps {
  liveIndex: Pick<LiveIndex, 'subscribe' | 'getSnapshot' | 'rebuild'>;
  messages: PaneMessages;
}

export function Pane({ liveIndex, messages }: PaneProps) {
  const { index, problem } = useSyncExternalStore(liveIndex.subscribe, liveIndex.getSnapshot);
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7.5 px-gutter pt-7 pb-16">
      {problem !== null && (
        <div role="alert" className="kraft flex flex-wrap items-center gap-4 border-t-6 border-t-stamp px-5 py-4">
          <p className="flex-[1_1_300px]">
            {index ? messages.outdated : messages.unreadable}
            <span className="block text-13 text-muted">{problem}</span>
          </p>
          <button type="button" className="btn" onClick={() => void liveIndex.rebuild()}>
            {messages.rebuildIndex}
          </button>
        </div>
      )}
      {index && <Summary index={index} messages={messages} />}
      {!index && problem === null && <p className="eyebrow">{messages.reading}</p>}
    </main>
  );
}

function Summary({ index, messages }: { index: FilledIndex; messages: PaneMessages }) {
  const { notes, drawers, recent } = useMemo(() => summaryOf(index), [index]);
  const drawerIds = drawers.map(({ id }) => id);
  return (
    <>
      <p className="stamp self-start px-3 pt-1.5 text-28">{messages.notes(notes)}</p>
      <div className="grid grid-cols-2 gap-7.5 max-md:grid-cols-1">
        <Card heading={messages.lastChanged}>
          {recent.map(({ path, title, drawer }) => (
            <Row key={path} color={drawerColor(drawerIds, drawer)}>
              {title}
            </Row>
          ))}
        </Card>
        <Card heading={messages.drawers}>
          {drawers.map(({ id, label, notes: held }) => (
            <Row key={id} color={drawerColor(drawerIds, id)}>
              {label}
              <span className="ml-auto pl-3 text-muted">{held}</span>
            </Row>
          ))}
        </Card>
      </div>
    </>
  );
}

function Card({ heading, children }: { heading: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="card min-w-0 px-5 py-4">
      <h2 id={headingId} className="eyebrow mb-3">
        {heading}
      </h2>
      <ul className="dotted-rows">{children}</ul>
    </section>
  );
}

function Row({ color, children }: { color: string; children: ReactNode }) {
  return (
    <li className="flex items-baseline py-2 font-grotesk text-16 font-bold">
      <span className="mr-3 size-2.5 flex-none" style={{ backgroundColor: color }} />
      {children}
    </li>
  );
}
