import { MessageCircle } from 'lucide-react';
import { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SessionContext } from '../lib/session.js';

/** From any screen to the chat, which then knows what the customer was looking at. */
export function AskAi() {
  const session = useContext(SessionContext);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!session?.config.aiEnabled || /^\/(admin|chat)(\/|$)/.test(pathname)) return null;
  return (
    <button type="button" className="ask-ai" onClick={() => navigate(`/chat?dan=${encodeURIComponent(pathname)}`)}>
      <MessageCircle size={18} aria-hidden="true" />
      AI chat
    </button>
  );
}
