/**
 * Compatibility entry: the Host half now lives in `host.js` so a running Host
 * process picks up a changed module (Node caches ESM by resolved URL, so a new
 * file name is what forces a fresh load without restarting the application).
 */
export * from './host.js'
