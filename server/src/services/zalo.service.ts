import crypto from 'crypto';

export class ZaloService {
  private readonly appSecret = process.env.ZALO_APP_SECRET || '';
  private readonly accessToken = process.env.ZALO_ACCESS_TOKEN || '';

  /**
   * Verify the webhook request signature from Zalo
   */
  verifySignature(timestamp: string, mac: string, body: string): boolean {
    if (!this.appSecret) {
      console.warn('[ZaloService] ZALO_APP_SECRET is not configured. Skipping signature verification.');
      return true; // Skip in local dev if not configured
    }

    const rawData = `${this.appSecret}${timestamp}${body}`;
    const expectedMac = crypto.createHash('sha256').update(rawData).digest('hex');
    
    return expectedMac === mac;
  }

  /**
   * Send a text message back to a user via Zalo Open API
   */
  async sendTextMessage(userId: string, text: string): Promise<boolean> {
    if (!this.accessToken) {
      console.warn(`[ZaloService] Missing ZALO_ACCESS_TOKEN. Mocking sending message to ${userId}: ${text}`);
      return true; // Mock success
    }

    try {
      const response = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'access_token': this.accessToken,
        },
        body: JSON.stringify({
          recipient: { user_id: userId },
          message: { text },
        }),
      });

      const data = await response.json() as any;
      if (data.error !== 0) {
        console.error('[ZaloService] Error sending message:', data);
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('[ZaloService] Exception sending message:', error);
      return false;
    }
  }
}

export const zaloService = new ZaloService();
