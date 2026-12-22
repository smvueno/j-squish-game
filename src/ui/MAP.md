Screens and HUD around the canvas. Milestone 1: score, best, sound button, loading cover, game-over dialog.

- index.ts: public interface (createHud, createTunePanel)
- hud.ts: reads the DOM from index.html, sets score and best, sound button state, shows the game-over dialog (score rolled up by the app, "New best!" sticker pop)
- ui.css: tokens (cards and dialogs share one size scale: `--card-w`, `--card-pad`, `--fs-title/hero/lead/text/label`, `--btn-h (48px)`, `--btn-fs`, `--star-hero/row`, `--pic-card`; colour, radius, timing, font, the play screen's spacing and type scale, safe areas) and the styles for the dialog
- overlays.ts: the one stacking order for everything over the play screen (newest on top, the one under it hidden while covered, closing returns one step, Escape is back); overlays.test.ts
- panel actions may carry a `node` (an element placed in the section, used for the jump-to-level field)
