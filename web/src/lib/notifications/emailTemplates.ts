import { getAppUrl } from "@/src/lib/config/appUrl";
import { FULL_ADDRESS } from "@/src/content/legal";

interface EmailData {
    subject: string;
    text: string;
    html: string;
}

/** The booking fields used in the reminder email. */
export interface ReminderBooking {
    date?: string;
    time?: string;
    clientName?: string;
    name?: string;
    styleName?: string;
    service?: string;
}

export function buildReminderEmail(booking: ReminderBooking): EmailData {
    const subject = `Reminder: Your appointment tomorrow at Misericordia Hair Design`;
    
    // Fallback logic for date/time if coming from Firestore doc directly
    const dateStr = booking.date;
    const timeStr = booking.time;
    const clientName = booking.clientName || booking.name || "Client";

    const text = `
Hello ${clientName},

This is a friendly reminder for your braiding appointment tomorrow!

Details:
- Service: ${booking.styleName || booking.service}
- Time: ${timeStr}
- Date: ${dateStr}

Location: Misericordia Hair Design, ${FULL_ADDRESS}

If you need to reschedule or cancel, please let us know at least 24 hours in advance as per our policy.

We look forward to seeing you!
`;

    const html = `
<div style="font-family: sans-serif; line-height: 1.5; color: #333;">
    <h1 style="color: #a319c5;">Appointment Tomorrow!</h1>
    <p>Hello <strong>${clientName}</strong>,</p>
    <p>We're looking forward to your appointment tomorrow at Misericordia Hair Design.</p>
    
    <div style="background: #f9f9f9; padding: 20px; border-radius: 12px; margin: 20px 0;">
        <h2 style="margin-top: 0; font-size: 18px;">Appointment Reminder</h2>
        <ul style="list-style: none; padding: 0;">
            <li><strong>Service:</strong> ${booking.styleName || booking.service}</li>
            <li><strong>When:</strong> ${dateStr} at ${timeStr}</li>
            <li><strong>Location:</strong> Misericordia Hair Design, ${FULL_ADDRESS}</li>
        </ul>
    </div>

    <p style="font-size: 14px; color: #666;">
        If you need to reschedule, please refer to our <a href="${getAppUrl()}/policies" style="color: #a319c5;">cancellation policy</a>.
    </p>

    <p style="margin-top: 30px; font-size: 14px; color: #888;">
        Misericordia Hair Design, ${FULL_ADDRESS}<br>
        Questions? Reply to this email.
    </p>
</div>
`;

    return { subject, text, html };
}
