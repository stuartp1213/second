// The skeleton every body is built round, and what each piece of him is called.
// Rest pose: origin at the hips, x to his right, y up, facing -z, arms held out a little.
const { sin, cos, PI } = Math, ARM = 35 * PI / 180, LEG = 6 * PI / 180;
export const B = { HEAD: 0, CHEST: 1, HIPS: 2, UAL: 3, UAR: 4, FAL: 5, FAR: 6, THL: 7, THR: 8, SHL: 9, SHR: 10, FTL: 11, FTR: 12 }, BONES = 13; // bones, in the order the skinning texture holds them
export const REST = { arm: [sin(ARM), -cos(ARM)], leg: [sin(LEG), -cos(LEG)], chest: [0, 0.48, 0], head: [0, 0.71, 0], shoulder: [0.215, 0.48], hip: [0.1, -0.04], uarm: 0.32, farm: 0.285, thigh: 0.44, shin: 0.42, ankle: 0.09 };
const S = REST.shoulder, H = REST.hip, aD = REST.arm, lD = REST.leg, arm = (t) => [S[0] + aD[0] * t, S[1] + aD[1] * t, 0], leg = (t) => [H[0] + lD[0] * t, H[1] + lD[1] * t, 0]; // for his right-hand side
export const BIND = (() => { const m = ([x, y, z]) => [-x, y, z], s = arm(0), e = arm(REST.uarm), h = leg(0), k = leg(REST.thigh), f = leg(REST.thigh + REST.shin); return [REST.head, REST.chest, [0, 0, 0], m(s), s, m(e), e, m(h), h, m(k), k, m(f), f]; })();
// The numbers tools/figure/build.py writes beside every point.
export const PART = { BODY: 0, GLOVE: 1, SHOE: 2, FACE: 3, HELMET: 4, MASK: 5, EYE: 6, STRAP: 9, CLIP: 11, HAIR: 12, NECK: 13, ARM: 15, SOCK: 16, BELT: 17, LEG: 18, PANTS: 19 };
// What he can turn up in. id: how the paint knows it. The rest is where cloth ends, down the arm, down the leg, or up from the hips.
export const FITS = {
  football: { id: 0, sleeve: 0.148, under: 0.262, sock: 0.715 },
  rugby: { id: 1, sleeve: 0.2, shorts: 0.225, sock: 0.53, hem: -0.05, neck: 0.074, dip: 1.6 },
  soccer: { id: 2, sleeve: 0.215, shorts: 0.32, sock: 0.52, hem: -0.085, neck: 0.073, dip: 1.9 },
};
export const VEE = [0.47, 1.12]; // the front of the football collar: its lowest point, and how steeply it climbs
export const FOOTX = leg(REST.thigh + REST.shin)[0], SOLEY = leg(REST.thigh + REST.shin)[1] - REST.ankle;
