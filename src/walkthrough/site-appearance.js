import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const skyUrl = new URL('../../assets/location/environments/kloofendal_48d_partly_cloudy_puresky_1k.hdr', import.meta.url).href;

// Sun position (12/7): NOAA general solar position formulas, within about a degree. lon and lat in degrees,
// date a JS Date. Azimuth is clockwise from north, elevation above the horizon, both in radians.
export function solarPosition(lon, lat, date) {
  const rad = Math.PI / 180, year = date.getUTCFullYear();
  const day = (Date.UTC(year, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(year, 0, 0)) / 864e5;
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const g = 2 * Math.PI / 365 * (day - 1 + (hours - 12) / 24);
  const equation = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const declination = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const hourAngle = ((hours * 60 + equation + 4 * lon) / 4 - 180) * rad, phi = lat * rad;
  const elevation = Math.asin(THREE.MathUtils.clamp(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle), -1, 1));
  const azimuth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi)) + Math.PI;
  return { azimuth: (azimuth + 2 * Math.PI) % (2 * Math.PI), elevation };
}
// Today's date in Korea at a clock hour (KST, UTC+9).
export function koreaTime(hour, now = new Date()) {
  const korea = new Date(now.getTime() + 9 * 36e5);
  return new Date(Date.UTC(korea.getUTCFullYear(), korea.getUTCMonth(), korea.getUTCDate(), 0, Math.round(hour * 60)) - 9 * 36e5);
}
// Unit vector toward the sun in the site frame: x east, y up, z south.
export function sunDirection({ azimuth, elevation }) {
  return new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation));
}
// Light by sun height: a low sun is weaker and warmer, the sky fill and haze follow it. Below 4 degrees the
// sun is held at 4 so a late hour in December still reads as daylight.
export function sunLight(elevation) {
  const degrees = Math.max(4, elevation * 180 / Math.PI), high = THREE.MathUtils.smoothstep(degrees, 4, 40);
  return {
    color: new THREE.Color(0xffb27e).lerp(new THREE.Color(0xfff3e2), high),
    intensity: 1.25 + 2.05 * Math.sqrt(high), sky: .5 + .2 * high,
    haze: new THREE.Color(0xbbb6b0).lerp(new THREE.Color(0xaab6c4), high), exposure: .98 - .04 * high,
    skyColor: new THREE.Color(0xdcecff), groundColor: new THREE.Color(0x7a806b),
  };
}
// Night (12/7): a weak cool moon from the south-east, a city-glow sky fill and dark blue haze. Shadows are
// off at night, so the map is not redrawn; lit windows come from the facade shader (FACADE_NIGHT).
export const MOON = { azimuth: 150 * Math.PI / 180, elevation: 38 * Math.PI / 180 };
export function nightLight() {
  return {
    night: true, color: new THREE.Color(0x9fb3d8), intensity: .5, sky: .9,
    skyColor: new THREE.Color(0x45568a), groundColor: new THREE.Color(0x1c2027),
    haze: new THREE.Color(0x1f2738), exposure: 1.05,
  };
}
// Night sky: a small vertical gradient, dark at the zenith with a faint city glow at the horizon.
function nightSkyTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 4; canvas.height = 256;
  const c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
  [[0, '#060a14'], [.3, '#0d1528'], [.46, '#26304a'], [.5, '#3a3c4e'], [.53, '#1d222e'], [1, '#0e1118']].forEach(([at, colour]) => g.addColorStop(at, colour));
  c.fillStyle = g; c.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping; texture.colorSpace = THREE.SRGBColorSpace; texture.name = 'Night sky gradient';
  return texture;
}

// Scope the outdoor look to one render call. Interior controls, model loading and
// quality changes always see their own original scene state between frames.
export function installSiteAppearance(scene, group, invalidate = () => {}) {
  let sky = null, state = 'loading';
  const fallback = new THREE.Color(0xb4cddd);
  // 12/7: haze close to the sky's horizon tone, so distant ground does not end in a pale wall. Its colour and
  // the exposure follow the sun (setSun); a low sun gives a warmer haze.
  const fog = new THREE.Fog(0xaab6c4, 750, 1500);
  let exposure = .95, night = false, nightSky = null;
  new HDRLoader().load(skyUrl, texture => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.name = 'Poly Haven / Kloofendal 48d Partly Cloudy Pure Sky / CC0';
    sky = texture; state = 'ready'; invalidate();
  }, undefined, () => { state = 'fallback'; invalidate(); });

  scene.userData.contextAppearance = renderer => {
    if (!group.visible) return null;
    if (group.userData.surroundingsShadowsDirty) { renderer.shadowMap.needsUpdate=true; group.userData.surroundingsShadowsDirty=false; }
    const previous = {
      background: scene.background, environment: scene.environment, fog: scene.fog,
      backgroundIntensity: scene.backgroundIntensity, backgroundBlurriness: scene.backgroundBlurriness,
      environmentIntensity: scene.environmentIntensity, exposure: renderer.toneMappingExposure,
      localClippingEnabled: renderer.localClippingEnabled,
    };
    const lights = scene.children.filter(object => object.isLight).map(light => [light, light.visible]);
    lights.forEach(([light]) => { light.visible = false; });
    if (night) { nightSky ??= nightSkyTexture(); scene.background = nightSky; scene.environment = nightSky; scene.environmentIntensity = 1; }
    else { scene.background = sky || fallback; if (sky) scene.environment = sky; scene.environmentIntensity = .75; }
    scene.backgroundIntensity = 1; scene.backgroundBlurriness = 0;
    scene.fog = fog; renderer.toneMappingExposure = exposure;
    renderer.localClippingEnabled = previous.localClippingEnabled || Boolean(group.userData.floorCutawayActive);
    return () => {
      scene.background = previous.background; scene.environment = previous.environment; scene.fog = previous.fog;
      scene.backgroundIntensity = previous.backgroundIntensity; scene.backgroundBlurriness = previous.backgroundBlurriness;
      scene.environmentIntensity = previous.environmentIntensity; renderer.toneMappingExposure = previous.exposure;
      renderer.localClippingEnabled = previous.localClippingEnabled;
      lights.forEach(([light, visible]) => { light.visible = visible; });
    };
  };
  return { get state() { return state; }, source: 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky',
    setSun(light) { fog.color.copy(light.haze); exposure = light.exposure; night = Boolean(light.night); invalidate(); },
    // Haze starts just short of what the camera looks at, so a whole-site view of a large complex stays crisp and
    // the haze is complete at the tour camera's 1800 m far plane. Without a call (studio) it stays 750 to 1500 m.
    fitHaze(distance) { fog.near = THREE.MathUtils.clamp(distance * .9, 600, 1300); fog.far = 1800; },
    get haze() { return { near: fog.near, far: fog.far, color: fog.color.getHexString(), night }; } };
}
