# Area folders (step 1a; ADR-160 decisions 4 and 5; 0.7.6 item 9.5)

New front-end code goes in its area's folder from the start. **Existing code stays where it is**: nothing is moved or renamed
(D-112). A page rewritten from scratch may be written here, page by page, with the owner's word.

The one exception is the shell's frame (ADR-163, accepted). Its sign-in, session, headers, forwarder and stream files
move into `shell/server/` by that record's steps. Step 1 moved ten: `headers`, `oidc`, `identity`, `sessionEvents`,
`expressStore`, `forward`, `stream`, `v1`, `valkey` and `loginState`. Each still answers exactly as before, and step 0's
sign-in line holds that.

| Folder | Area | Owner |
| --- | --- | --- |
| `case-workspace/` | Case workspace (Analyse networks) | F2 |
| `load-data/` | Load data | F3 |
| `rules-and-alerts/` | Rules and alerts | F4 |
| `reports/` | Reports | F4 |
| `admin/` | Admin | F4 |
| `shell/` | Home, sign-in with Welcome, Search results, the help index | F1 |

An area folder is laid out as the app is:

- `server/` — the area's routes and view builders (TypeScript; compiled with `server/`, `tsconfig.build.json`);
- `views/` — its templates, searched right after `views/` on the GOV.UK tree (`server/areaFolders.ts`), copied by the build;
- `help-topics.json` — its help topics, which the shell's help index reads as data (each: `slug`, `title`, `audience`, `keywords`, `summary`, `link`; `areas/shell/server/helpIndex.ts` checks every file at start).

Browser modules stay in `modules/` until the first area module needs the asset build to find it (ADR-160; Accepted (adviser, 18 Dec, under D-112 and D-145)).

A file here belongs to its folder's area with no line in `../areas.json`. An import from one area into another (or into the shell)
is checked by `apps/pages/scripts/reachAcross.mjs` (`test/kit/reach-across.test.ts`, RA0): it fails unless the import is on `../reachAcrossAllowed.json` with its reason (0.7.7 step 1b; ADR-160 decision 7), so fix it (move the used part to the common layer) or record it there. **The frame's wall (ADR-163 step 3):** no entry may name a file in `shell/server/`. An area reaches the frame only through the door's entry, `server/door.ts`, and the check fails on an entry naming anything else there (RA11). Shared library parts
(`packages/ux_foundations`) are used from here, never copied here.
