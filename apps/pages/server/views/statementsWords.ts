/**
 * The words of the statements page (slice GF1, question 3 (a)): copied from the React workspace's two static files,
 * `apps/workspace/public/accessibility-statement.html` and `cookies.html`, which stay as they are for the workspace and leave
 * with it (invariant I22). `test/govuk/frame.test.ts` (FR9) holds each heading and paragraph here to the file it came from.
 * A deployment's own statements are a later part's (AD4e, the wider list), not this one's.
 *
 * Until the planned independent accessibility audit the page carries holding lines, not the files' "TODO" (cowork 043, the owner,
 * 14 December 2026): the page is public. The cookies line promises nothing about which cookies are set, because this build sets
 * more than the sign-in's own (the map's base and the timeline's view are remembered too).
 */
export const STATEMENTS_WORDS = {
  accessibility: { heading: "Accessibility statement", body: ["An accessibility statement will be published after the planned independent accessibility audit."] },
  cookies: { heading: "Cookies", body: ["A cookies statement will be published with the accessibility statement."] },
} as const;
