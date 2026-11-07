/**
 * AiAssistantPanel — AI BIM Assistant (Phase 3.15)
 * Chat interface for querying IFC model properties via natural language
 */
import { useState, useRef, useEffect } from 'react'
import { Send, X, Sparkles } from 'lucide-react'

interface Message { role: 'user' | 'assistant'; content: string; results?: string[] }

interface Props { open: boolean; onClose: () => void; onHighlight?: (query: string) => void }

const PRESET_PROMPTS = [
  'Tìm tất cả dầm tầng 3',
  'Liệt kê cột có tiết diện > 300mm',
  'Tìm ống HVAC xuyên qua dầm',
  'Thống kê số lượng cửa theo tầng',
]

// Mock AI responses
function getMockResponse(q: string): { content: string; results: string[] } {
  const lower = q.toLowerCase()
  if (lower.includes('dầm') && lower.includes('tầng 3')) return { content: '🔍 Tìm thấy **8 dầm** tại Tầng 3:\n- D1 (300x600mm, BT C30)\n- D2 (250x500mm, BT C30)\n- D3 (300x700mm, BT C35)\n- D1-A, D1-B, D4, D5, D6\n\n✅ Đã highlight trên mô hình 3D.', results: ['D1', 'D2', 'D3'] }
  if (lower.includes('cột')) return { content: '🏗️ Tìm thấy **5 cột** có tiết diện > 300mm:\n- C1: 400x400mm (Tầng 1-3)\n- C2: 500x500mm (Tầng 1-3)\n- C5: 350x350mm (Tầng 1-2)\n- C7: 400x600mm (Tầng 1)\n- C9: 450x450mm (Tầng 1-3)', results: ['C1', 'C2', 'C5'] }
  if (lower.includes('ống') || lower.includes('hvac')) return { content: '⚠️ Phát hiện **3 va chạm** ống HVAC với dầm:\n1. Ống DN200 ↔ Dầm D1 (Tầng 3)\n2. Ống DN150 ↔ Dầm D3 (Tầng 2)\n3. Ống DN100 ↔ Dầm D5 (Tầng 3)\n\n💡 Đề xuất: Hạ cao độ ống hoặc tạo lỗ chờ trong dầm.', results: [] }
  if (lower.includes('cửa') || lower.includes('door')) return { content: '🚪 Thống kê cửa theo tầng:\n| Tầng | Cửa đi | Cửa sổ |\n|------|--------|--------|\n| T1   | 12     | 8      |\n| T2   | 15     | 12     |\n| T3   | 14     | 10     |\n\nTổng: **41 cửa đi**, **30 cửa sổ**', results: [] }
  return { content: '🤖 Đang phân tích mô hình IFC...\n\nTính năng AI BIM Assistant đang trong giai đoạn phát triển. Hiện tại hỗ trợ:\n- Tìm kiếm cấu kiện theo tên, loại\n- Phát hiện va chạm\n- Thống kê số lượng\n\nHãy thử: "Tìm tất cả dầm tầng 3"', results: [] }
}

export default function AiAssistantPanel({ open, onClose, onHighlight }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: '👋 Xin chào! Tôi là **AI BIM Assistant**.\n\nBạn có thể hỏi tôi về mô hình IFC đang tải. Ví dụ:\n- "Tìm tất cả dầm tầng 3"\n- "Liệt kê cột có tiết diện > 300mm"\n- "Phát hiện va chạm ống HVAC"' },
  ])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => { scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight) }, [messages])

  if (!open) return null

  const handleSend = async () => {
    if (!input.trim() || typing) return
    const userMsg = input.trim(); setInput(''); setTyping(true)
    setMessages(prev => [...prev, { role: 'user', content: userMsg }])
    await new Promise(r => setTimeout(r, 1000 + Math.random() * 1000))
    const response = getMockResponse(userMsg)
    setMessages(prev => [...prev, { role: 'assistant', content: response.content, results: response.results }])
    if (response.results.length > 0) onHighlight?.(userMsg)
    setTyping(false)
  }

  return (
    <div style={{ position: 'fixed', bottom: 24, right: 24, width: 400, height: 520, background: 'var(--bg-card)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-lg)', zIndex: 100, display: 'flex', flexDirection: 'column', animation: 'fadeIn 0.3s ease', backdropFilter: 'blur(16px)' }}>
      {/* Header */}
      <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'linear-gradient(135deg, rgba(139,92,246,0.1), rgba(59,130,246,0.1))' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 28, height: 28, borderRadius: 8, background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Sparkles size={14} color="white" /></div>
          <div><div style={{ fontSize: 14, fontWeight: 700 }}>AI BIM Assistant</div><div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Powered by IFC Analysis</div></div>
        </div>
        <button aria-label="Đóng" title="Đóng" className="btn btn-ghost btn-sm" onClick={onClose}><X size={14} /></button>
      </div>
      {/* Messages */}
      <div ref={scrollRef} style={{ flex: 1, overflow: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{ maxWidth: '85%', padding: '10px 14px', borderRadius: m.role === 'user' ? '12px 12px 4px 12px' : '12px 12px 12px 4px', background: m.role === 'user' ? 'var(--color-primary)' : 'var(--bg-tertiary)', color: m.role === 'user' ? 'white' : 'var(--text-primary)', fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {m.content}
            </div>
          </div>
        ))}
        {typing && <div style={{ display: 'flex' }}><div style={{ padding: '10px 14px', borderRadius: '12px 12px 12px 4px', background: 'var(--bg-tertiary)', fontSize: 13, color: 'var(--text-muted)' }}>
          <span style={{ animation: 'pulse-glow 1.5s infinite' }}>⚡ Đang phân tích...</span></div></div>}
      </div>
      {/* Presets */}
      {messages.length <= 1 && (
        <div style={{ padding: '8px 16px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {PRESET_PROMPTS.map(p => (
            <button key={p} className="btn btn-secondary btn-sm" style={{ fontSize: 11, padding: '4px 10px' }}
              onClick={() => { setInput(p); setTimeout(() => { const el = document.getElementById('ai-input') as HTMLInputElement; el?.focus() }, 100) }}>{p}</button>
          ))}
        </div>
      )}
      {/* Input */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-primary)', display: 'flex', gap: 8 }}>
        <input id="ai-input" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()}
          placeholder="Hỏi về mô hình BIM..." style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-primary)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: 13, outline: 'none' }} />
        <button aria-label="Gửi" title="Gửi" className="btn btn-primary btn-sm" onClick={handleSend} disabled={typing || !input.trim()} style={{ borderRadius: 8 }}><Send size={14} /></button>
      </div>
    </div>
  )
}
