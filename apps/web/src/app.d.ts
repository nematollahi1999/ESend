// What the app's own requests carry. No imports here: that keeps `App` global.
declare namespace App {
  interface Locals {
    user?: { id: string; email: string; name: string; emailVerified: boolean };
  }
  interface Error {
    message: string;
    /** Quoted in the log, when something went wrong on the server. */
    id?: string;
  }
}
