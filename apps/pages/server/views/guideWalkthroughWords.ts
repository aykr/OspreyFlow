/** The walkthrough page's own words (scenario WK). The walkthrough's text is `DEMO_GUIDE.md` part 1's, never written here. */
export const GUIDE_WALKTHROUGH_WORDS = {
  title: "Walkthrough: the Prison Intelligence demo",
  // Cowork 021 (the owner's choice, 13 December 2026): under Help for everyone, as a worked example.
  lede:
    "This is a worked example: every part of the service, step by step, on the synthetic Prison Intelligence demo data. Each step has a picture whose numbered boxes match the step's numbers. On an install without the demo data, the pictures show what the steps look like, not your own data.",
  contents: "Parts of the walkthrough",
  back: "Back to Help",
} as const;

/** The link to it, on Help and on How this works. */
export const GUIDE_WALKTHROUGH_LINK = { text: GUIDE_WALKTHROUGH_WORDS.title, href: "/help/walkthrough" } as const;
