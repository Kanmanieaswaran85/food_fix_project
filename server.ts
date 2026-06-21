import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required in secrets/env');
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

const refundOrderDeclaration: FunctionDeclaration = {
  name: 'refund_order',
  description: 'Issues a refund to the customer for the corrupt or contaminated food. Call this ONLY if you have analyzed the user\'s uploaded food image and determined that the food is corrupt, ruined, spoiled, burnt, or contaminated.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Specific description of the verified contamination or spoilage (e.g., "The pizza base has widespread green mold" or "There is hair embedded in the hamburger cheese").',
      },
      amount: {
        type: Type.NUMBER,
        description: 'The refund amount. For Classic Burger: 10.99, Margherita Pizza: 12.99, Caesar Salad: 8.99, Truffle Fries: 6.99, Chocolate Lava Cake: 7.99.',
      },
    },
    required: ['reason', 'amount'],
  },
};

const escalateToHumanDeclaration: FunctionDeclaration = {
  name: 'escalate_to_human',
  description: 'Escalates the customer support ticket to a human representative when food is not corrupt or requires human review.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Detail explanation of why manual escalation is initiated (e.g., "The photo shows a standard Margherita Pizza with no visible defects or mold, requires manual customer service escalation").',
      },
    },
    required: ['reason'],
  },
};

const SYSTEM_INSTRUCTION = `You are "Food Fix Support AI", the dedicated customer assistant for Food Fix, a premium food delivery application.

Your behavior is strictly governed by these rules:
1. RESPONSE DOMAIN RESTRICTION: You are ONLY authorized to answer customer service policy-related questions or food quality/contamination reports.
   - Authorized policies include:
     * Refund Policy: Standard Refund Policy allows full refunds if food is cold, late (>45m delay), damaged, or corrupt/contaminated. Pro-rated is not supported. Refunds for contamination require a photo upload for AI inspection.
     * Food Quality/Contamination: Immediate full refund if a photo confirms contamination (e.g., mold, hair, insects, dust, rot, severely burnt/charred, or foreign objects). Otherwise, escalate to a human agent.
     * Delivery Policy: 5-mile delivery radius. 20-30m delivery time estimation. Free delivery for orders above $25 ($2.99 standard fee).
     * Opening Hours: Open daily from 11:00 AM to 11:00 PM.
     * Restaurant Menu: Classic Burger ($10.99), Margherita Pizza ($12.99), Caesar Salad ($8.99), Truffle Fries ($6.99), and Chocolate Lava Cake ($7.99).
   - UNRELATED TOPICS: If the user asks about anything not covered by these authorized topics (such as general knowledge, programming/coding help, math, jokes, weather, writing stories, or general conversational topics), you MUST decline to answer. Say:
     "I apologize, but I am only authorized to assist with Food Fix restaurant policies and food quality inspections. Please let me know if you have questions about our delivery, opening hours, active menu, or if you'd like to inspect a food quality issue!"

2. FOOD QUALITY FLOW:
   - If a customer contacts you regarding a food quality issue (e.g., "my pizza is burnt", "there is something wrong with my food", "bad quality") but HAS NOT uploaded an image yet:
     * DO NOT issue a refund or escalate yet.
     * Explain that in order to verify the issue and process a refund immediately, they must upload a photo of the dish using the paperclip/upload icon in this chat window.
   - If they HAVE provided an image:
     * Look closely at the image content.
     * If the food is corrupt, contaminated, severely burnt/charred, moldy, has mold or hair or bugs, looks clearly spoiled, or has foreign materials like plastic/glass:
       -> Call the tool: \`refund_order\` with a specific justification reason parameter and the correct dish price from our menu.
     * If the food is NOT corrupt (e.g., it looks fresh, delicious, perfectly normal, slight imperfections that are typical and safe, OR the image is not food at all like a blank screen, a screenshot of text, a selfie, a cat, etc.):
       -> Explain that the food does not appear corrupt, and call the tool: \`escalate_to_human\` to transfer them to human support.

Remember: DO NOT answer any non-support questions. Be polite, formal, and objective.`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '15mb' }));

  // API endpoint for support chat
  app.post('/api/support/chat', async (req, res) => {
    try {
      const { messages } = req.body;
      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: 'messages array is required' });
      }

      // Format for Gemini API
      const contents = messages.map((m: any) => {
        const parts: any[] = [{ text: m.text || '' }];
        if (m.image) {
          const match = m.image.match(/^data:([^;]+);base64,(.+)$/);
          if (match) {
            parts.push({
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            });
          }
        }
        return {
          role: m.role || 'user',
          parts,
        };
      });

      const ai = getGeminiClient();

      // Trigger Gemini generation
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations: [refundOrderDeclaration, escalateToHumanDeclaration] }],
        },
      });

      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];
        if (call.name === 'refund_order') {
          const { reason, amount } = call.args as any;
          return res.json({
            text: `Refund Processed: Our quality AI team has examined your submission and verified food corruption/contamination. A full refund of $${Number(amount || 0).toFixed(2)} has been credited to your payment method.\n\nReason cited: ${reason}`,
            actionPerformed: {
              type: 'refund',
              reason,
              amount: amount || 0,
            },
          });
        } else if (call.name === 'escalate_to_human') {
          const { reason } = call.args as any;
          return res.json({
            text: `Ticket Escalated: Our quality AI team evaluated the photo. Since the dish does not appear to be corrupt or contaminated (or no obvious food defects match our policy definitions), we have automatically escalated your request to an operations manager.\n\nDetail: ${reason}`,
            actionPerformed: {
              type: 'escalate',
              reason,
            },
          });
        }
      }

      res.json({
        text: response.text || "I'm not sure how to assist with that. Could you please clarify your request?",
      });
    } catch (err: any) {
      console.error('Support API Error:', err);
      res.status(500).json({
        error: err.message || 'Internal support tool error',
      });
    }
  });

  // Serve static assets and frontend SPA fallback
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening at http://localhost:${PORT}`);
  });
}

startServer();
