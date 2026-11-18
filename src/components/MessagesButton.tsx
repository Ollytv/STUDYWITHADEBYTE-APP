import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import { useMessagesUnread } from '../hooks/useMessagesUnread';
import './MessagesButton.css';

interface MessagesButtonProps {
  className?: string;
}

export default function MessagesButton({ className = '' }: MessagesButtonProps) {
  const navigate = useNavigate();
  const { total, hasUnread, peek } = useMessagesUnread();
  const [pop, setPop] = useState(false);
  const previousTotal = useRef(total);

  useEffect(() => {
    const increased = total > previousTotal.current;
    previousTotal.current = total;
    if (!increased) return;
    setPop(true);
    const timer = setTimeout(() => setPop(false), 900);
    return () => clearTimeout(timer);
  }, [total]);

  const openMessages = () => navigate(ROUTES.app.messages);

  return (
    <div className={`msg-fab-wrap ${className}`.trim()}>
      <button
        type="button"
        className={`msg-fab${hasUnread ? ' has-unread' : ''}${pop ? ' is-pop' : ''}`}
        onClick={openMessages}
        aria-label={hasUnread ? `Messages, ${total} new` : 'Messages'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            className="msg-bubble"
            d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
          />
          <g className="msg-dots">
            <circle cx="8.5" cy="10.5" r="1.1" />
            <circle cx="12" cy="10.5" r="1.1" />
            <circle cx="15.5" cy="10.5" r="1.1" />
          </g>
        </svg>
        {hasUnread && <span className="msg-dot" aria-hidden="true" />}
      </button>

      <div role="status" aria-live="polite">
        {peek && (
          <button type="button" className="msg-peek" onClick={openMessages}>
            <strong>{peek.title || 'New message'}</strong>
            <span>{peek.text || 'Tap to open'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
