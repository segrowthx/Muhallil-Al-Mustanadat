import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";

/** S19 · Privacy notice (expanded). Draft wording — final copy requires owner approval (PRD §13). */
export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      title="How your files are handled"
      onClose={onClose}
      width={520}
      actions={
        <Button data-autofocus onClick={onClose}>
          Got it
        </Button>
      }
    >
      <ul className="flex list-disc flex-col gap-2 ps-5 marker:text-muted">
        <li>
          Your files and chats are private to this browser session. No account or sign-in is needed, and nobody else
          can see them.
        </li>
        <li>
          Files and chats are deleted when the session ends or after 24 hours of inactivity (proposed, pending owner
          approval).
        </li>
        <li>
          Document content is sent to the AI services the owner has chosen to answer your questions. Only the parts
          relevant to your question are sent.
        </li>
        <li>
          This app uses one secure session cookie. Clearing cookies or using a private window starts a new, empty
          session.
        </li>
      </ul>
      <p className="mt-3 text-caption text-muted">Draft wording: final privacy copy requires owner approval.</p>
    </Dialog>
  );
}
