export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** Underlying provider error, logged on the server only (never sent to the app). */
    public detail?: { status: number; code?: string; message: string },
  ) {
    super(message);
  }
}

export const unauthorized = (message = 'Sign in again.') => new HttpError(401, 'unauthorized', message);
export const badRequest = (code: string, message: string) => new HttpError(400, code, message);
