# The design-system packs' contract (0.7.5 foundation, F4 and S1)

A page is written against named components and one frame, never a design system's own classes or files. Every pack
(`packages/themes/<pack>/`) supplies both, and a page changes with no pack.

## The components

One file here per named component, `<name>.json`: the parameters of a sample call (`params`) and the words the component must
show for it (`shows`). Every pack supplies `ui/<name>.njk` with a macro of the same name for every file here, and no other.
`test/kit/pack.test.ts` renders each sample through every pack (S1a: present; S1b: its words; S1c: accessible).

A scripted component (since 1.1.0: `chipSelect`, `toggleButton`, `dialog`) is drawn by the pack as its scripts-off control, with `data-`
attributes that its browser module in `apps/pages/modules/` reads; the module replaces that control (pattern 2). A page that uses one
loads its module in its `scripts` block (`asset('modules/<name>.ts')`); the frame does not load them for every page.

## The frame

Every pack supplies `frame.njk`, which `apps/pages/views/layout.njk` extends. From it a page gets:

- the blocks `title`, `band` (the window's width under the context bar and before the main landmark: Load data's strip, FE9),
  `content`, `page_data` and `scripts`;
- from the render's context: the skip link to `#main`; the marking strip (`frameMarking`, else `frame.markingFloor`); the header,
  with the service's name, never the product's (REQ-062); the places (`framePlaces.links`, the current one marked); the wider
  list's links; the account link and the sign-out form (a POST with the anti-forgery token, which works with scripts off); the
  phase banner; the context banner (`framePlaces.banner`); the one main landmark; and the footer with the statements' links;
- **the case bar** (0.7.5 batch 8, the owner's ruling R50 B): inside the main landmark and before the `content` block, so above the
  page's heading, the frame includes the pack-neutral partial `case-bar.njk` (`apps/pages/views/`). It draws only when the render
  holds `caseBar` (`apps/pages/server/caseBar.ts` adds it to a case page's own render, never to a refusal): "Search this case" (a
  GET form to `/cases/search`, the page's search landmark), Search, "Ask AI about this case" with the AI mark (`ui/aiMark.njk`),
  and the sentence that answers are suggested by AI. A pack draws the partial as it is; it supplies the components it names
  (`textField`, `button`, `aiMark`).
- **Since group 4, the context bar** (`apps/pages/views/context-bar.njk`, FRAME_SKETCH_v3 layer 5), which now holds the case bar's
  half (`case-bar.njk`): Where you are, then a one-line search, its label shown beside the box. Both bars draw that search with the
  pack's `barSearch` (label, box, a secondary Search button; a hint read only by a screen reader), and the case's half with `aiMark`.
- **Since UX foundations 3.0.0, the frame as the frozen v9 prototype draws it** (adviser hand-off 045, item 2): the marking strip; the
  organisation bar (the deployment's organisation, its initials, and at its right the deployment's own words: "Preview organisation" and
  "Preview: synthetic data only" only on the deployment whose `appearance` sets them); the service navigation (the service's name and its
  phase's tag, the places in the order Analyse networks, Load data, Rules and alerts, Admin, each only where the person's rights open it,
  then Your account and Sign out; no Search); then the row under the navigation (`context-bar.njk`): Where you are, About this case inside
  a case, the Search (`frame-search.njk`, the library's `searchAskBar`, a GET form that works with scripts off, drawn at every width as
  v9's joined control: a wide box with its placeholder and the green Search attached, its label for a screen reader alone; adviser 046),
  and Ask AI with the Ask safeguards guide inside a case; Hide (UX-27). With a script the row is pinned under the navigation; with scripts
  off it is in the page, its Search with it.
