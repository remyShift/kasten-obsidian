import { CaptureDialog } from '@/features/capture/CaptureDialog';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { FileCard } from '../capture/card-filing';
import { PlainLink } from './PlainLink';

/** The dialog of a new card, which the command of Obsidian opens too. */
export interface CardDialog {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

export interface NewCardProps {
  cardDialog: CardDialog;
  fileCard: FileCard;
  followDialog: () => () => void;
}

/** "+ new card", as in the site's header. */
export function NewCard({ cardDialog: { isOpen, open, close }, fileCard, followDialog }: NewCardProps) {
  const { header } = useSharedMessages();
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg" onClick={open}>
        {header.newNote}
      </button>
      <CaptureDialog {...{ isOpen, followDialog }} onClose={close} Link={PlainLink} file={fileCard} />
    </>
  );
}
