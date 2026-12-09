export class Refusal extends Error {
  constructor(reason, detail) {
    super(detail);
    this.reason = reason;
  }
}

export function refuse(reason, detail) {
  throw new Refusal(reason, detail);
}
