// Where a plan picture sits in model metres, so furniture can be drawn on it.
// The pictures are the catalog plan previews the map app shows under a 동·호수 (112A and 168C:
// assets/house-tours/plans/, regional units: assets/location/regional-complexes/<단지>/previews/).
// plan-image-boxes.json holds each picture's size and the pixel box its unit fills
// (tools/house-tours/plan_image_boxes.py); that box is laid on the model bounds, x and z each
// with its own scale, so the picture's outer walls meet the model's.
import boxes from './plan-image-boxes.json' with { type: 'json' };

/** Plan keys (src/walkthrough/variants.js) that have a plan picture. */
export const PLAN_IMAGE_KEYS = Object.keys(boxes);
/**
 * The whole picture as an SVG <image> rectangle in metres for a model with `bounds`
 * ([x0, z0, x1, z1]), or null when the plan has no picture. `viewBox` is the model bounds.
 */
export function planImageFrame(planKey, bounds) {
  const entry = boxes[planKey];
  if (!entry || !bounds) return null;
  const [x0, z0, x1, z1] = bounds, [left, top, right, bottom] = entry.box, [width, height] = entry.size;
  const sx = (x1 - x0) / (right - left), sz = (z1 - z0) / (bottom - top);
  return { x: x0 - left * sx, y: z0 - top * sz, width: width * sx, height: height * sz, viewBox: [x0, z0, x1 - x0, z1 - z0] };
}
