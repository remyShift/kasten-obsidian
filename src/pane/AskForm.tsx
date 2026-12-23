import { createContext, useContext, type SubmitEvent } from 'react';
import type { AskFormProps } from '@/features/desk/AskCard';
import { questionOn, type Page } from './pages';

/** `AskCard` gives its form no more than a class and what it holds: the way to the page reaches it from the pane. */
export const AskContext = createContext<(page: Page, event: null) => void>(() => {});

/** Takes the question to the archivist's page, where it is asked. */
export function AskForm(props: AskFormProps) {
  const openPage = useContext(AskContext);
  const send = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = new FormData(event.currentTarget).get('q');
    if (typeof question === 'string') openPage(questionOn(question.trim()), null);
  };
  return <form {...props} onSubmit={send} />;
}
