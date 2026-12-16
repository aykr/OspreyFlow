// The picking texture kept off every texture unit a program samples (sweep, 13 December 2026, the owner's screen).
//
// Sigma 4.0.6 makes its picking framebuffer's texture with `gl.bindTexture` on whatever texture unit is active at that moment
// (`resetWebGLTexture`, and the 1×1 picking texture), without choosing one. `@sigma/node-image` 4.0.2 leaves the active unit on its own
// atlas's unit (6 and up), and rebinds that unit before a frame only while its atlas holds a picture. So on a graph whose items have no
// picture, the picking texture is left bound on the unit the image layer samples, and every draw of the node program reads the texture
// it is drawing into: Chrome refuses each call ("Feedback loop formed between Framebuffer and active Texture") and no item's shape is
// drawn. This parks the active unit on the last one, which no program here samples, before Sigma can make a texture, and unbinds the
// picking texture from any unit it was left on before the guard was in place.

/** The part of WebGL this needs; a test passes a fake. */
export interface TextureUnits {
  readonly TEXTURE0: number;
  readonly TEXTURE_2D: number;
  readonly TEXTURE_BINDING_2D: number;
  readonly MAX_COMBINED_TEXTURE_IMAGE_UNITS: number;
  activeTexture(unit: number): void;
  bindTexture(target: number, texture: WebGLTexture | null): void;
  getParameter(name: number): unknown;
}

/** The part of Sigma this needs. */
export interface RenderEvents {
  on(event: "beforeRender" | "afterRender", listener: () => void): unknown;
}

/** Unbinds `picking` from every unit it is bound on, then leaves the last unit active. Returns the units it was found on. */
export function freeUnitsOf(gl: TextureUnits, picking: WebGLTexture | null | undefined): number[] {
  const count = Number(gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)) || 8;
  const found: number[] = [];
  if (picking) {
    for (let unit = 0; unit < count; unit += 1) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      if (gl.getParameter(gl.TEXTURE_BINDING_2D) === picking) {
        gl.bindTexture(gl.TEXTURE_2D, null);
        found.push(unit);
      }
    }
  }
  gl.activeTexture(gl.TEXTURE0 + count - 1);
  return found;
}

/** Guards a renderer from the start: frees the units its first frame may have left the picking texture on, and parks the active unit
 * before and after every frame, so a picking texture made in a frame is bound on the parked unit alone. */
export function guardPickingTexture(gl: TextureUnits, renderer: RenderEvents, picking: () => WebGLTexture | null | undefined): void {
  freeUnitsOf(gl, picking());
  const park = (): void => {
    const count = Number(gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)) || 8;
    gl.activeTexture(gl.TEXTURE0 + count - 1);
  };
  renderer.on("beforeRender", park);
  renderer.on("afterRender", park);
}
