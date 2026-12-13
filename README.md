# userscripts

Browser userscripts loaded directly by [Tampermonkey](https://www.tampermonkey.net/).

## Gmail: Email Sampler and Selectors

Install [`userscripts/gmail-email-sampler.js`](userscripts/gmail-email-sampler.js) in Tampermonkey. In Gmail, choose **Sample Gmail messages across pages** from the userscript menu. The panel can sample 5 or 10 adjacent pages, or choose 5 random pages in a 10-page window / 10 random pages in a 20-page window starting at the current page. Random sampling always includes the current page and visits intervening pages to reach its picks. Sampling returns to the starting page. Gmail's page size setting controls how many messages each page contributes.

Groups can combine senders based on common topics such as password/security emails, privacy and terms updates, shipping, receipts, and promotions. Other subjects are grouped by shared subject words. A sampled group can be selected on the current page or saved as a reusable topic or fuzzy selector. The selector registry at the top of the script is the extension point for additional rules; built-in examples also select GitHub workflow failures and GitHub Linear bot comments. Selectors only check messages so you can review the selection and use Gmail’s own toolbar action to delete them. They never delete or archive messages themselves.

For inbox cleanup, **Select all email presets** applies every built-in and saved selector to the currently visible page in one pass. A message matching multiple presets is only checked once. The same action is available from the sampler panel, Tampermonkey menu, and Gmail's select dropdown.


