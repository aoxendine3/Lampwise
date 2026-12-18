# Security policy

Sophia Labs runs on your own computer. It listens only on `127.0.0.1`, rejects requests from other web pages, keeps
learner data in a folder only your user account can read (on macOS), and checks every downloaded runtime against a
published SHA-256 checksum before use. What it sends over the internet, and when, is listed on the
[privacy page](https://aoxendine3.github.io/sophia-labs/privacy.html).

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

1. Open the [Security tab](https://github.com/aoxendine3/sophia-labs/security) of this repository.
2. Choose **Report a vulnerability** and describe the problem, the version, and how to reproduce it.

We aim to reply within 7 days and to ship a fix, or a clear plan, within 30 days for confirmed problems.

## Supported versions

Only the [latest release](https://github.com/aoxendine3/sophia-labs/releases/latest) receives security fixes.
To update, download the latest installer from the releases page and install it over the old version; your data is kept.
