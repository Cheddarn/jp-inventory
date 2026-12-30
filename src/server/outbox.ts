import "server-only";

export interface Message { userId: string; title: string; body: string; link: string }
/** Notifications waiting for their transaction or batch to be saved. */
export const outboxes = new WeakMap<object, Message[]>();
