import panelJson from '../../data/settings/panel.json';
import { parsePanel } from './schema';

export { parsePanel } from './schema';
export { applyCanonical, canonicalValues, parseCanonical, powerSettings } from './canonical';
export { createSettings, type Settings } from './store';
export { applyPaths, readPath, writePath, type Mode } from './path';
export type { Bind, PanelSchema, SectionDef, SettingsBackend, SliderDef } from './types';

/** The tuning panel's sections and sliders, from data/settings/panel.json. */
export const panelSchema = parsePanel(panelJson);
