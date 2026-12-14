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

function formatEmailDate(dateInput: string): string {
  const trimmed = dateInput.trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const parsed = ymdMatch
    ? new Date(Date.UTC(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3])))
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    return dateInput;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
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

    const formattedEndDate = formatEmailDate(warrantyEndDate);
    const applianceLabel = `${brand ? `${brand} ` : ""}${applianceName}`;
    const urgency =
      daysRemaining <= 1
        ? "ends tomorrow"
        : `ends in ${daysRemaining} days`;

    const subject = `Hearthfile Warranty Alert: ${applianceLabel} ${urgency}`;

    const text = `Hi ${userName || "there"},

The warranty for your ${applianceLabel}${model ? ` (${model})` : ""} ${urgency} (${formattedEndDate}).

${tip ? `Maintenance tip:\n${tip}\n\n` : ""}If the appliance is having any issues, schedule a service visit before coverage ends.

Open Hearthfile to view your documents or draft a service request:
${env.CLIENT_ORIGIN}/appliances

The Hearthfile Team`;

    const html = `
<!DOCTYPE html>
<html>
<body style="margin: 0; padding: 24px; background-color: #F3F6F4; font-family: 'Source Sans 3', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #15241F;">
  <div style="max-width: 600px; margin: 0 auto;">
    <div style="background: #14483F; padding: 20px 24px; border-radius: 10px 10px 0 0; color: #FFFFFF;">
      <h2 style="margin: 0; font-size: 20px; font-weight: 700;">Hearthfile Warranty Alert</h2>
    </div>
    <div style="background: #FFFFFF; border: 1px solid #D3DDD8; border-top: none; padding: 24px; border-radius: 0 0 10px 10px;">
      <p style="font-size: 16px; margin-top: 0; color: #15241F;">Hi <strong>${userName || "there"}</strong>,</p>
      <p style="font-size: 15px; line-height: 1.5; color: #15241F;">
        The warranty for your <strong>${applianceLabel}</strong>${model ? ` (${model})` : ""} ${urgency} (<span style="font-variant-numeric: tabular-nums;">${formattedEndDate}</span>).
      </p>

      ${
        tip
          ? `<div style="background: #F3F6F4; border-left: 4px solid #14483F; padding: 12px 16px; margin: 20px 0; border-radius: 6px;">
              <p style="margin: 0; font-size: 14px; font-weight: 600; color: #14483F;">Maintenance tip</p>
              <p style="margin: 4px 0 0; font-size: 14px; line-height: 1.5; color: #15241F;">${tip}</p>
            </div>`
          : ""
      }

      <p style="font-size: 14px; line-height: 1.5; color: #53655F;">
        If you notice unusual noises, performance drops, or error codes, schedule a service check before your warranty coverage ends.
      </p>

      <div style="margin: 24px 0;">
        <a href="${env.CLIENT_ORIGIN}/appliances" style="background: #14483F; color: #FFFFFF; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-size: 15px; font-weight: 600; display: inline-block;">
          View appliance &amp; draft request
        </a>
      </div>

      <hr style="border: none; border-top: 1px solid #D3DDD8; margin: 24px 0;" />
      <p style="font-size: 13px; line-height: 1.4; color: #53655F; margin: 0;">
        You received this email because you track your appliances on Hearthfile. You can change or mute alerts in appliance settings.
      </p>
    </div>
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
