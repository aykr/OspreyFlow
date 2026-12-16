/**
 * "Names, never ids" on the Domain model page (0.7.5; the owner's ruling of 13 December 2026): wherever the Conduit's model, versions
 * and make-live reads give a person's display name (`created_by_name`, `made_live_by_name`), the page says the name; the reader is
 * "you"; and where the Conduit gives no name the page says "another person". No account id is drawn in any of the three places.
 *
 * Which test fails if it is broken (rule 12):
 *   - the draft's holder drawn as an id on the Model page                  -> MN1
 *   - a version's person drawn as an id in the history, or on the Versions box -> MN2
 *   - the make-live page's "opened by" drawn as an id                      -> MN3
 *   - an unnamed person drawn as their id, not as "another person"         -> MN4
 *   - the reader not "you"                                                  -> MN5
 */
import { afterEach, describe, expect, it } from "vitest";

import type { FakeModel } from "../support/fakeConduit.js";
import { DATASET, person, textOf, world } from "../support/studioWorld.js";
import type { World } from "../support/studioWorld.js";

const open: World[] = [];
afterEach(async () => {
  while (open.length > 0) await open.pop()?.stop();
});

const ME = "alice-1";
const ELSE = "acct-7f3a-bob";
const LIVE_BY = "acct-91c2-carol";
const MODEL = `/studio/model?dataset=${DATASET}`;

function model(over: Partial<FakeModel>): FakeModel {
  return {
    dataset_id: DATASET, version: 2, state: "draft", packs: {}, extensions: [], reference_lists: [],
    created_at: "2026-11-20T09:30:00Z", created_by: ELSE, made_live_at: null, made_live_by: null, reverted_from: null, revision: "rev-1", ...over,
  };
}
const LIVE = (over: Partial<FakeModel> = {}): FakeModel =>
  model({ version: 1, state: "live", made_live_at: "2026-11-01T10:00:00Z", made_live_by: LIVE_BY, created_by: LIVE_BY, ...over });

async function make(draft: FakeModel, live: FakeModel): Promise<World> {
  const w = await world(person({ id: ME }), [], { tree: "govuk" });
  open.push(w);
  w.conduit.models.set(DATASET, { live, draft });
  return w;
}

const NAMED = (): Promise<World> => make(model({ created_by_name: "Bob Brown" }), LIVE({ made_live_by_name: "Carol Clarke", created_by_name: "Carol Clarke" }));

describe("the Domain model page says people by name, never by id", () => {
  it("MN1: the draft is held by the person's name", async () => {
    const w = await NAMED();
    const text = textOf((await w.get(MODEL)).text);
    expect(text).toContain("Bob Brown");
    expect(text).not.toContain(ELSE);
  });

  it("MN2: the live version and the history name who made each live", async () => {
    const w = await NAMED();
    const page = textOf((await w.get(MODEL)).text);
    expect(page).toContain("by Carol Clarke");
    expect(page).not.toContain(LIVE_BY);
    const history = textOf((await w.get(`${MODEL}&view=versions`)).text);
    expect(history).toContain("Carol Clarke");
    expect(history).not.toContain(LIVE_BY);
  });

  it("MN3: Make live says who opened the draft by name", async () => {
    const w = await NAMED();
    const text = textOf((await w.get(`${MODEL}&view=make-live`)).text);
    expect(text).toContain("opened by Bob Brown");
    expect(text).not.toContain(ELSE);
  });

  it("MN4: a person the Conduit has no name for is 'another person', not their id", async () => {
    const w = await make(model({}), LIVE());
    for (const path of [MODEL, `${MODEL}&view=versions`, `${MODEL}&view=make-live`]) {
      const text = textOf((await w.get(path)).text);
      expect(text, path).not.toContain(ELSE);
      expect(text, path).not.toContain(LIVE_BY);
    }
    expect(textOf((await w.get(`${MODEL}&view=make-live`)).text)).toContain("opened by another person");
  });

  it("MN5: the reader is 'you', whatever the Conduit names them", async () => {
    const w = await make(model({ created_by: ME, created_by_name: "Alice Anderson" }), LIVE());
    const text = textOf((await w.get(`${MODEL}&view=make-live`)).text);
    expect(text).toContain("opened by you");
    expect(text).not.toContain("Alice Anderson");
  });
});
