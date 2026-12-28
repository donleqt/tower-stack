# Pre-flight before public

Sweep everything a stranger can reach (files, full history, pull request and
issue text, attachments, the built artifact) for secrets, private names and
personal email. Report it; the user decides whether to go.

- A squash merge is authored with the account's primary email unless the
  host's "keep my email private" setting is on.
- A history rewrite leaves the old commits reachable from merged pull request
  pages. Only a fresh repository is a clean cut.

Afterwards, check as a logged-out visitor.
