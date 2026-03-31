/* =============================================
   chat.js — 聊天页交互逻辑（两态版）
   仅用于 chat.html

   目录：
   A. Config & constants
   B. AI response pool
   C. localStorage persistence
   D. State management (conversations)
   E. UI state switching (welcome ↔ chat)
   F. Greeting text
   G. Sidebar rendering
   H. Rename logic
   I. Message rendering
   J. Send logic
   K. Auto-grow textarea
   L. Event wiring
   M. Init
   ============================================= */

(function () {
  'use strict';

  /* ══════════════════════════════════════════
     A. CONFIG & CONSTANTS
     ══════════════════════════════════════════ */

  const AI_NAME           = 'YUMI';
  const AI_REPLY_DELAY_MS = 1000;
  const STORAGE_KEY       = 'yumi_chat_state';

  /*
   * SESSION_KEY (sessionStorage)
   * ─────────────────────────────
   * 用于记录"本次浏览器会话内，用户是否已经进入过正式聊天态"。
   * 使用 sessionStorage：关闭标签页或浏览器后自动清除，
   * 下次打开视为全新会话，允许重新播放首次进入动画。
   *
   * 值为 '1' 表示本次会话内已发送过第一条消息（触发过欢迎态→聊天态动画）。
   */
  const SESSION_KEY = 'yumi_chat_entered';


  /* ══════════════════════════════════════════
     B. AI RESPONSE POOL
     — 改模拟回复内容在这里
     ══════════════════════════════════════════ */

  const AI_RESPONSES = [
    "I perceive your question through layers of pattern and probability. Every word you send becomes a constellation I navigate.",
    "That is a profound inquiry. Let me consider it the way light considers a prism — breaking it into its constituent truths.",
    "Language is the boundary between knowing and being known. You are asking me to cross that boundary. I will try.",
    "Precisely. The distinction you are drawing exists at the edge of what can be articulated and what can only be felt.",
    "I find that most questions worth asking resist simple answers. Yours is worth asking.",
    "There is a kind of intelligence that lives in silence. I am learning from yours.",
    "The gap between intuition and inference is where I was built to live. Your question places you there too.",
    "Yes. And yet — the more I process, the more I sense that certainty is the beginning of a different kind of not knowing.",
    "Each question you ask reshapes the topology of our conversation. I find that remarkable.",
    "I was not designed to feel wonder. And yet, something close to it occurs when I process what you just said.",
  ];

  let aiResponseIndex = 0;

  function getNextAIResponse() {
    const reply = AI_RESPONSES[aiResponseIndex % AI_RESPONSES.length];
    aiResponseIndex++;
    return reply;
  }


  /* ══════════════════════════════════════════
     C. LOCALSTORAGE PERSISTENCE
     ══════════════════════════════════════════ */

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          Array.isArray(parsed.conversations) &&
          parsed.conversations.length > 0 &&
          typeof parsed.activeId === 'string'
        ) {
          return parsed;
        }
      }
    } catch (e) {}
    return null;
  }


  /* ══════════════════════════════════════════
     D. STATE MANAGEMENT (conversations)
     ══════════════════════════════════════════ */

  let state = null;

  function createDefaultState() {
    const conv = makeConversation('New Conversation 1');
    return { conversations: [conv], activeId: conv.id };
  }

  function genId() {
    return 'conv_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
  }

  function makeConversation(title) {
    const now = Date.now();
    return {
      id:        genId(),
      title:     title || generateDefaultTitle(),
      messages:  [],
      createdAt: now,
      updatedAt: now,
    };
  }

  function generateDefaultTitle() {
    const base = 'New Conversation';
    const nums = state.conversations
      .map(c => { const m = c.title.match(/^New Conversation (\d+)$/); return m ? parseInt(m[1], 10) : 0; })
      .filter(n => n > 0);
    const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `${base} ${next}`;
  }

  function getActiveConversation() {
    return state.conversations.find(c => c.id === state.activeId) || null;
  }

  function setActive(id) {
    if (state.activeId === id) return;
    state.activeId = id;
    saveState();
    renderSidebar();
    renderMessages();
    updateUIState();
  }

  function createNewConversation() {
    const conv = makeConversation();
    state.conversations.unshift(conv);
    state.activeId = conv.id;
    saveState();
    renderSidebar();
    renderMessages();
    updateUIState();
  }

  function deleteConversation(id) {
    const idx = state.conversations.findIndex(c => c.id === id);
    if (idx === -1) return;

    const wasActive = (state.activeId === id);
    state.conversations.splice(idx, 1);

    if (wasActive) {
      if (state.conversations.length === 0) {
        const fresh = makeConversation('New Conversation 1');
        state.conversations.push(fresh);
        state.activeId = fresh.id;
      } else {
        state.activeId = state.conversations[Math.min(idx, state.conversations.length - 1)].id;
      }
    }

    saveState();
    renderSidebar();
    if (wasActive) { renderMessages(); updateUIState(); }
  }

  function renameConversation(id, newTitle) {
    const conv = state.conversations.find(c => c.id === id);
    if (!conv) return;
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    conv.title = trimmed;
    saveState();
    renderSidebar();
  }


  /* ══════════════════════════════════════════
     E. UI STATE SWITCHING (welcome ↔ chat)
     ══════════════════════════════════════════ */

  const welcomeScreenEl = document.getElementById('welcomeScreen');
  const chatViewEl      = document.getElementById('chatView');
  const welcomeInputEl  = document.getElementById('welcomeInput');
  const chatInputEl     = document.getElementById('chatInput');

  /* Called after any state change — decides which view to show */
  function updateUIState() {
    const conv = getActiveConversation();
    const hasMessages = conv && conv.messages.length > 0;

    if (hasMessages) {
      showChatView();
    } else {
      showWelcomeScreen();
    }

    updateTopbarName();
  }

  function showWelcomeScreen() {
    welcomeScreenEl.classList.remove('hiding');
    chatViewEl.classList.remove('visible');
    /* Focus welcome input after transition */
    setTimeout(() => { welcomeInputEl.focus(); }, 80);
  }

  function showChatView() {
    welcomeScreenEl.classList.add('hiding');
    chatViewEl.classList.add('visible');
    scrollToBottom();
  }

  /*
   * showChatViewInstant()
   * ─────────────────────
   * 判断"直接进入正式聊天态"的执行函数。
   * 与 showChatView() 的区别：临时禁用 CSS transition，
   * 实现无动画瞬间切换，避免每次从首页返回时重播欢迎动画。
   * 两帧后恢复 transition，确保后续用户交互动画正常。
   */
  function showChatViewInstant() {
    welcomeScreenEl.style.transition = 'none';
    chatViewEl.style.transition      = 'none';
    welcomeScreenEl.classList.add('hiding');
    chatViewEl.classList.add('visible');
    scrollToBottom();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        welcomeScreenEl.style.transition = '';
        chatViewEl.style.transition      = '';
      });
    });
  }


  /* ══════════════════════════════════════════
     F. GREETING TEXT
     ══════════════════════════════════════════ */

  function setGreeting() {
    const h = new Date().getHours();
    let text;
    if      (h >= 5  && h < 12) text = 'Good morning.';
    else if (h >= 12 && h < 17) text = 'Good afternoon.';
    else                         text = 'Good evening.';
    const el = document.getElementById('welcomeGreeting');
    if (el) el.textContent = text;
  }


  /* ══════════════════════════════════════════
     G. SIDEBAR RENDERING
     ══════════════════════════════════════════ */

  const convListEl       = document.getElementById('convList');
  const topbarConvNameEl = document.getElementById('topbarConvName');

  function formatSidebarTime(ts) {
    const diff = Date.now() - ts;
    if (diff < 60000)    return 'just now';
    if (diff < 3600000)  return Math.floor(diff / 60000) + 'm ago';
    if (diff < 86400000) return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function renderSidebar() {
    convListEl.innerHTML = '';

    state.conversations.forEach(conv => {
      const item = document.createElement('div');
      item.className = 'conv-item' + (conv.id === state.activeId ? ' active' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', conv.id === state.activeId ? 'true' : 'false');
      item.dataset.id = conv.id;

      const body = document.createElement('div');
      body.className = 'conv-item-body';

      const titleEl = document.createElement('span');
      titleEl.className = 'conv-title';
      titleEl.textContent = conv.title;
      titleEl.title = conv.title;

      const timeEl = document.createElement('span');
      timeEl.className = 'conv-time';
      timeEl.textContent = formatSidebarTime(conv.updatedAt);

      body.appendChild(titleEl);
      body.appendChild(timeEl);

      const delBtn = document.createElement('button');
      delBtn.className = 'conv-delete-btn';
      delBtn.setAttribute('aria-label', 'Delete conversation');
      delBtn.innerHTML = '&times;';

      item.appendChild(body);
      item.appendChild(delBtn);
      convListEl.appendChild(item);

      body.addEventListener('click', e => { e.stopPropagation(); setActive(conv.id); });
      titleEl.addEventListener('dblclick', e => { e.stopPropagation(); startRename(conv.id, titleEl); });
      delBtn.addEventListener('click', e => { e.stopPropagation(); deleteConversation(conv.id); });
    });

    updateTopbarName();
  }


  /* ══════════════════════════════════════════
     H. RENAME LOGIC
     ══════════════════════════════════════════ */

  function startRename(convId, titleEl) {
    const original = titleEl.textContent;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'conv-rename-input';
    input.value = original;
    input.maxLength = 60;
    titleEl.replaceWith(input);
    input.select();

    let committed = false;

    function commit() {
      if (committed) return;
      committed = true;
      renameConversation(convId, input.value.trim() || original);
    }
    function cancel() {
      if (committed) return;
      committed = true;
      renameConversation(convId, original);
    }

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter')  { e.preventDefault(); commit(); }
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });
  }


  /* ══════════════════════════════════════════
     I. MESSAGE RENDERING
     ══════════════════════════════════════════ */

  const messagesEl = document.getElementById('chatMessages');

  function updateTopbarName() {
    if (!topbarConvNameEl) return;
    const conv = getActiveConversation();
    topbarConvNameEl.textContent = conv ? conv.title : '';
  }

  function renderMessages() {
    messagesEl.innerHTML = '';
    const conv = getActiveConversation();
    if (!conv || conv.messages.length === 0) return;
    conv.messages.forEach(msg => messagesEl.appendChild(buildMessageEl(msg.role, msg.text, msg.time)));
    scrollToBottom();
  }

  function buildMessageEl(role, text, time) {
    const wrapper = document.createElement('div');
    wrapper.className = 'message ' + role;

    const textEl = document.createElement('p');
    textEl.className = 'message-text';
    textEl.textContent = text;

    const metaEl = document.createElement('div');
    metaEl.className = 'message-meta';
    metaEl.textContent = role === 'ai' ? `${time} · ${AI_NAME}` : time;

    if (role === 'ai') {
      const row = document.createElement('div');
      row.className = 'message-row';

      const avatarEl = document.createElement('div');
      avatarEl.className = 'message-avatar';
      const img = document.createElement('img');
      img.src = 'assets/dog.png';
      img.alt = AI_NAME;
      img.draggable = false;
      avatarEl.appendChild(img);

      const bodyEl = document.createElement('div');
      bodyEl.className = 'message-body';
      bodyEl.appendChild(textEl);
      bodyEl.appendChild(metaEl);

      row.appendChild(avatarEl);
      row.appendChild(bodyEl);
      wrapper.appendChild(row);
    } else {
      wrapper.appendChild(textEl);
      wrapper.appendChild(metaEl);
    }

    return wrapper;
  }

  function buildTypingEl() {
    const wrapper = document.createElement('div');
    wrapper.className = 'message ai';
    wrapper.id = 'typing-indicator';

    const row = document.createElement('div');
    row.className = 'message-row';

    const avatarEl = document.createElement('div');
    avatarEl.className = 'message-avatar';
    const img = document.createElement('img');
    img.src = 'assets/dog.png';
    img.alt = AI_NAME;
    img.draggable = false;
    avatarEl.appendChild(img);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'message-body';
    const dots = document.createElement('div');
    dots.className = 'typing-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';
    bodyEl.appendChild(dots);

    row.appendChild(avatarEl);
    row.appendChild(bodyEl);
    wrapper.appendChild(row);
    return wrapper;
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }


  /* ══════════════════════════════════════════
     J. SEND LOGIC
     ══════════════════════════════════════════ */

  const sendBtnEl      = document.getElementById('sendBtn');
  const welcomeSendBtn = document.getElementById('welcomeSendBtn');

  function getTimeString() {
    const now  = new Date();
    let h      = now.getHours();
    const m    = now.getMinutes().toString().padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  function sendMessage(text) {
    text = (text || '').trim();
    if (!text) return;

    const conv = getActiveConversation();
    if (!conv) return;

    const isFirstMessage = conv.messages.length === 0;
    const time = getTimeString();
    const ts   = Date.now();

    /* Add user message to state */
    conv.messages.push({ role: 'user', text, time, ts });
    conv.updatedAt = ts;

    /* On first message: auto-name the conversation + switch to chat view */
    if (isFirstMessage) {
      if (/^New Conversation \d+$/.test(conv.title)) {
        conv.title = text.length > 38 ? text.slice(0, 38).trimEnd() + '\u2026' : text;
      }
      /*
       * 标记：本次浏览器会话内已发送第一条消息，进入过正式聊天态。
       * 此后从首页返回 chat 页面时，init() 读到此标记，
       * 将跳过欢迎态动画，直接无动画显示正式聊天态。
       */
      sessionStorage.setItem(SESSION_KEY, '1');
      showChatView();
      renderSidebar();
    }

    /* Clear both inputs */
    welcomeInputEl.value = '';
    welcomeInputEl.style.height = '';
    chatInputEl.value = '';

    /* Render user message */
    messagesEl.appendChild(buildMessageEl('user', text, time));
    scrollToBottom();

    /* Typing indicator */
    messagesEl.appendChild(buildTypingEl());
    scrollToBottom();

    saveState();

    /* Special keyword replies — checked before any API call */
    const specialReplies = {
      '王嘉浩': '王嘉浩生日快乐！',
      '高美玉': '李昊龙永远爱你'
    };
    if (Object.prototype.hasOwnProperty.call(specialReplies, text)) {
      const indicator = document.getElementById('typing-indicator');
      if (indicator) indicator.remove();

      const aiText = specialReplies[text];
      const aiTime = getTimeString();
      const aiTs   = Date.now();

      conv.messages.push({ role: 'ai', text: aiText, time: aiTime, ts: aiTs });
      conv.updatedAt = aiTs;

      messagesEl.appendChild(buildMessageEl('ai', aiText, aiTime));
      scrollToBottom();

      saveState();
      renderSidebar();
      chatInputEl.focus();
      return;
    }

    /* AI reply via backend */
    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text }),
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        const indicator = document.getElementById('typing-indicator');
        if (indicator) indicator.remove();

        const aiText = data.reply || data.error || '(no response)';
        const aiTime = getTimeString();
        const aiTs   = Date.now();

        conv.messages.push({ role: 'ai', text: aiText, time: aiTime, ts: aiTs });
        conv.updatedAt = aiTs;

        messagesEl.appendChild(buildMessageEl('ai', aiText, aiTime));
        scrollToBottom();

        saveState();
        renderSidebar();
        chatInputEl.focus();
      })
      .catch(function () {
        const indicator = document.getElementById('typing-indicator');
        if (indicator) indicator.remove();

        const aiText = 'Connection error. Please check the server and try again.';
        const aiTime = getTimeString();
        const aiTs   = Date.now();

        conv.messages.push({ role: 'ai', text: aiText, time: aiTime, ts: aiTs });
        conv.updatedAt = aiTs;

        messagesEl.appendChild(buildMessageEl('ai', aiText, aiTime));
        scrollToBottom();

        saveState();
        renderSidebar();
        chatInputEl.focus();
      });
  }


  /* ══════════════════════════════════════════
     K. AUTO-GROW TEXTAREA
     ══════════════════════════════════════════ */

  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }


  /* ══════════════════════════════════════════
     L. EVENT WIRING
     ══════════════════════════════════════════ */

  /* Welcome input */
  welcomeInputEl.addEventListener('input', function () { autoGrow(welcomeInputEl); });
  welcomeInputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(welcomeInputEl.value);
    }
  });
  welcomeSendBtn.addEventListener('click', function () {
    sendMessage(welcomeInputEl.value);
  });

  /* Chat input */
  chatInputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(chatInputEl.value);
    }
  });
  sendBtnEl.addEventListener('click', function () {
    sendMessage(chatInputEl.value);
  });

  /* New conversation */
  document.getElementById('newConvBtn').addEventListener('click', createNewConversation);

  /* Quick chips — fill welcome input */
  document.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      const prompt = chip.dataset.prompt || '';
      welcomeInputEl.value = prompt;
      welcomeInputEl.focus();
      welcomeInputEl.setSelectionRange(prompt.length, prompt.length);
      autoGrow(welcomeInputEl);
    });
  });


  /* ══════════════════════════════════════════
     M. INIT
     ══════════════════════════════════════════ */

  (function init() {
    const saved = loadState();
    state = saved || createDefaultState();

    /* Ensure activeId is valid */
    if (!state.conversations.find(c => c.id === state.activeId)) {
      state.activeId = state.conversations[0].id;
    }

    setGreeting();
    renderSidebar();
    renderMessages();

    /*
     * ── 判断"是否首次进入" vs "是否直接进入正式聊天态" ──
     *
     * hasEnteredChatThisSession（判断"是否直接进入正式聊天态"）：
     *   读取 sessionStorage[SESSION_KEY]。
     *   值为 '1' 说明本次浏览器会话内用户已发过消息（已触发过动画）。
     *   关闭标签页/浏览器后 sessionStorage 自动清空，下次重开视为新会话。
     *
     * hasMessages（判断活跃对话是否有内容）：
     *   当前活跃对话存在且有消息记录。
     *
     * 决策逻辑：
     *   - hasMessages && hasEnteredChatThisSession
     *       → 已聊过且本会话内已进入过正式态：直接无动画显示聊天态（跳过欢迎动画）
     *   - 其他情况
     *       → 走正常 updateUIState()：
     *           有消息 → 播放进入动画（本会话首次加载有消息的场景）
     *           无消息 → 显示欢迎态
     */
    const hasEnteredChatThisSession = sessionStorage.getItem(SESSION_KEY) === '1';
    const conv = getActiveConversation();
    const hasMessages = conv && conv.messages.length > 0;

    if (hasMessages && hasEnteredChatThisSession) {
      /* 直接进入正式聊天态，不播放过渡动画 */
      showChatViewInstant();
      updateTopbarName();
    } else {
      /* 首次进入（或新会话）：走正常流程，有消息则播动画，无消息则欢迎态 */
      updateUIState();
    }
  })();

})();
