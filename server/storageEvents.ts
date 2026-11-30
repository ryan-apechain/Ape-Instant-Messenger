import { EventEmitter } from "node:events";
// Internal notifications carry identifiers, never credentials or request bodies.
// HTTP/WebSocket adapters hydrate and authorize each recipient separately.
export const storageEvents = new EventEmitter();
