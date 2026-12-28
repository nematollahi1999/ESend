// What your app does: ask for the email with its data, then send it however it sends mail.
// Here it goes to Mailpit, the test inbox of `docker compose up` (http://127.0.0.1:8125).
//
//   MAIL_API_KEY=esk_… TEMPLATE=receipt TO=someone@example.com node examples/send-receipt.mjs
//
// TEMPLATE is a published template made from the "Receipt" starting point, whose fields the
// data below fills. The key comes from the workspace's "API keys" page. Keep it on your server.
import { createTransport } from 'nodemailer';

const { MAIL_API_URL = 'http://localhost:3040', MAIL_API_KEY, TEMPLATE = 'receipt', TO, SMTP_PORT = '1125' } = process.env;
if (!MAIL_API_KEY || !TO) {
  console.error('Set MAIL_API_KEY and TO. See the top of this file.');
  process.exit(1);
}

const data = {
  customer: { firstName: 'Sara' },
  payment: { total: '$54.00', date: '5 January 2027', method: 'Visa ending 4242', receiptUrl: 'https://example.com/receipts/1042' },
  items: [
    { description: 'Hosting, one month', amount: '$42.00' },
    { description: 'Domain renewal', amount: '$12.00' },
  ],
};

const response = await fetch(`${MAIL_API_URL}/api/v1/templates/${encodeURIComponent(TEMPLATE)}/render`, {
  method: 'POST',
  headers: { authorization: `Bearer ${MAIL_API_KEY}`, 'content-type': 'application/json' },
  // Add "version": 1 to stay on a major version while the template is changed.
  body: JSON.stringify({ data }),
});
const email = await response.json();
if (!response.ok) {
  // A 422 lists each field that is missing or wrong.
  console.error(response.status, email.error, email.issues ?? '');
  process.exit(1);
}

const mail = createTransport({ host: '127.0.0.1', port: Number(SMTP_PORT) });
await mail.sendMail({ from: 'Example <receipts@example.com>', to: TO, subject: email.subject, html: email.html, text: email.text });
console.log(`Sent version ${email.version} to Mailpit.`);
