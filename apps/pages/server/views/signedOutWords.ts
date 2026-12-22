// 095 (D-324; v9's errors.html › Signed out): the page a person lands on after they choose Sign out. Its heading is the same as the
// time-out page's (`SESSION_ENDED_PAGE`, `app.ts`); its paragraph says it was their own doing. The plain start page of someone who was
// never signed in stays the Welcome (`frontDoor.ts`).
export const YOU_SIGNED_OUT = {
  title: "You've been signed out",
  message: "You have signed out. Anything you saved is kept.",
  signIn: "Sign in again",
  /** The mark Sign out leaves for the next visit to the start, said once: its name and how long it lasts, in seconds. */
  mark: "osprey_signed_out",
  markSeconds: 120,
} as const;
