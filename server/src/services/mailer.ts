import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";

export interface MailAttachment {
  filename: string;
  content?: Buffer | string;
  path?: string;
  contentType?: string;
}

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
}

export interface SentEmailRecord {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: MailAttachment[];
  sentAt: Date;
}

export class MailerService {
  private transporter: Transporter | null = null;
  private sentMailsForTesting: SentEmailRecord[] = [];

  constructor() {
    if (env.SMTP_HOST && env.NODE_ENV !== "test") {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      });
    }
  }

  async sendMail(options: SendMailOptions): Promise<{ success: boolean; messageId?: string }> {
    const { to, subject, text, html, attachments } = options;

    if (env.NODE_ENV === "test" || !this.transporter) {
      logger.info({ to, subject, attachmentCount: attachments?.length || 0 }, "[Mailer] Mail sent (in-memory/simulated)");
      this.sentMailsForTesting.push({
        to,
        subject,
        text,
        html,
        attachments,
        sentAt: new Date(),
      });
      return { success: true, messageId: `mock-mail-${Date.now()}` };
    }

    try {
      const info = await this.transporter.sendMail({
        from: env.MAIL_FROM,
        to,
        subject,
        text,
        html: html || text,
        attachments,
      });

      logger.info({ to, subject, messageId: info.messageId }, "[Mailer] Email successfully delivered via SMTP");
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      logger.error({ err: err?.message, to, subject }, "[Mailer] Failed to send email via SMTP");
      throw err;
    }
  }

  async sendWarrantyReminder(params: {
    to: string;
    userName: string;
    applianceName: string;
    brand?: string;
    model?: string;
    warrantyEndDate: string;
    daysRemaining: number;
    tip?: string;
  }): Promise<{ success: boolean; messageId?: string }> {
    const { to, userName, applianceName, brand, model, warrantyEndDate, daysRemaining, tip } = params;

    const urgency =
      daysRemaining <= 1
        ? "expires tomorrow"
        : daysRemaining <= 7
        ? `expires in ${daysRemaining} days`
        : `expires in ${daysRemaining} days`;

    const subject = `[Action Required] Warranty for ${brand ? `${brand} ` : ""}${applianceName} ${urgency}`;

    const text = `Hi ${userName || "there"},

This is a reminder from HomeVault that the warranty for your ${brand ? `${brand} ` : ""}${applianceName}${model ? ` (${model})` : ""} is ending on ${warrantyEndDate} (${urgency}).

${tip ? `Proactive Tip:\n${tip}\n\n` : ""}If your appliance is experiencing any issues or needs a checkup, we recommend scheduling an inspection before your warranty coverage lapses.

You can view your appliance documents and generate a manufacturer service request draft directly in HomeVault:
${env.CLIENT_ORIGIN}/appliances

Best regards,
The HomeVault Team`;

    const html = `
<!DOCTYPE html>
<html>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: #2563eb; padding: 20px 24px; border-radius: 8px 8px 0 0; color: white;">
    <h2 style="margin: 0; font-size: 20px;">HomeVault Warranty Alert</h2>
  </div>
  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
    <p style="font-size: 15px; margin-top: 0;">Hi <strong>${userName || "there"}</strong>,</p>
    <p style="font-size: 14px; line-height: 1.6;">
      The manufacturer warranty for your <strong>${brand ? `${brand} ` : ""}${applianceName}</strong>${model ? ` (${model})` : ""} ${urgency} on <strong>${warrantyEndDate}</strong>.
    </p>

    ${
      tip
        ? `<div style="background: #eff6ff; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 20px 0; border-radius: 4px;">
            <p style="margin: 0; font-size: 13px; font-weight: 600; color: #1d4ed8;">Maintenance Tip</p>
            <p style="margin: 4px 0 0; font-size: 13px; color: #1e293b;">${tip}</p>
          </div>`
        : ""
    }

    <p style="font-size: 14px; line-height: 1.6; color: #475569;">
      If you are noticing any unusual noises, performance drops, or error codes, schedule a service visit before your coverage expires to save on out-of-warranty repair costs.
    </p>

    <div style="margin: 28px 0;">
      <a href="${env.CLIENT_ORIGIN}/appliances" style="background: #2563eb; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-size: 14px; font-weight: 600; display: inline-block;">
        View Appliance & Draft Request
      </a>
    </div>

    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
    <p style="font-size: 12px; color: #94a3b8; margin: 0;">
      You received this email because you registered your appliances on HomeVault. You can manage or mute alerts in appliance settings.
    </p>
  </div>
</body>
</html>
`;

    return this.sendMail({ to, subject, text, html });
  }

  getSentMails(): SentEmailRecord[] {
    return [...this.sentMailsForTesting];
  }

  clearSentMails(): void {
    this.sentMailsForTesting = [];
  }
}

export const mailerService = new MailerService();
