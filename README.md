<img src="static/icons/128.png" width="64" alt="">

# Dogear: a reading companion for AO3

A free Chrome extension for [Archive of Our Own](https://archiveofourown.org). It fades the fics you've read, takes you back to the line where you stopped, and turns your month or year into a card you can share.

**[Chrome Web Store](https://chromewebstore.google.com/detail/dogear-reading-companion/jkdklmnbocpfadoholbleihlenakbfhg)** · **[Website](https://dogear-app.pages.dev)** · **[Help](https://dogear-app.pages.dev/help)** · **[Privacy](https://dogear-app.pages.dev/privacy)**

![An example card: 142 stories, 6.2 million words, and a shelf with one book per story](store/1-card.png)

## What it does

| | |
|---|---|
| **Lists** | Stories you've finished fade or disappear. "Not for me" hides a story. New chapters stand out. |
| **Your line** | Keeps the paragraph you're on, and finds it again even if the author edits the chapter. |
| **Your card** | One book per story, colored by fandom. By year or month, in five colors. You choose what shows. |
| **AO3 history** | Can read your own AO3 history page to fill the card on the first day, one page every 5 seconds. |

## Work on the code

1. Run `npm install` and `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `dist` folder.

`npm test` runs the unit tests. `npm run test:e2e` runs the extension in Chrome on copies of AO3's pages. `site/` is the website, and `scripts/store.mjs` redraws the pictures.

## Privacy

Everything stays in your browser. There is no server, no account and no tracking. Dogear runs only on archiveofourown.org.

## License

[GPL-3.0](LICENSE). The font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (OFL). Dogear is unofficial and isn't affiliated with AO3 or the Organization for Transformative Works.

Made by creyz3e.
