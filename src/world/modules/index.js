import {
  buildWhiteHall,
  buildSwimmerGallery,
  buildCommunityPool,
  buildLapPool,
  buildNightBlueHall,
  buildPinkPavilion,
} from './halls.js';
import {
  buildCorridor,
  buildCrouchCurtain,
  buildBarCorridor,
  buildWindowRoom,
  buildRampHall,
  buildStairDescent,
  buildServiceShower,
} from './corridors.js';

export const ROOM_MODULES = {
  whiteHall:      buildWhiteHall,
  swimmerGallery: buildSwimmerGallery,
  communityPool:  buildCommunityPool,
  lapPool:        buildLapPool,
  nightBlueHall:  buildNightBlueHall,
  pinkPavilion:   buildPinkPavilion,
  corridor:       buildCorridor,
  crouchCurtain:  buildCrouchCurtain,
  barCorridor:    buildBarCorridor,
  windowRoom:     buildWindowRoom,
  rampHall:       buildRampHall,
  stairDescent:   buildStairDescent,
  serviceShower:  buildServiceShower,
};
