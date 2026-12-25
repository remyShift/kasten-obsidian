import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import MarkdownEditor, { type MarkdownEditorProps } from '@/features/editor/MarkdownEditor';
import { PanelTextEditor } from '@/features/projects/PanelTextEditor';
import type { TextEditorProps } from '@/features/projects/panel-text';
import { usePanelTab } from './panel-tab';

/** The site's editor, over the CodeMirror of Obsidian (docs/adr/0026). */
export function PanelEditor(props: TextEditorProps) {
  return <PanelTextEditor {...props} Editor={EditorOfWindow} />;
}

/** Made anew in another window, with the text being typed. */
function EditorOfWindow(props: MarkdownEditorProps) {
  const { moves } = usePanelTab();
  return (
    <OwnRoot key={moves}>
      <MarkdownEditor {...props} />
    </OwnRoot>
  );
}

/**
 * A shadow root in the pane's. The editor asks its root for the selection and shares a stylesheet with it, and both stay
 * those of the window where they were first asked for: typed after a move, the letters went anywhere in the text.
 */
function OwnRoot({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  useLayoutEffect(() => {
    if (host.current) setRoot(host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' }));
  }, []);
  return <div ref={host}>{root && createPortal(children, root)}</div>;
}
