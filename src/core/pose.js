// Fighter poses and forward kinematics. Pure: no DOM.
// Angles are degrees from straight down; positive swings toward the facing
// side. A limb is [upper angle, bend], the lower part at upper + bend.

export const BONES = { thigh: 22, shin: 22, upper: 14, fore: 13, torso: 27, head: 8 };

const base = {
  lean: 6,
  backArm: [28, 105], frontArm: [48, 95],
  backLeg: [-16, -8], frontLeg: [18, -14],
};

/** Pose for a state at time t (seconds in state) and attack time. */
export function poseFor(state, t, atkT = 0) {
  const P = JSON.parse(JSON.stringify(base));
  const breathe = Math.sin(t * 4) * 3;
  switch (state) {
    case 'idle':
      P.backArm[1] += breathe; P.frontArm[1] -= breathe; P.bob = Math.sin(t * 4) > 0 ? 1 : 0; break;
    case 'walk': {
      const s = Math.sin(t * 10);
      P.backLeg = [-4 - 22 * s, -10 - 14 * Math.max(0, -s)];
      P.frontLeg = [4 + 22 * s, -10 - 14 * Math.max(0, s)];
      P.bob = Math.abs(Math.sin(t * 10)) > .7 ? 1 : 0; break;
    }
    case 'jump':
      P.backLeg = [42, -100]; P.frontLeg = [70, -110]; P.backArm = [70, 80]; P.frontArm = [100, 60]; P.air = true; break;
    case 'crouch':
      P.backLeg = [60, -130]; P.frontLeg = [80, -125]; P.lean = 24; break;
    case 'punch': {
      const k = Math.min(1, atkT / .08) * (atkT < .18 ? 1 : Math.max(0, 1 - (atkT - .18) / .1));
      P.frontArm = [48 + (92 - 48) * k, 95 * (1 - k)]; P.lean = 6 + 8 * k; P.frontLeg = [26, -16]; break;
    }
    case 'kick': {
      const k = Math.min(1, atkT / .12) * (atkT < .26 ? 1 : Math.max(0, 1 - (atkT - .26) / .14));
      P.frontLeg = [18 + (92 - 18) * k, -14 * (1 - k)]; P.lean = 6 - 22 * k; P.backArm = [10, 70]; P.frontArm = [30, 80];
      P.backLeg = [-12, -6]; break;
    }
    case 'hit':
      P.lean = -18; P.backArm = [-30, -20]; P.frontArm = [-10, -30]; P.backLeg = [-24, -6]; P.frontLeg = [6, -10]; break;
  }
  return P;
}

const deg = Math.PI / 180;
const limb = (o, [a, k], l1, l2, face) => {
  const j = [o[0] + Math.sin(a * deg) * l1 * face, o[1] + Math.cos(a * deg) * l1];
  const e = [j[0] + Math.sin((a + k) * deg) * l2 * face, j[1] + Math.cos((a + k) * deg) * l2];
  return [o, j, e];
};

/**
 * Joint positions relative to the feet point (x right, y down, ground at 0),
 * scaled by u, for facing 1 (right) or -1 (left). The hip sits so the lower
 * foot touches the ground unless the pose is airborne.
 */
export function skeleton(P, u, face) {
  const B = Object.fromEntries(Object.entries(BONES).map(([k, v]) => [k, v * u]));
  const legs0 = [limb([0, 0], P.backLeg, B.thigh, B.shin, face), limb([0, 0], P.frontLeg, B.thigh, B.shin, face)];
  const drop = P.air ? B.thigh + B.shin : Math.max(legs0[0][2][1], legs0[1][2][1]);
  const hip = [0, -drop + (P.bob || 0) * u];
  const lean = P.lean * deg;
  const sh = [hip[0] + Math.sin(lean) * B.torso * face, hip[1] - Math.cos(lean) * B.torso];
  const head = [sh[0] + Math.sin(lean) * (B.head + 2 * u) * face, sh[1] - (B.head + 2 * u)];
  return {
    hip, sh, head, r: B.head,
    backLeg: limb(hip, P.backLeg, B.thigh, B.shin, face),
    frontLeg: limb(hip, P.frontLeg, B.thigh, B.shin, face),
    backArm: limb(sh, P.backArm, B.upper, B.fore, face),
    frontArm: limb(sh, P.frontArm, B.upper, B.fore, face),
  };
}
