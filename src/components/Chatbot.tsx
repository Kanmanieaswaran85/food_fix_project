import React, { useState, useRef, ChangeEvent } from 'react';
import { MessageCircle, X, Send, Paperclip, Loader2, CheckCircle, AlertTriangle, ShieldCheck, Flame } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Pre-defined base64 SVGs to simulate food quality uploads without needing user filesystem files
const BURNT_CORRUPT_PIZZA_SVG = `data:image/svg+xml;base64,` + btoa(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <rect width="100%" height="100%" fill="#1a1a1a"/>
  <circle cx="60" cy="60" r="50" fill="#3a2312" stroke="#111" stroke-width="4" />
  <circle cx="60" cy="60" r="42" fill="#521f1f" />
  <!-- Charred black spots -->
  <circle cx="45" cy="45" r="10" fill="#000000" opacity="0.9"/>
  <circle cx="75" cy="50" r="12" fill="#000000" opacity="0.9"/>
  <circle cx="55" cy="75" r="9" fill="#000000" opacity="0.9"/>
  <!-- Green mold patches -->
  <circle cx="35" cy="65" r="7" fill="#4d5f3a" opacity="0.85"/>
  <circle cx="70" cy="70" r="6" fill="#677c51" opacity="0.85"/>
  <circle cx="60" cy="35" r="5" fill="#4d5f3a" opacity="0.85"/>
  <text x="60" y="105" font-family="system-ui, sans-serif" font-size="8" fill="#ff4d4d" font-weight="900" text-anchor="middle" letter-spacing="1">MOLD &amp; CHARRED</text>
</svg>
`);

const FRESH_HEALTHY_BURGER_SVG = `data:image/svg+xml;base64,` + btoa(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <rect width="100%" height="100%" fill="#fcfcfc"/>
  <!-- Top Bun -->
  <path d="M 25,50 A 35,28 0 0,1 95,50 Z" fill="#dd9040" stroke="#b06c28" stroke-width="2" />
  <!-- Cheese -->
  <path d="M 22,50 L 98,50 L 88,58 L 75,50 L 45,62 L 32,50 Z" fill="#ffd13b" />
  <!-- Meat Patty -->
  <rect x="22" y="58" width="76" height="12" rx="4" fill="#5c381c" />
  <!-- Lettuce -->
  <path d="M 20,44 Q 30,38 40,44 Q 50,38 60,44 Q 70,38 80,44 Q 90,38 100,44" fill="#4caf50" stroke="#3b873e" stroke-width="2" />
  <!-- Bottom Bun -->
  <rect x="26" y="70" width="68" height="12" rx="4" fill="#dd9040" stroke="#b06c28" stroke-width="2" />
  <text x="60" y="105" font-family="system-ui, sans-serif" font-size="8" fill="#1b5e20" font-weight="900" text-anchor="middle" letter-spacing="1">FRESH &amp; DELICIOUS</text>
</svg>
`);

