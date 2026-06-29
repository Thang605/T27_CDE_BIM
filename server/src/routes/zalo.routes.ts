import { Router } from 'express';
import { zaloService } from '../services/zalo.service';
import { aiService } from '../services/ai.service';

export const zaloRouter = Router();

// POST /api/webhooks/zalo
zaloRouter.post('/', async (req, res) => {
  try {
    const timestamp = req.headers['x-zevent-timestamp'] as string;
    const mac = req.headers['x-zevent-signature'] as string;
    
    // Zalo webhook validation
    // To verify signature, we need the raw body. 
    // In express, req.body is already parsed to object if using body-parser, 
    // but Zalo MAC calculation requires the exact raw string. 
    // For simplicity in this scaffold, we just stringify the parsed body. 
    // (In production, use express.raw({ type: 'application/json' }) middleware)
    const rawBody = JSON.stringify(req.body);
    
    const isValid = zaloService.verifySignature(timestamp, mac, rawBody);
    if (!isValid) {
      console.error('[Zalo Webhook] Invalid signature');
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    const event = req.body.event_name;
    const senderId = req.body.sender?.id;

    console.log(`[Zalo Webhook] Received event: ${event} from ${senderId}`);

    if (event === 'user_send_text') {
      const messageText = req.body.message?.text || '';
      
      // Process with AI
      const aiReply = await aiService.generateReply(messageText, senderId);
      
      // Send response back via Zalo OA
      await zaloService.sendTextMessage(senderId, aiReply);
    } else if (event === 'user_send_image') {
      await zaloService.sendTextMessage(senderId, "Xin lỗi, hiện tại bot chỉ xử lý tin nhắn văn bản.");
    }
    
    // Always return 200 OK so Zalo doesn't retry
    res.status(200).json({ success: true });
  } catch (err: any) {
    console.error('[Zalo Webhook] Error processing event:', err.message);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});
