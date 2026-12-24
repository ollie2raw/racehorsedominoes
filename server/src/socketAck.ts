export type AckCallback<T> = ((payload: T) => void) | undefined;

export function sendAck<T>(ack: AckCallback<T> | unknown, payload: T): void {
  if (typeof ack === "function") {
    (ack as (payload: T) => void)(payload);
  }
}