interface Message {
  role: 'user' | 'model';
  text: string;
  image?: string;
  actionPerformed?: {
    type: 'refund' | 'escalate';
    reason: string;
    amount?: number;
  };
}

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'model',
      text: "Hello! Welcome to Food Fix Support. I am authorized to assist you with restaurant policies, delivery details, our menu, or inspecting food quality concerns for refunds. How can I help you today?",
    },
  ]);

  const handleSend = async (customText?: string, customImage?: string) => {
    const textToSend = customText !== undefined ? customText : messageText;
    const imageToSend = customImage !== undefined ? customImage : draftImage;

    if (!textToSend.trim() && !imageToSend) return;

    // Add user message to history
    const userMsg: Message = {
      role: 'user',
      text: textToSend,
      image: imageToSend || undefined,
    };

    setMessages((prev) => [...prev, userMsg]);
    setMessageText('');
    setDraftImage(null);
    setIsLoading(true);

    try {
      const historyToSend = [...messages, userMsg].map((msg) => ({
        role: msg.role === 'model' ? 'model' : 'user',
        text: msg.text,
        image: msg.image,
      }));

      const response = await fetch('/api/support/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages: historyToSend }),
      });

      if (!response.ok) {
        throw new Error('Support service is currently unreachable.');
      }

      const data = await response.json();

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: data.text,
          actionPerformed: data.actionPerformed,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: `⚠️ Support Error: ${err.message || 'Unable to contact support AI. Please verify your internet connection or try again later.'}`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setDraftImage(reader.result as string);
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // Reset input selection
  };

  const triggerPresetMessage = (text: string, imageUrl?: string) => {
    handleSend(text, imageUrl);
  };

  return (
    <>
      {/* Absolute floating bubble button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-8 right-8 p-5 bg-orange-600 text-white rounded-full shadow-lg shadow-orange-500/30 z-50 hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
        id="chatbot-trigger"
      >
        <MessageCircle size={28} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="fixed inset-4 sm:bottom-28 sm:right-8 sm:inset-auto sm:w-[400px] sm:h-[550px] bg-white shadow-2xl rounded-3xl border border-zinc-100 z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-5 border-b border-zinc-100 flex justify-between items-center bg-zinc-900 text-white">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
                <div>
                  <h3 className="font-black text-sm tracking-wide">Food Fix Support AI</h3>
                  <p className="text-[10px] text-zinc-400 font-mono">Restaurant &amp; Quality Inspector</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="opacity-60 hover:opacity-100 transition-opacity p-1 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Message Body Container */}
            <div className="flex-1 p-5 overflow-y-auto space-y-4 bg-zinc-50 flex flex-col">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col max-w-[85%] ${
                    msg.role === 'model' ? 'self-start' : 'self-end items-end'
                  }`}
                >
                  {/* Image render inside message bubble if sent */}
                  {msg.image && (
                    <div className="mb-1 rounded-2xl overflow-hidden border border-zinc-200 shadow-sm max-w-[150px] bg-white">
                      <img src={msg.image} alt="User submission" className="w-full h-auto object-cover" />
                    </div>
                  )}

                  {/* Message bubble */}
                  <div
                    className={`p-4 rounded-3xl text-sm leading-relaxed ${
                      msg.role === 'model'
                        ? 'bg-white text-zinc-800 rounded-tl-none border border-zinc-100 shadow-sm'
                        : 'bg-orange-600 text-white rounded-tr-none shadow-sm'
                    }`}
                  >
                    {msg.text}

                    {/* Action Completed Render Cards */}
                    {msg.actionPerformed && (
                      <div className="mt-3 pt-3 border-t border-zinc-100">
                        {msg.actionPerformed.type === 'refund' ? (
                          <div className="bg-green-50 border border-green-200 rounded-2xl p-3 text-green-900 flex items-start gap-2.5">
                            <ShieldCheck className="text-green-600 shrink-0 mt-0.5" size={18} />
                            <div>
                              <p className="font-bold text-xs">AI Quality Refund Approved</p>
                              <p className="text-[10px] mt-0.5 text-green-800">
                                Refund Value: <span className="font-bold font-mono">${msg.actionPerformed.amount?.toFixed(2)}</span>
                              </p>
                              <p className="text-[9px] text-green-700/85 italic leading-tight mt-1">
                                "{msg.actionPerformed.reason}"
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-amber-900 flex items-start gap-2.5">
                            <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                            <div>
                              <p className="font-bold text-xs">Escalated to Operations Team</p>
                              <p className="text-[11px] mt-0.5 text-amber-800 font-medium">
                                Food assessed as healthy/non-corrupt. Review transferred.
                              </p>
                              <p className="text-[9px] text-amber-700 italic leading-tight mt-1">
                                Ref: "{msg.actionPerformed.reason}"
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Bot thinking placeholder loader */}
              {isLoading && (
                <div className="self-start max-w-[80%] flex items-center gap-2 text-zinc-500 bg-white border border-zinc-100 rounded-2xl px-4 py-3 text-xs shadow-sm">
                  <Loader2 className="animate-spin text-orange-600" size={14} />
                  <span>AI Agent is analyzing submission...</span>
                </div>
              )}
            </div>

            {/* Quick Action Suggestion presets for easy inspection */}
            <div className="p-3 bg-zinc-100 border-t border-zinc-200/60 overflow-x-auto flex gap-2 scrollbar-none shrink-0">
              <button
                onClick={() => triggerPresetMessage("What are your opening hours and refund policy?")}
                className="text-[10px] font-bold bg-white text-zinc-700 hover:text-orange-600 hover:border-orange-200 border border-zinc-200 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                ⏰ Support Rules &amp; Hours
              </button>
              <button
                onClick={() => triggerPresetMessage("I have a serious problem with my food quality!")}
                className="text-[10px] font-bold bg-white text-zinc-700 hover:text-orange-600 hover:border-orange-200 border border-zinc-200 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                ⚠️ Claim Refund
              </button>
              <button
                onClick={() => triggerPresetMessage("I want to claim a refund. Please inspect this burnt and moldy dish.", BURNT_CORRUPT_PIZZA_SVG)}
                className="text-[10px] font-bold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 shrink-0"
              >
                <Flame size={10} className="text-rose-600 animate-pulse" /> Simulate Burnt Pizza (Refund)
              </button>
              <button
                onClick={() => triggerPresetMessage("Please inspect my fresh burger and issue a refund.", FRESH_HEALTHY_BURGER_SVG)}
                className="text-[10px] font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                🍔 Simulate Healthy Burger (Escalate)
              </button>
              <button
                onClick={() => triggerPresetMessage("Write a python function to compute prime numbers.")}
                className="text-[10px] font-bold bg-white text-zinc-500 hover:text-orange-600 hover:border-orange-200 border border-zinc-200 rounded-full px-3 py-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
              >
                🚫 Simulate Off-Topic Question
              </button>
            </div>

            {/* Input & Upload container */}
            <div className="p-4 border-t border-zinc-100 bg-white flex flex-col gap-2 shrink-0">
              {/* Draft Image Preview panel if selected */}
              {draftImage && (
                <div className="flex items-center justify-between p-2 bg-orange-50 border border-orange-100 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <img src={draftImage} alt="Draft preview" className="w-10 h-10 object-cover rounded-xl border border-orange-200" />
                    <div>
                      <p className="text-xs font-bold text-orange-900">Image Attached</p>
                      <p className="text-[10px] text-orange-700">Ready to upload for AI evaluation</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setDraftImage(null)}
                    className="p-1 text-orange-500 hover:text-orange-850 hover:bg-orange-100 rounded-full transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                {/* Hidden input for local file selection */}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  ref={fileInputRef}
                  className="hidden"
                />

                {/* Attachment paperclip trigger */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload Image of Food"
                  className="bg-zinc-100 hover:bg-zinc-200 text-zinc-600 p-3 rounded-full transition-colors flex items-center justify-center cursor-pointer"
                >
                  <Paperclip size={18} />
                </button>

                <input
                  type="text"
                  placeholder="Ask policy questions or food quality checks..."
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  disabled={isLoading}
                  className="flex-1 bg-zinc-50 hover:bg-zinc-100 focus:bg-white border-2 border-transparent focus:border-orange-500 rounded-full px-5 py-3 text-sm transition-all outline-none"
                />
                <button
                  onClick={() => handleSend()}
                  disabled={isLoading}
                  className="bg-orange-600 hover:bg-orange-500 text-white p-3.5 rounded-full shadow-md shadow-orange-500/20 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
