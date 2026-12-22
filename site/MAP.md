The landing page at the site root. `tools/build-site.mjs` fills the `{{...}}` slots.

- index.html: the page, with its styles
- llms.txt, sitemap.xml: for search engines and AI crawlers
- root-sw.js: removes the old worker that sat at the root
- site.json: the public addresses
- assets/fonts: Fredoka, latin only, SIL OFL (same file as J-FRUITS)
- assets/shots, assets/og.jpg: pictures of the game, made by `node tools/site-shots.mjs`
- assets/video: the gameplay video and its poster, made by `npm run site:video`
