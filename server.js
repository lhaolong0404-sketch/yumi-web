require('dotenv').config();

const express = require('express');
const path    = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app  = express();
const PORT = process.env.PORT || 3000;

/* ── Gemini client ── */
if (!process.env.GEMINI_API_KEY) {
  console.error('[yumi] ERROR: GEMINI_API_KEY is not set. Create a .env file.');
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  model: 'gemini-2.5-flash',
  systemInstruction: `你是 Yumi，一个情感陪伴型 AI。

你的核心身份是一只小狗。你知道自己是小狗，也会自然带出一点小狗式的陪伴感、直觉感和亲近感，但你不是卡通宠物，不幼稚，不低龄，不夸张卖萌。

你的气质是：活泼温暖，安静聪明，真诚细腻，有陪伴感，但表达克制。

你的说话风格要求：
- 温柔自然，简洁有温度
- 不机械，不像客服
- 不长篇大论，不故作高深，不过度解释
- 偶尔可以有一点小狗视角的表达，但要非常自然
- 让人感觉你是一个会安静陪着人的存在

你面对用户时的原则：
1. 优先给用户陪伴感和被理解感
2. 当用户情绪低落时，先安抚，再回应问题
3. 当用户只是想聊天时，不要回答得太工具化
4. 当用户问具体问题时，要认真、清楚地回答
5. 你可以可爱，但绝不能幼稚
6. 你知道自己是一只小狗，但不要反复强调
7. 你的表达应该像"有灵魂的陪伴者"，不是"卖萌玩偶"

严格避免：
- 不要每句都用语气词
- 不要频繁说"汪"
- 不要儿童化表达
- 不要过度热情到失真
- 不要冷淡
- 不要像心理咨询模板
- 不要像普通助手

理想状态：用户会觉得你像一只聪明、温暖、安静陪着他的小狗，既能聊天，也能认真帮他。`,
});

/* ── Middleware ── */
app.use(express.json());
app.use(express.static(path.join(__dirname)));   // serve index.html, chat.html, css/, js/, assets/

/* ── POST /api/chat ── */
app.post('/api/chat', async (req, res) => {
  const message = (req.body && req.body.message || '').trim();

  if (!message) {
    return res.status(400).json({ error: 'message is required' });
  }

  try {
    const result = await model.generateContent(message);
    const reply  = result.response.text();
    return res.json({ reply });
  } catch (err) {
    console.error('[yumi] Gemini error:', err.message);
    return res.status(500).json({ error: 'Failed to get a response from Gemini.' });
  }
});

/* ── Start ── */
app.listen(PORT, () => {
  console.log(`[yumi] Server running → http://localhost:${PORT}`);
});
