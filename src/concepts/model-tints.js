// Model materials a theme repaints (names from the GLB). Kept apart from the finish presets
// (src/walkthrough/finishes.js), which own some of the same materials: a theme touches a material
// only for a slot it names, and gives back exactly what it found.

// Palette colours: kept furniture fabrics and the plaster walls; `Regional wall` is the walls of a
// regional structure model (src/walkthrough/theme-surfaces.js).
export const MODEL_TINTS = [[/Oatmeal textile/, 'fabric2'], [/Warm greige panels/, 'fabric'], [/Warm ivory plaster/, 'wall'], [/^Regional wall$/, 'wall']];
// A 집들이's `look` (tour-furniture-spec.js): `wood` doors, skirting and built-ins (168C), `frame`
// window and door frames (on 112A all white joinery, doors included), `kitchen` cabinet fronts,
// `kitchenTall` tall units and the fridge housing, `counter` worktops and the island top.
export const LOOK_TINTS = [[/^168C \/ Smoked oak door$/, 'wood'], [/ \/ Lacquer warm white$/, 'frame'], [/^Draft kitchen \/ front$/, 'kitchen'],
  [/^168C \/ Charcoal lacquer$/, 'kitchenTall'], [/^Draft kitchen \/ stone$|^112A \/ VR polished stone floor$/, 'counter']];

export function createModelTints() {
  // Palette tints keep the first colour they saw (as before 2026-12-07); they never touch textures.
  const originalTints = new Map();
  // Look tints remember what each material held just before a look painted it. A finish preset
  // resets those materials itself (forgetLook), so the next paint starts from the preset's state.
  let lookTinted = new Map();
  return {
    /** Repaints `model` with palette `colors` and a 집들이 `look` (null for none). */
    paint(model, colors, look = null) {
      const seen = new Set();
      model.traverse((object) => {
        if (!object.isMesh || object.userData.surfaceOverride || object.userData.renderBatch) return;
        for (const material of [].concat(object.material)) {
          if (seen.has(material)) continue;
          seen.add(material);
          const tint = MODEL_TINTS.find(([pattern]) => pattern.test(material.name));
          if (tint) {
            if (!originalTints.has(material)) originalTints.set(material, material.color.clone());
            const color = colors?.[tint[1]];
            if (color) material.color.set(color); else material.color.copy(originalTints.get(material));
            continue;
          }
          const joinery = LOOK_TINTS.find(([pattern]) => pattern.test(material.name));
          if (!joinery) continue;
          const value = look?.[joinery[1]];
          if (value) {
            if (!lookTinted.has(material)) lookTinted.set(material, { color: material.color.clone(), map: material.map });
            const before = lookTinted.get(material), map = value.plain ? null : before.map;
            material.color.set(value.color ?? value);
            if (material.map !== map) { material.map = map; material.needsUpdate = true; }
          } else if (lookTinted.has(material)) {
            const before = lookTinted.get(material);
            lookTinted.delete(material);
            material.color.copy(before.color);
            if (material.map !== before.map) { material.map = before.map; material.needsUpdate = true; }
          }
        }
      });
    },
    /** A finish preset just reset the model's materials: nothing is tinted by a look any more. */
    forgetLook() { lookTinted = new Map(); },
  };
}
