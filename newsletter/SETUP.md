# Free newsletter setup

This uses Google Sheets and Google Apps Script. It does not require Mailchimp or a paid server.

## 1. Create the newsletter spreadsheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a blank spreadsheet.
2. Name it `jscaylum newsletter`.
3. Open **Extensions > Apps Script**.
4. Delete the starter code.
5. Open `newsletter/Code.gs` from this project and paste its contents into the Apps Script editor.
6. Click **Save**.
7. Select `setupNewsletter` in the function dropdown and click **Run**.
8. Approve Google’s permission prompts. This gives the script permission to edit this Sheet and send email from your account.

The script creates four tabs:

- `Subscribers`: email addresses collected from the website.
- `Draft`: the message you are preparing to send.
- `Scheduled`: campaigns queued to send at a future time.
- `Campaigns`: a record of messages that were sent.

New subscribers automatically receive a welcome email with the subject
`welcome to the quiet side of things`. It is sent only once per email address.
Use this list mainly for private teasers, unreleased previews, early news,
private photos, and announcements before they are shared publicly.

To test the welcome email safely, select `sendTestWelcomeEmail` in Apps Script
and click **Run**. It sends the welcome message to your own Google account.
If an iCloud welcome is marked `failed: ...` in `Subscribers`, select
`retryFailedWelcomeEmails` and click **Run** after checking the error. A retry
does not create a duplicate subscriber.

## 2. Publish the signup endpoint

1. In Apps Script, click **Deploy > New deployment**.
2. Choose **Web app**.
3. Set **Execute as** to `Me`.
4. Set **Who has access** to `Anyone`.
5. Click **Deploy** and copy the Web app URL.

The URL should end in `/exec`. Do not post it publicly with extra permissions or share your Google account credentials.

## 3. Connect the website

The form in `index.html` with `id="signupForm"` already has an Apps Script
URL in its `action` attribute. If your deployment URL differs, replace that
value with the `/exec` URL from step 2 and republish the site.

`site.js` reads the form's `action` and sends a POST with a JSON body
(`{"email":"you@example.com"}`) and the content type `text/plain`. The browser
uses `no-cors`, so it cannot read the Apps Script response. The site's
confirmation only means the request was sent.

To test, submit the form with an email address you own that is new to the
`Subscribers` tab. Check that a row appears with status `active`, then look
for the welcome email in your inbox. Existing addresses won't get a second
row or another welcome email.

## 4. Send a message with a photo

1. Put a subject in `Draft!A2`.
2. Put a private teaser, unreleased preview note, or early announcement in `Draft!B2`. Use a blank line between paragraphs.
3. Upload photos to Google Drive.
4. Open a Drive photo and copy its file ID from the URL. For example, in `drive.google.com/file/d/ABC123/view`, the file ID is `ABC123`.
5. Paste one or more file IDs into `Draft!C2`, separated by commas or spaces. The script attaches the files directly to the email.
6. In Apps Script, select `sendDraft` and click **Run**.
7. The message is sent to every subscriber whose `Status` is `active`.
8. The campaign is saved in the `Campaigns` tab.

## 5. Schedule a message for later

1. Fill in `Draft!A2`, `Draft!B2`, and (optionally) `Draft!C2` as above.
2. Put a future date and time in `Draft!D2` (the "Send at (optional)" column).
3. In Apps Script, select `scheduleDraft` and click **Run**.
4. This queues the message in the `Scheduled` tab with status `pending` and turns on a
   15-minute check (only once — it will not create duplicate checks).
5. When the scheduled time passes, the message sends automatically and its status
   changes to `sent`. If sending fails, the error is written into the `Status` column.

To cancel a scheduled message before it sends, open the `Scheduled` tab and change
its `Status` cell to `cancelled`.

## 6. Unsubscribing and deleting subscribers

Every campaign email includes an automatic **unsubscribe** link. When a subscriber
clicks it, their `Status` in `Subscribers` changes to `unsubscribed` and they stop
receiving future campaigns and welcome emails.

- To permanently remove everyone who has unsubscribed, select `deleteUnsubscribedRows`
  in Apps Script and click **Run**.
- To remove a single subscriber immediately, delete their row directly in the
  `Subscribers` sheet.

## Updating the script

When `newsletter/Code.gs` changes, paste the updated file into Apps Script,
save it, then use **Deploy > Manage deployments > Edit > New version > Deploy**.
This is required for the deployed Web App to use new behavior such as the
automatic welcome message.

## Free limits

Personal Gmail accounts have daily sending limits that Google can change. Start with small batches. Never put your Google password, verification code, or private API key in the website files.
