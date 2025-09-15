// Toggle to route sheet generation to server
// Default is FALSE so client uploads unless explicitly enabled.
// Set REACT_APP_USE_SERVER_SHEETS=true to use server pipeline.
export const USE_SERVER_SHEETS = String(process.env.REACT_APP_USE_SERVER_SHEETS || 'true').toLowerCase() === 'true';
