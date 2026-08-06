(async function () {
  if (!requireAuth()) return;
  initAppShell('ai-coach.html', 'AI Finance Coach');

  const body = document.getElementById('page-body');
  body.innerHTML = `
    <div class="chat-wrapper">
      <div class="suggestion-chips" id="suggestion-chips">
        <button class="chip" data-prompt="Analyze my spending this month and tell me where I can cut back.">Analyze my spending</button>
        <button class="chip" data-prompt="Recommend a realistic monthly budget based on my income and expenses.">Recommend a budget</button>
        <button class="chip" data-prompt="Give me 3 practical tips to increase my savings rate.">Savings tips</button>
        <button class="chip" data-prompt="What does my financial health score mean and how can I improve it?">Explain my health score</button>
      </div>
      <div class="chat-messages" id="chat-messages">
        <div class="chat-msg ai">
          <div class="chat-avatar ai">AI</div>
          <div class="chat-bubble"><p>Hi! I'm your BudgetBuddy AI Finance Coach 👋 I can analyze your spending, suggest budgets, and answer money questions. What would you like to know?</p></div>
        </div>
      </div>
      <div class="chat-input-bar">
        <textarea id="chat-input" placeholder="Ask about your spending, savings, or budgeting..." rows="1"></textarea>
        <button class="btn btn-primary" id="send-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </button>
      </div>
    </div>
  `;

  const messagesEl = document.getElementById('chat-messages');
  const input = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  let history = [];
  let isStreaming = false;

  document.querySelectorAll('#suggestion-chips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.prompt;
      sendMessage();
    });
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  });
  sendBtn.addEventListener('click', sendMessage);

  function appendUserMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg user';
    div.innerHTML = `<div class="chat-avatar user">${(TokenStore.getUser()?.name || 'U').slice(0, 2).toUpperCase()}</div><div class="chat-bubble">${escapeHtml(text)}</div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendAIPlaceholder() {
    const div = document.createElement('div');
    div.className = 'chat-msg ai';
    div.innerHTML = `<div class="chat-avatar ai">AI</div><div class="chat-bubble"><span class="typing-dots"><span></span><span></span><span></span></span></div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div.querySelector('.chat-bubble');
  }

  // Very small markdown-ish formatter: bold **text**, line breaks, bullet points
  function formatAIText(raw) {
    let html = escapeHtml(raw)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^- (.+)$/gm, '• $1')
      .split('\n\n')
      .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
      .join('');
    return html || '<p></p>';
  }

  async function sendMessage() {
    const text = input.value.trim();
    if (!text || isStreaming) return;

    appendUserMessage(text);
    input.value = '';
    input.style.height = 'auto';
    isStreaming = true;
    sendBtn.disabled = true;

    const bubble = appendAIPlaceholder();
    let fullText = '';

    try {
      const token = TokenStore.get();
      const res = await fetch('https://ai-finance-coach-cdk3.onrender.com/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({ message: text, history }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'The AI Coach is unavailable right now.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split('\n\n');
        buffer = events.pop(); // keep incomplete chunk in buffer

        for (const evt of events) {
          const line = evt.replace(/^data:\s*/, '').trim();
          if (!line) continue;
          let payload;
          try { payload = JSON.parse(line); } catch { continue; }

          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.token) {
            fullText += payload.token;
            bubble.innerHTML = formatAIText(fullText);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          }
          if (payload.done) {
            // stream complete
          }
        }
      }

      if (!fullText) {
        bubble.innerHTML = '<p>Sorry, I could not generate a response. Please try again.</p>';
      }

      history.push({ role: 'user', content: text });
      history.push({ role: 'assistant', content: fullText });
    } catch (err) {
      bubble.innerHTML = `<p style="color:var(--danger);">${escapeHtml(err.message)}</p>`;
    } finally {
      isStreaming = false;
      sendBtn.disabled = false;
    }
  }
})();
