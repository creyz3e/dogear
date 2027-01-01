<img src="static/icons/128.png" width="64" alt="">

# Dogear: a reading companion for AO3

A free, open source Chrome extension for [Archive of Our Own](https://archiveofourown.org). It fades the fics you've read, takes you back to the line where you stopped, and turns your month or year into a card you can share.

### [Install from the Chrome Web Store](https://chromewebstore.google.com/detail/dogear-reading-companion/jkdklmnbocpfadoholbleihlenakbfhg)

**[Website](https://dogear-app.pages.dev)** · **[Help](https://dogear-app.pages.dev/help)** · **[Privacy](https://dogear-app.pages.dev/privacy)**

![An example card: 142 stories, 6.2 million words, and a shelf with one book per story](store/1-card.png)

## What it does

| | |
|---|---|
| **Lists** | Stories you've finished fade or disappear. "Not for me" hides a story. New chapters stand out. |
| **Your line** | Keeps the paragraph you're on, and finds it again even if the author edits the chapter. |
| **Notes** | Write why you dropped a story or what you loved. Your note shows up with the story, only for you. |
| **Kudos** | If you've left kudos on a story, Dogear asks once if you've read it. |
| **Your card** | One book per story, colored by fandom. By year or month, in six colors. You choose what shows. |
| **AO3 history** | Can read your own AO3 history page to fill the card on the first day, one page every 5 seconds. |

## Install

Works in Chrome on a computer, version 116 or later.

Most people should [add Dogear from the Chrome Web Store](https://chromewebstore.google.com/detail/dogear-reading-companion/jkdklmnbocpfadoholbleihlenakbfhg), which keeps it up to date. To work on the code:

1. Run `npm install` and `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `dist` folder.

`npm test` runs the unit tests. `npm run test:e2e` runs the extension in Chrome on copies of AO3's pages. `site/` is the website, and `scripts/store.mjs` redraws the store pictures (it needs AO3's stylesheet and icons, which aren't included here).

## Privacy

Everything stays in your browser. There is no server, no account and no tracking. Dogear runs only on archiveofourown.org and never asks for your AO3 password. It uses two permissions, `storage` and `unlimitedStorage`, to keep your list.

## Known limits

- It doesn't work on phones, and it can't see stories you download or read elsewhere. You can mark those yourself.
- AO3's history lists stories you opened, not ones you finished, so a card made from it says "opened".
- Uninstalling Dogear deletes your list. Save a backup in Settings first.

## Problems and ideas

[Open an issue](https://github.com/creyz3e/dogear/issues), or add **crey_0** on Discord. For a problem, include a link to the story or list and what you did just before. Please don't write to AO3 about Dogear.

## License

[GPL-3.0](LICENSE). You can use, change and share the code, but if you share a changed version, you have to share its code under the same license.

The font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (OFL). Dogear is unofficial and isn't affiliated with AO3 or the Organization for Transformative Works.

Made by creyz3e.
