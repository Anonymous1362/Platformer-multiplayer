/** Per-entity render state the views read each frame (hit-stop and landing squash). */
export interface EntityFx {
  frozen(id: number): boolean;
  squash(id: number): { readonly sx: number; readonly sy: number };
}
