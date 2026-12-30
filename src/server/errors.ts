/** An error whose message is safe and useful to show to the person using the app. */
export class AppError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}
export const forbidden = (m = "You don't have access to this.") => new AppError(403, m);
export const notFound = (what: string) => new AppError(404, `${what} was not found. It may have been removed.`);
export const invalid = (field: string, message: string) => new AppError(422, message, { [field]: message });
