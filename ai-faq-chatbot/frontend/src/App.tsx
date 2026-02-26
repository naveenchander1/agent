import { useState, useRef, useEffect, KeyboardEvent } from "react";
import "./App.css";

interface Message {
  role: "user" | "bot";
  content: string;
}

const WELCOME: Message = {
  role: "bot",
  content: "Hi! I'm the FAQ assistant. Ask me anything about our products, plans, or policies.",
};

export default function App() {
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage() {
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);

    try {
      const apiUrl = import.meta.env.VITE_API_URL || "";
      const res = await fetch(`${apiUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const data = await res.json();
      const reply: string =
        data.reply ?? data.message ?? "No response received.";

      setMessages((prev) => [...prev, { role: "bot", content: reply }]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setMessages((prev) => [
        ...prev,
        { role: "bot", content: `Error: ${message}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="chat-container">
      <header className="chat-header">
        <div className="header-icon">💬</div>
        <div>
          <h1>FAQ Assistant</h1>
          <span className="status-dot" />
          <span className="status-text">Online</span>
        </div>
      </header>

      <main className="messages-list">
        {messages.map((msg, i) => (
          <div key={i} className={`message-row ${msg.role}`}>
            {msg.role === "bot" && <div className="avatar">🤖</div>}
            <div className={`bubble ${msg.role}`}>
              {msg.content}
            </div>
            {msg.role === "user" && <div className="avatar user-avatar">👤</div>}
          </div>
        ))}

        {loading && (
          <div className="message-row bot">
            <div className="avatar">🤖</div>
            <div className="bubble bot typing-bubble">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      <footer className="input-bar">
        <textarea
          className="input-field"
          rows={1}
          placeholder="Ask a question… (Enter to send, Shift+Enter for newline)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={loading}
        />
        <button
          className="send-btn"
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          aria-label="Send message"
        >
          ➤
        </button>
      </footer>
    </div>
  );
}
