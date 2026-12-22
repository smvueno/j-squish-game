Local save: one versioned document (`j-squish.save`) in localStorage, with an in-memory fallback.

**Rule: never change the save shape without adding a migration step (in `save.ts`, `STEPS`) and a fixture (in `fixtures.ts`, loaded by `save.test.ts`).** Older saves are migrated step by step; the previous save is copied to `j-squish.backup` first. A save that cannot be read is copied to `j-squish.backup.broken` and the game starts clean. Nothing here throws.

- index.ts: public interface (createStorage)
- save.ts: the Save shape, schema number, migration steps (0 = the old separate keys, 1 = one document, 2 = adds the player log), sanitize, loadSave
- fixtures.ts: every past save shape as stored text
- save.test.ts: fixtures load, round trip, corrupt and newer saves, reset, visit counts
- storage.test.ts: saves and reloads, ignores junk, survives storage that throws, mute defaults to sound on
- one-time hints seen (seen, markSeen)
