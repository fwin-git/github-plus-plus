# Mozilla reviewer notes

Github++ augments GitHub repository and pull request pages. Start with a public
repository: open its Docs tab, open a Markdown file, and try the Docs search.
Open a pull request with both source and test files and try the separate counts.

Github++ sends repository and file identifiers to GitHub when reading
documentation. Search queries are matched locally. It uses no analytics or
developer-operated server. For authenticated GitHub features, a user can
optionally save a GitHub access token locally; the extension sends it only to
GitHub's API. The local editor keeps drafts in browser storage. The optional
Publish flow sends the edited Markdown to GitHub and opens a reviewable PR
only after user action. To exercise this, use a disposable repo and a
repository-scoped test token with the required permissions.

Confluence Cloud is opt-in. The user enters an Atlassian site in Options and
grants access to that site. The extension queries that configured site using
the browser's Atlassian session. Use a disposable Confluence Cloud test site
and test account; open Docs and try browsing and attaching a test page.
Attachment metadata stays in the browser. No real tokens or accounts are
included in this submission.

The Firefox manifest discloses browsing activity, web content and
authentication data at install time. Optional authenticated workflows still
require the user's token or site setup.
