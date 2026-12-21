'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

export interface Question {
  title: string;
  message: string;
  // What the button that goes ahead says: "Delete", "Remove".
  action: string;
}

const ConfirmContext = createContext<(question: Question) => Promise<boolean>>(
  () => Promise.resolve(false),
);
// Asks before something is removed: `if (!(await ask({ ... }))) return;`
export const useConfirm = () => useContext(ConfirmContext);

// The app's own "are you sure", in place of the browser's box. A native
// <dialog> keeps the keyboard inside it and sits above any open window.
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question>();
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<(yes: boolean) => void>(undefined);

  const ask = useCallback((next: Question) => {
    setQuestion(next);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
    });
  }, []);
  const close = (yes: boolean) => {
    answer.current?.(yes);
    answer.current = undefined;
    setQuestion(undefined);
  };

  useEffect(() => {
    if (question && !dialog.current?.open) dialog.current?.showModal();
  }, [question]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {question && (
        <dialog
          ref={dialog}
          aria-labelledby="confirm-title"
          aria-describedby="confirm-message"
          className="card rise text-ink m-auto w-[min(24rem,calc(100vw-2rem))] p-6 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
          // Escape answers this box only, not a window open underneath.
          onKeyDown={(event) => event.stopPropagation()}
          onCancel={(event) => {
            event.preventDefault();
            close(false);
          }}
          onClick={(event) => event.target === event.currentTarget && close(false)}
        >
          <h2 id="confirm-title" className="font-serif text-2xl">{question.title}</h2>
          <p id="confirm-message" className="text-muted mt-2 text-sm">{question.message}</p>
          <div className="mt-6 flex justify-end gap-2">
            {/* Focus starts here, so a stray Enter does nothing harmful. */}
            <button type="button" autoFocus className="btn-outline" onClick={() => close(false)}>
              Cancel
            </button>
            <button type="button" className="btn !bg-red-800 !text-white" onClick={() => close(true)}>
              {question.action}
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext.Provider>
  );
}
