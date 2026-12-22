
- index.ts: public interface; `panelSchema` is data/settings/panel.json, checked
- types.ts: slider (or toggle: 0/1 switch, bind kind view), section, bind (what a slider changes) and backend types
- schema.ts: parsePanel (version, labels, ranges holding the default, unique ids)
- store.ts: createSettings (saves with the panel version; values saved under another version are dropped): get, set (clamped to range and step), section and full reset, changed values as compact JSON, save and load through a backend, change listeners
- canonical.ts: reads data/tuning/canonical.json; applyCanonical gives the sim or feel tuning at the canonical values; powerSettings gives the Power-ups sliders' values by target (bind kind `power`: "radish.radius" scales that power-up number, "offer.everyMerges" is the merge count)
- path.ts: read and write a number by dotted path; applyPaths scales or sets live tuning from the pristine data
- settings.test.ts: store, reset, persistence, junk saves, schema checks, path helpers
