import { installFit } from './fit';
import { start } from './game';

installFit();

start().catch((error: unknown) => {
  const box = document.getElementById('loading');
  if (box)
    box.textContent = `Could not start: ${error instanceof Error ? error.message : String(error)}`;
  throw error;
});
