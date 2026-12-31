import { memo, useLayoutEffect, useRef, useState, type FormEvent } from 'react';

export interface ChatEntry {
  id: number;
  kind: 'message' | 'system' | 'correct' | 'close';
  author?: string;
  text: string;
}

interface ScribblChatProps {
  entries: ChatEntry[];
  placeholder: string;
  disabled: boolean;
  onSend: (text: string) => void;
}

// Distance from the bottom, in pixels, that still counts as reading the latest message.
const STICK_THRESHOLD = 60;

// Keeps its own input state so typing never re-renders the canvas or scoreboard.
export const ScribblChat = memo(function ScribblChat({ entries, placeholder, disabled, onSend }: ScribblChatProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  const [text, setText] = useState('');

  // Follow new messages, unless the player has scrolled up to read older ones.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stickRef.current) list.scrollTop = list.scrollHeight;
  }, [entries]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || disabled) return;
    stickRef.current = true;
    onSend(value);
    setText('');
  };

  return (
    <section className="scribbl-chat lb-mono" aria-label="Chat and guesses">
      <p className="scribbl-panel-title">CHAT</p>
      <div
        ref={listRef}
        className="scribbl-chat-list"
        role="log"
        aria-live="polite"
        onScroll={(event) => {
          const list = event.currentTarget;
          stickRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < STICK_THRESHOLD;
        }}
      >
        {entries.length === 0 && <p className="scribbl-chat-line is-system">No messages yet.</p>}
        {entries.map((entry) => (
          <p key={entry.id} className={`scribbl-chat-line is-${entry.kind}`}>
            {entry.author && <strong>{entry.author}: </strong>}
            {entry.text}
          </p>
        ))}
      </div>
      <form onSubmit={submit} className="scribbl-chat-form">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={80}
          autoComplete="off"
          disabled={disabled}
        />
        <button className="lb-btn-primary lb-btn-sm" type="submit" disabled={disabled || !text.trim()}>SEND</button>
      </form>
    </section>
  );
});
