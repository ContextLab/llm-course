/** An error with a machine-readable type. In a file of its own so that the browser client can use it without importing dataClient (which imports the browser client). */
export class ApiError extends Error {
  type: string;
  constructor(type: string, message: string) {
    super(message);
    this.type = type;
    this.name = "ApiError";
  }
}
