Fruit art: the approved Bold Sticker Pop cast as vector layers, turned into textures at runtime.

- index.ts: public interface (cast, rasteriseFruit, spriteFrame, SITUATIONS, veg, vegSvg, vegDefs)
- types.ts: Situation, Cast, FruitTextures
- cast.ts: checks data/art/cast.json, builds a stand-alone SVG for one layer
- raster.ts: draws a layer to a canvas at the device's pixel size; sprite size and anchor
- cast.test.ts: every fruit of the chain has a body and six faces, layers are valid SVG
- blocks.ts: checks data/art/blocks.json (crate, sand: one picture per hits left, a back and a front round the fruit) and rasterises one; blocks.test.ts
- icon.ts: blockIconUrl (a fruit in its block), fruitIconUrl, a fruit with its face as one picture for menus and cards
- veg.ts: checks data/art/veg.json (the power-up vegetables: body, idle/ready/acting faces, effect parts) and builds a vegetable as inline SVG for the DOM (its animation classes are styled by screens)
- veg.test.ts: every power-up has its art, no ground shadow, the effect frame
