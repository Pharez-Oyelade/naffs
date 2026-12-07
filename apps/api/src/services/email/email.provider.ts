export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface IEmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/**
 * Default Demo-Cut / development email provider when no custom verified domain exists yet.
 * Never blocks registration or ticket workflows on Resend sandbox/domain restrictions.
 */
export class ConsolePreviewEmailProvider implements IEmailProvider {
  public readonly name = 'console';
  private readonly sentMessages: EmailMessage[] = [];

  public async send(message: EmailMessage): Promise<EmailSendResult> {
    this.sentMessages.push(message);
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[EmailPreview:${this.name}] to=${message.to} subject="${message.subject}"`);
    }
    return {
      delivered: true,
      provider: this.name,
      messageId: `preview-${Date.now()}`,
    };
  }

  public getCapturedMessages(): readonly EmailMessage[] {
    return this.sentMessages;
  }
}
