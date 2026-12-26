# First User

An agent that uses your website like real people would before you release it, then shows you on video what went wrong. It works on any website; nothing in it is specific to one project.

```bash
npm install && npx playwright install chromium
npm run demo                             # try it on a shop with planted bugs
node bin/cli.js http://localhost:3000    # test your own site
```

Open the `report.html` it prints. Each problem has a button that jumps the video to that moment.

## Browser button
Test the page you are looking at without typing its address.

1. In Chrome or Edge, open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose the `extension` folder.
2. In this folder, run `npm start` and leave it running. It opens the test browsers and records the videos, which an extension can't do.
3. Open a page and press the First User button.

The helper only listens on your own computer and refuses requests from websites. From the button, live sites are never sent any data and Delete or Pay buttons are never pressed.

## Test users
| | What they do |
|---|---|
| First-time visitor | Tries every button and form on a laptop |
| Phone user | Does the same on a small touch screen |
| Careless user | Sends empty forms, types nonsense, double-clicks |
| Bad connection | Gets slow, failed and empty data |
| Kid | Taps at random, fast, without reading |
| Impatient adult | Presses again, reloads and goes back before things load |
| Careful user | Fills in everything properly, then refreshes to check it was saved |
| Heavy user | Adds many things and checks that they are all there |

Choose some of them with `--users kid,careful`. The kid's choices are random but repeatable: the report gives a `--seed` to replay them.

## Rules: catching behaviour that is wrong but doesn't crash
Some problems never cause an error, such as a 20 second pause using up a whole 3 minute pause. Describe how the app should behave in a rules file. The agent follows the steps with time sped up and records a video.

```json
[{
  "id": "short-pause",
  "rule": "A 20 second pause should not use up the whole 3 minute pause",
  "status": "suggested",
  "steps": [{ "press": "Start focus" }, { "wait": "5m" }, { "press": "Pause" }, { "wait": "20s" }, { "press": "Resume" }, { "wait": "5s" }],
  "expect": { "can_press": "Pause" }
}]
```

```bash
node bin/cli.js http://localhost:3000 --rules rules.json            # check them
node bin/cli.js --rules rules.json --approve short-pause            # yes, that is a bug
node bin/cli.js --rules rules.json --reject short-pause             # no, that is intended
```

**You always decide.** A suggested rule only asks "Is this intended?". An approved rule is reported as a bug when it breaks. A rejected rule is not checked again.

- Steps: `open` a page, `press` a button, `fill` fields (`{ "Email": "a@b.c" }`), `wait` a time such as `20s`, `5m` or `1h`.
- Expect one of: `can_press`, `cannot_press`, `shows`, `does_not_show`.
- A few real seconds pass between steps, so expect `19:5` rather than exactly `20:00`.
- Add `"phone": true` to use a phone screen. Timers that run on a server can't be sped up.

## Tried on real apps
| App | Result |
|---|---|
| [Good Enough](https://github.com/ShirazMK/good-enough) | Found a colour menu that is cut off by the left edge on phones. With a rule: a 20 second pause uses up a whole pause |
| [Semester Planner](https://github.com/ShirazMK/semester-planner) | No problems found. Modules it added were saved and all shown (local copy, without an account) |

## Pages behind a login
```bash
npm run login https://your-site.com                  # sign in in the window that opens, then press Enter in the terminal
node bin/cli.js https://your-site.com --signed-in
```
The browser button offers **Test signed in** once a login is saved.

- **Use a test account.** On localhost, the test users really change things in it, and the videos show what is in it.
- The login is kept in the `logins` folder on this computer and is never committed. It works like a password: don't share it, and delete the file when you are done.
- Logins expire. The test stops and tells you if the site asks to sign in again.
- Sign in with an email and password if you can. Google and some others refuse to sign in from a test browser.
- Links and buttons that sign out are skipped.

## Safety
- On anything but localhost, requests that save or send data are blocked unless you pass `--allow-changes`.
- Buttons that look like Delete, Pay or Log out are skipped unless you pass `--allow-risky`.
- It never leaves the site you give it. Only test sites you are allowed to test.

## Limits
- Websites only, no native phone apps. It does not look inside embedded frames or shadow DOM.
- "Possible" problems are informed guesses. The missing-message checks look for English words.
- `--fail-on high` makes the command fail in a release pipeline when serious problems are found.

## Working on First User
`npm test` runs everything against the demo shop. Stop `npm start` first: the test for the browser button starts its own helper.
