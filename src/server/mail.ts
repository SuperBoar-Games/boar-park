import nodemailer from 'nodemailer';
import { env } from './env';

const transporter =
    env.SMTP_HOST && env.SMTP_USER
        ? nodemailer.createTransport({
              host: env.SMTP_HOST,
              port: env.SMTP_PORT ?? 587,
              secure: env.SMTP_PORT === 465,
              auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
          })
        : null;

const FROM = `"Superboar" <${env.FROM_EMAIL ?? env.SMTP_USER ?? 'hello@superboar.com'}>`;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(title: string, paragraphs: string[], action?: { label: string; url: string }, footnote?: string) {
    const button = action
        ? `<p style="margin:28px 0"><a href="${action.url}" style="display:inline-block;padding:12px 22px;background:#2556d9;color:#fff;text-decoration:none;font-weight:600;border-bottom:3px solid #1a40a8">${escapeHtml(action.label)}</a></p>
           <p style="font-size:13px;color:#5f6a92;word-break:break-all">Or paste this link into your browser:<br>${action.url}</p>`
        : '';
    const html = `<!DOCTYPE html><html><body style="margin:0;background:#f3f6ff;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#121a33">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="font:700 20px Arial Narrow,Arial,sans-serif;letter-spacing:.02em;margin:0 0 24px"><span style="color:#172d63">SUPER</span><span style="color:#2556d9">BOAR</span></p>
<div style="background:#fff;border:2px solid #c7d2ec;box-shadow:4px 4px 0 #c3cfee;padding:28px">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(title)}</h1>
${paragraphs.map((p) => `<p style="line-height:1.6;margin:0 0 12px">${p}</p>`).join('')}
${button}
${footnote ? `<p style="font-size:13px;color:#5f6a92;margin-top:20px">${escapeHtml(footnote)}</p>` : ''}
</div></div></body></html>`;
    const text = [title, '', ...paragraphs.map((p) => p.replace(/<[^>]+>/g, '')), action ? `\n${action.label}: ${action.url}` : '', footnote ?? '']
        .join('\n')
        .trim();
    return { html, text };
}

async function send(to: string, subject: string, body: { html: string; text: string }): Promise<boolean> {
    if (!transporter) {
        console.warn(`[mail] SMTP not configured; not sending "${subject}" to ${to}`);
        return false;
    }
    try {
        await transporter.sendMail({ from: FROM, to, subject, ...body });
        return true;
    } catch (error) {
        console.error(`[mail] sending "${subject}" failed:`, error);
        return false;
    }
}

const link = (path: string, token: string) => `${env.APP_URL}${path}?token=${encodeURIComponent(token)}`;

export function sendResetEmail(to: string, username: string, token: string) {
    return send(
        to,
        'Reset your Superboar password',
        layout(
            'Reset your password',
            [`Hi ${escapeHtml(username)},`, 'We got a request to reset your password. The link below works for one hour.'],
            { label: 'Choose a new password', url: link('/reset-password', token) },
            "If you didn't ask for this, you can ignore this email.",
        ),
    );
}

export function sendInviteEmail(to: string, username: string, token: string) {
    return send(
        to,
        'Your Superboar account is ready',
        layout(
            'Welcome to Superboar',
            [`Hi ${escapeHtml(username)},`, 'An account was created for you. Set a password to sign in. The link works for one hour.'],
            { label: 'Set your password', url: link('/set-password', token) },
            'If the link has expired, use "Forgot password" on the sign-in page.',
        ),
    );
}

export function sendApprovedEmail(to: string, username: string) {
    return send(
        to,
        'Your Superboar account is approved',
        layout('You are in', [`Hi ${escapeHtml(username)},`, 'Your account has been approved. You can sign in now.'], {
            label: 'Sign in',
            url: `${env.APP_URL}/login`,
        }),
    );
}
