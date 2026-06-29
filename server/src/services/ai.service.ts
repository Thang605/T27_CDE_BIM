export class AIService {
  /**
   * Generates a reply using Google Gemini API
   * @param message User's message
   * @param userId The ID of the user on Zalo
   * @returns AI's response text
   */
  async generateReply(message: string, userId: string): Promise<string> {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        console.warn('[AI Service] Missing GEMINI_API_KEY. Using mock response.');
        return `[Mock AI] Cảm ơn bạn đã gửi tin nhắn: "${message}". Vui lòng cấu hình GEMINI_API_KEY để AI hoạt động thật.`;
      }

      console.log(`[AI Service] Generating Gemini reply for user ${userId}: "${message}"`);
      
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Bạn là trợ lý ảo AI thông minh của dự án CDE-OpenBIM. Bạn đang nói chuyện với người dùng qua ứng dụng Zalo. Dưới đây là tin nhắn của họ, hãy trả lời ngắn gọn, lịch sự và hữu ích:\n\nTin nhắn: ${message}`
            }]
          }]
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        console.error('[AI Service] Gemini API Error:', response.status, errData);
        throw new Error('Failed to fetch from Gemini');
      }

      const data = await response.json() as any;
      const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (aiText) {
        return aiText;
      }
      
      return 'Xin lỗi, tôi không thể tạo câu trả lời lúc này.';
    } catch (error) {
      console.error('[AI Service] Error generating reply:', error);
      return 'Xin lỗi, hệ thống AI đang bận hoặc gặp sự cố. Vui lòng thử lại sau.';
    }
  }
}

export const aiService = new AIService();
