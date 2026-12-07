/**
 * The crowd on screen, for the sound (RF-3D-04): the 3D view publishes its stands (where they are, how big, how
 * full) and their live excitement once per repaint; three/audio reads them to place one voice per nearby stand.
 * One crowd at a time (one live view); without one (the 2D map, a menu) the sound keeps its single crowd bed.
 */

let current = null;

/** `crowd`: { owner, sources: [{ x, y, z, seats, share }] (world metres, y up), fill, levels, leave, cheer, homeCarIds }. */
export const publishCrowd = (crowd) => {
  current = crowd;
};

/** Forget the published crowd if `owner` published it. */
export const clearCrowd = (owner) => {
  if (current && current.owner === owner) current = null;
};

export const currentCrowd = () => current;
