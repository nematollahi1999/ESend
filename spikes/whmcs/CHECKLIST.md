# Phase 0 checklist: does WHMCS keep our email intact?

Use a **test copy of WHMCS 9.1**. Never the live one.

Write your answers in this file. Save the HTML you copy into `spikes/whmcs/results/`.

WHMCS version: ______  Date tested: ______

## Before you start

- [ ] If the test copy was cloned from live, **turn its cron off**, so it cannot email real customers.
- [ ] Send its mail somewhere safe: Configuration > System Settings > General Settings > Mail. Point SMTP at Mailpit, or use only a test client with your own address.
- [ ] On that Mail tab, write down any global header, footer or CSS:

      ______________________________________________

- [ ] Create a test client with the first name `Sam <b>&"'`. If WHMCS changes or refuses it, write down what it saved:

      ______________________________________________

- [ ] Create two invoices for that client, each with two items. Leave one unpaid. Mark the other paid.
      Make one item description these two lines:

      Hosting <b>bold</b> & "double" 'single' $5 {braces}
      Second line: سلام

## Step 1: is `escape` allowed? (do this first)

If WHMCS blocks it, the whole email fails and hides every other answer.

- [ ] Configuration > System Settings > Email Templates > Create New Email Template. Type **Invoice**, name `Spike escape`.
- [ ] Turn the rich text editor off, paste this line, add a subject and save:

      <p>[{$client_first_name|escape:'html'}]</p>

- [ ] Open an invoice (Billing > Invoices), pick the template on the Summary tab and click Send Email.

Arrived, with the name between the brackets? yes / no. Error, if any: ______

If it failed, check the Activity Log. Then edit the text you paste in step 2, using find-and-replace with an empty replacement, **in this order**:

1. `|escape:'html':'UTF-8':false`
2. `|escape:'html'`

The other order leaves broken tags behind.

**If your own template is not in the invoice's email menu:** copy the source of `Invoice Created` into `results/original-invoice-created.html`, use that template for the tests, and put it back afterwards.

## Step 2: paste and save

- [ ] Create a second Invoice template, `Spike invoice`, with the subject `Spike {$invoice_num}`.
- [ ] Write down the merge fields listed under the editor for invoices and clients (or screenshot them into `results/`).
- [ ] With the rich text editor **off**, paste all of `invoice.html` and save.
- [ ] Reopen it. Does it open in visual or HTML view? ______
- [ ] In HTML view, copy everything into `results/1-after-save.html`.
      If it opened in visual view, it has already passed through that editor. Note that here: ______
- [ ] Send it for the unpaid invoice. Save the received HTML source as `results/received-first.html`.
      Easiest from Mailpit's "HTML Source" tab. From an email app, save the whole message as `.eml` into `results/` instead: its raw text is often encoded, and Claude can decode it.

## Step 3: the visual editor round trip

- [ ] Turn the rich text editor **on** (visual view). Change nothing.
- [ ] Turn it **off** again. Copy the source into `results/2-after-visual.html`.
- [ ] Save, reopen, and copy the source into `results/3-after-second-save.html`.
- [ ] Turn the editor on once more and click **Save while in visual view**. Reopen and copy the source into `results/4-saved-in-visual.html`.
- [ ] Send for the unpaid invoice: `results/received-unpaid.html`.
- [ ] Send for the paid invoice: `results/received-paid.html`.

If an email is broken or will not send, write down the Activity Log error. Then paste `invoice.html` again fresh, so you can still answer the other questions.

## Answers

Judge from the saved source, not only from how the email looks. If you only have `.eml` files, note what you can see and leave the source questions to Claude.

**1. Does the email survive paste, save, reopen, visual view, HTML view and save again?**
Compare files 1 to 4 with `invoice.html`. Note anything gone or moved: `<!DOCTYPE>`, `<head>`, `<style>`, `{literal}`, the `<!--{...}-->` tags, the `<!--[if mso]>` blocks.

Answer: ______

**2. Do loop tags inside HTML comments stay in the table?**
In files 1 to 4, `<!--{foreach ...}-->` and `<!--{/foreach}-->` should still sit directly between `<tr>` rows. In the email, each item has its own row, all of them above `END OF ITEMS`.

Answer: ______

**3. Is the `escape:'html'` modifier allowed?**
From step 1. WHMCS's documentation says it is allowed by default, so a "no" may mean your security settings were changed.

Answer: ______

**4. Do fields arrive already escaped, or holding HTML?**
In the received source, find the "Raw values" block and copy what is between the brackets.

| Row | Source between the brackets |
|---|---|
| name, raw | |
| name, escape | |
| name, escape once | |
| description, raw | |
| amount, raw | |
| invoice_link | |

Answer: ______

**5. Are the names `$client_first_name`, `$invoice_items`, `$item.description` and `$item.amount` correct?**
An empty value or a missing row means the name is wrong. Also check `invoice_status`, `invoice_id` and `whmcs_url`, and that the button opens the right invoice.

Answer: ______

**6. Does WHMCS add its own header, footer or CSS around the email?**
Look in the received source for anything before `SPIKE-TOP` or after `SPIKE-END` that is not in `invoice.html`. Is there a second `<html>` or `<body>`? Is the green line still green?

Answer: ______

**7. Do Outlook comments survive?**
Search the received source for `v:roundrect`, and check the address inside it was filled in. If you have classic Outlook for Windows, also look at the button there.

Answer: ______

## Afterwards

Put back anything you changed, and tell Claude the checklist is filled in. The answers then go into `docs/whmcs-findings.md`.
