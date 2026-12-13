# userscripts

Browser userscripts loaded directly by [Tampermonkey](https://www.tampermonkey.net/).

## Gmail: Email Sampler and Selectors

Install [`userscripts/gmail-email-sampler.js`](userscripts/gmail-email-sampler.js) in Tampermonkey. In Gmail, choose **Sample Gmail messages across pages** from the userscript menu. The panel can sample 10, 25, or 50 adjacent pages, scan all pages in the current Gmail view, or jump to 10, 25, or 50 randomly chosen pages. Random and full scans read Gmail's visible result count to determine the page range, navigate using Gmail's `#view/pN` URL form, and return to the starting page. A full scan has a cancel button. Gmail's page size setting controls how many messages each page contributes.

Groups can combine senders by topic, including sign-in codes, security alerts, email verification, payroll, orders, payments, shipping, account changes, recruiting, calendar invitations, recurring digests, financial statements, privacy/terms updates, and promotions. Other subjects are grouped by shared subject words, with numeric IDs and dates normalized and short templates allowed to match longer variants when at least two useful words overlap. A sampled group can be selected on the current page or saved as a reusable topic or fuzzy selector. Saving another sample under the same fuzzy selector appends a distinct subject pattern, so it can match more kinds of related messages over time; duplicate patterns are ignored. The topic registry at the top of the script is the extension point for additional rules; built-in examples also select GitHub workflow failures and GitHub Linear bot comments. Selectors only check messages so you can review the selection and use Gmail’s own toolbar action to delete them. They never delete or archive messages themselves.

Local sample caching is off by default. Enable it in the sampler to retain up to 5,000 unique subject and sender records in Tampermonkey storage, then use **Export cached data** to download JSON with existing group summaries and a prompt for further grouping analysis. Snippets are used in memory while grouping but are not cached or exported. Nothing is sent to an LLM automatically; clear the local cache from the panel or Tampermonkey menu when finished.

For inbox cleanup, **Select all email presets** applies every built-in and saved selector to the currently visible page in one pass. A message matching multiple presets is only checked once. The same action is available from the sampler panel, Tampermonkey menu, and Gmail's select dropdown.

Keyboard shortcuts (Option+Shift on macOS) are **S** to select all presets on the visible page, **D** to activate Gmail's Delete action for already-selected visible messages, and **N** to open the next older page. Delete does not select messages; it only acts when a visible message is already checked. Shortcuts are ignored while typing in a text field or editable region.


