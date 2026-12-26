# First User

An agent that uses your website like real people would before you release it, then shows you on video what went wrong. It works on any website; nothing in it is specific to one project.

```bash
npm install && npx playwright install chromium
npm run demo                             # try it on a shop with planted bugs
node bin/cli.js http://localhost:3000    # test your own site
```

Open the `report.html` it prints. Each problem has a button that jumps the video to that moment.

## Test users
| | What they do |
|---|---|
| First-time visitor | Tries every button and form on a laptop |
| Phone user | Does the same on a small touch screen |
| Careless user | Sends empty forms, types nonsense, double-clicks |
| Bad connection | Gets slow, failed and empty data |

## Tried on real apps
| App | Result |
|---|---|
| [Good Enough](https://github.com/ShirazMK/good-enough) | Found a colour menu that is cut off by the left edge on phones |
| [Semester Planner](https://github.com/ShirazMK/semester-planner) | No problems found, using a local copy without an account |

## Pages behind a login
```bash
npx playwright codegen --save-storage=login.json https://your-site.com   # sign in, then close the window
node bin/cli.js https://your-site.com --session login.json
```
`login.json` gives access to that account. Keep it private and use a test account.

## Safety
- On anything but localhost, requests that save or send data are blocked unless you pass `--allow-changes`.
- Buttons that look like Delete, Pay or Log out are skipped unless you pass `--allow-risky`.
- It never leaves the site you give it. Only test sites you are allowed to test.

## Limits
- Websites only, no native phone apps. It does not look inside embedded frames or shadow DOM.
- "Possible" problems are informed guesses. The missing-message checks look for English words.
- `--fail-on high` makes the command fail in a release pipeline when serious problems are found.
