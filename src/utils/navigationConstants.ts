// Navigation route names
export const ROUTES = {
  // Main app routes
  CHAT: 'Chat',
  MODELS: 'Models',
  PALS: 'Pals (experimental)',
  BENCHMARK: 'Benchmark',
  SETTINGS: 'Settings',
  APP_INFO: 'App Info',

  // Le PC relié (src/helix)
  ORDINATEUR: 'Mon ordinateur',
  CHATS_PC: 'Chats du PC',
  CODE_PC: 'Code du PC',
  TACHES_PC: 'Tâches du PC',

  // Dev tools route. Only available in debug mode.
  DEV_TOOLS: 'Dev Tools',
} as const;
