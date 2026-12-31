export interface LarkAdapterStatus {
  provider: "lark";
  implemented: boolean;
  connected: boolean;
  message: string;
}

export interface LarkDispatchPayload {
  organisationId: string;
  recipientId: string;
  title: string;
  content: string;
}

export interface LarkAdapter {
  getStatus(organisationId: string): Promise<LarkAdapterStatus>;
  sendMessage(payload: LarkDispatchPayload): Promise<{
    sent: false;
    reason: string;
  }>;
}

/**
 * Extensible Lark adapter boundary.
 * Explicitly reports unimplemented/disconnected status rather than simulating success.
 */
export class UnconfiguredLarkAdapter implements LarkAdapter {
  async getStatus(organisationId: string): Promise<LarkAdapterStatus> {
    void organisationId;
    return {
      provider: "lark",
      implemented: false,
      connected: false,
      message:
        "Lark messaging adapter interface is registered, but no live Lark app credentials or webhook transport are connected.",
    };
  }

  async sendMessage(payload: LarkDispatchPayload): Promise<{
    sent: false;
    reason: string;
  }> {
    void payload;
    return {
      sent: false,
      reason:
        "Lark adapter is not connected or implemented. Refusing to report a simulated send.",
    };
  }
}

export function getLarkAdapter(): LarkAdapter {
  return new UnconfiguredLarkAdapter();
}
