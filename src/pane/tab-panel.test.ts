import { describe, expect, it, vi } from 'vitest';
import type { OpenPanel } from '@/features/projects/projects-host';
import { TabPanel } from './tab-panel';

const opened = (): OpenPanel => ({ save: vi.fn(() => true), close: vi.fn(() => true), unsaved: false });
const edited = (): OpenPanel => ({ ...opened(), unsaved: true });

describe('leaving the page of a tab', () => {
  it('asks nothing without a panel, or when all is saved', async () => {
    const ask = vi.fn(() => Promise.resolve(false));
    const panel = new TabPanel(ask);
    expect(await panel.mayLeave()).toBe(true);
    panel.follow(opened());
    expect(await panel.mayLeave()).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([true, false])('is what the user answers when changes would be lost: %s', async (answer) => {
    const panel = new TabPanel(() => Promise.resolve(answer));
    panel.follow(edited());
    expect(await panel.mayLeave()).toBe(answer);
  });

  it('asks nothing more once the panel is closed', async () => {
    const ask = vi.fn(() => Promise.resolve(false));
    const panel = new TabPanel(ask);
    const stop = panel.follow(edited());
    stop();
    expect(await panel.mayLeave()).toBe(true);
  });

  it('asks once at a time: a second way out, tried meanwhile, is not taken', async () => {
    let answer: (yes: boolean) => void = () => {};
    const ask = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const panel = new TabPanel(ask);
    panel.follow(edited());
    const first = panel.mayLeave();
    expect(await panel.mayLeave()).toBe(false);
    answer(true);
    expect(await first).toBe(true);
    expect(ask).toHaveBeenCalledOnce();
    void panel.mayLeave();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe('a key of the tab', () => {
  it('is for the panel open now, and for no one without it', () => {
    const panel = new TabPanel(() => Promise.resolve(true));
    expect([panel.save(), panel.close()]).toEqual([false, false]);
    const [before, now] = [edited(), opened()];
    const stopBefore = panel.follow(before);
    panel.follow(now);
    stopBefore();
    expect([panel.save(), panel.close()]).toEqual([true, true]);
    expect(before.save).not.toHaveBeenCalled();
    expect(now.close).toHaveBeenCalledOnce();
  });
});
