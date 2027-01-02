# Sahih al-Bukhari read-aloud (العربية · বাংলা · English)

A static web app: HTML, CSS and JavaScript only. No build step.

## Run on your computer
    python -m http.server 8010
Open http://localhost:8010 (opening index.html by double-click will not load the data).

## Publish
Upload all files to the top level of a GitHub repository, then use GitHub Pages
or import it into Vercel (Framework Preset: Other, no build command).
`vercel.json` is a fallback path for the online voice; GitHub Pages does not have it.

## Voices
All voices are computer-generated (text to speech), not a human recitation.
- Automatic: uses a voice installed on your device if there is one, otherwise Google.
- Online (Google): an unofficial address. It may limit heavy use or stop working.
- Azure (optional): enter your region and key in Reading settings. They are stored
  only in that browser. Never put the key in the files or the repository.

## Data
`data/` was made by `node tools/build_data.js` from
https://github.com/fawazahmed0/hadith-api (repository released under the Unlicense).
- The source gives no book number for some hadiths; these are kept with the
  preceding hadith, so a few near a book boundary may be in the neighbouring book.
- A few numbers have no text in one or more languages.
- Numbering follows the source and may differ from your printed edition.
- The repository's licence may not cover the rights of the original translators.
  Check this before publishing the app publicly or using it commercially.
- Text and book placement have not been checked by a scholar. Verify with a trusted
  printed edition before quoting.

## Word by word and highlighting
- Word meanings are machine translation of single words, fetched from an unofficial Google
  address when requested. They lack context and can be wrong.
- Word highlighting follows the device voice where the browser reports word positions.
  With online voices the timing is estimated.
