// The values her shaders share (time, light, pose, sliders). As three makes them, each is written again for every single part in every picture, and with some hundred parts that took longer than the drawing. In the group "render" they are written once for a whole picture. Only what differs from part to part (onObjectUpdate) must not be made here.
import { renderGroup, uniform as one, uniformArray as many } from 'three/tsl';
export const uniform = (...a) => one(...a).setGroup(renderGroup),
  uniformArray = (...a) => many(...a).setGroup(renderGroup);
