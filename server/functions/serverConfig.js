// Central toggle for server-side sheet pipeline
// You can override with env var FUNCTIONS_USE_SERVER_SHEETS=true
// Client can also pass a flag in the request body to force it per-call.
module.exports = {
  USE_SERVER_SHEETS_DEFAULT: false,
};

