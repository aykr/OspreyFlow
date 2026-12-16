/**
 * The picking texture is never left bound on a texture unit a program samples (sweep, 13 December 2026: on Fenwick Moor's graph Chrome
 * refused every draw of the node program, "Feedback loop formed between Framebuffer and active Texture", and no item's shape was drawn).
 *
 * Sigma 4.0.6 binds its picking texture on whatever unit is active; `@sigma/node-image` leaves unit 6 active and rebinds it only while its
 * atlas holds a picture. PT1 to PT3 drive `pickingTextureGuard.ts` with a fake WebGL that keeps a binding per unit, as WebGL does.
 */
import { describe, expect, it } from "vitest";

import { freeUnitsOf, guardPickingTexture } from "../modules/graph/pickingTextureGuard.js";
import type { RenderEvents, TextureUnits } from "../modules/graph/pickingTextureGuard.js";

const UNITS = 32;
const IMAGE_UNIT = 6;

class FakeGL implements TextureUnits {
  readonly TEXTURE0 = 0x84c0;
  readonly TEXTURE_2D = 0x0de1;
  readonly TEXTURE_BINDING_2D = 0x8069;
  readonly MAX_COMBINED_TEXTURE_IMAGE_UNITS = 0x8b4d;
  active = 0;
  readonly bound = new Map<number, unknown>();
  activeTexture(unit: number): void {
    this.active = unit - this.TEXTURE0;
  }
  bindTexture(_target: number, texture: WebGLTexture | null): void {
    this.bound.set(this.active, texture);
  }
  getParameter(name: number): unknown {
    if (name === this.MAX_COMBINED_TEXTURE_IMAGE_UNITS) return UNITS;
    if (name === this.TEXTURE_BINDING_2D) return this.bound.get(this.active) ?? null;
    return undefined;
  }
}

class FakeRenderer implements RenderEvents {
  readonly listeners: Record<string, (() => void)[]> = { beforeRender: [], afterRender: [] };
  on(event: "beforeRender" | "afterRender", listener: () => void): this {
    this.listeners[event]?.push(listener);
    return this;
  }
  /** A frame as Sigma 4.0.6 renders one: beforeRender, then a resize that makes the picking texture on the active unit, then the
   * image layer (which leaves its own unit active, binding nothing while its atlas is empty), then afterRender. */
  frame(gl: FakeGL, picking: object): void {
    for (const l of this.listeners["beforeRender"] ?? []) l();
    gl.bindTexture(gl.TEXTURE_2D, picking as WebGLTexture);
    gl.activeTexture(gl.TEXTURE0 + IMAGE_UNIT);
    for (const l of this.listeners["afterRender"] ?? []) l();
  }
}

describe("the picking texture is kept off the units a program samples", () => {
  it("PT1: unguarded, a second frame leaves the picking texture on the image layer's unit (the fault, as Sigma and node-image make it)", () => {
    const gl = new FakeGL();
    const renderer = new FakeRenderer();
    const picking = {};
    renderer.frame(gl, picking);
    renderer.frame(gl, picking);
    expect(gl.bound.get(IMAGE_UNIT)).toBe(picking);
  });

  it("PT2: guarded, no frame leaves the picking texture on any unit but the parked one, the last", () => {
    const gl = new FakeGL();
    const renderer = new FakeRenderer();
    const picking = {};
    guardPickingTexture(gl, renderer, () => picking);
    for (let i = 0; i < 3; i += 1) renderer.frame(gl, picking);
    const holding = [...gl.bound.entries()].filter(([, t]) => t === picking).map(([u]) => u);
    expect(holding).toEqual([UNITS - 1]);
  });

  it("PT3: a picking texture the first frame left on the image layer's unit, before the guard, is unbound there and nowhere else", () => {
    const gl = new FakeGL();
    const picking = {};
    const atlas = {};
    gl.activeTexture(gl.TEXTURE0 + IMAGE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, picking as WebGLTexture);
    gl.activeTexture(gl.TEXTURE0 + 2);
    gl.bindTexture(gl.TEXTURE_2D, atlas as WebGLTexture);
    expect(freeUnitsOf(gl, picking as WebGLTexture)).toEqual([IMAGE_UNIT]);
    expect(gl.bound.get(IMAGE_UNIT)).toBeNull();
    expect(gl.bound.get(2)).toBe(atlas);
    expect(gl.active).toBe(UNITS - 1);
  });
});
