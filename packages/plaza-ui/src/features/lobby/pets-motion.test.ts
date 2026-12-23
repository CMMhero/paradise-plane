import { describe, expect, test } from "vite-plus/test";
import { angleDiff } from "./ease";
import { petStateAt, planOf, ROOM_PETS, SEGMENT_MS, createPetState, type RoomPet } from "./pets";
import { createPetMotion, petMotionAt } from "./pets-motion";
import { blink, breath, buildOf, createRig, earFlick, gaze, poseInto, R, RIG_SIZE } from "./pets-rig";

const K0 = Math.floor(Date.UTC(2026, 11, 20, 3) / SEGMENT_MS);
const pets = (...ids: string[]): RoomPet[] => ROOM_PETS.filter((pet) => ids.includes(pet.id));

describe("the body is a function of the clock", () => {
  test("seeking into the middle gives the same body as playing up to it", () => {
    for (const pet of ROOM_PETS) {
      const played = createPetMotion();
      const at = (K0 + 2) * SEGMENT_MS + 5_123;
      for (let t = at - 20_000; t <= at; t += 33) petMotionAt(pet, t, played);
      petMotionAt(pet, at, played);
      // Somewhere else entirely first, then straight there.
      const sought = createPetMotion();
      petMotionAt(pet, at + 9_000_000, sought);
      petMotionAt(pet, at, sought);
      expect(sought.heading, pet.id).toBe(played.heading);
      expect([...sought.rig], pet.id).toEqual([...played.rig]);
      expect([...sought.feet], pet.id).toEqual([...played.feet]);
    }
  });

  test("nothing pops: joints, heading and feet move a little every frame, through every pose and seam", () => {
    const m = createPetMotion();
    const s = createPetState();
    const pops: string[] = [];
    for (const pet of ROOM_PETS) {
      const size = buildOf(pet).size;
      let last: { rig: number[]; heading: number; feet: number[] } | null = null;
      for (let t = K0 * SEGMENT_MS; t < (K0 + 30) * SEGMENT_MS; t += 16) {
        petStateAt(pet, t, s);
        petMotionAt(pet, t, m);
        const feet = [0, 1, 2, 3].flatMap((i) => [
          s.x + m.feet[i * 3]! * size,
          s.y + (m.feet[i * 3 + 1]! - m.feet[i * 3 + 2]!) * size,
        ]);
        if (last) {
          const at = () => `${pet.id} ${s.pose} at ${t - K0 * SEGMENT_MS}`;
          for (const j of [R.hipZ, R.shoZ, R.headZ, R.headF, R.shift, R.lift])
            if (Math.abs(m.rig[j]! - last.rig[j]!) > 1.4) pops.push(`${at()} joint ${j}`);
          for (const j of [R.bend, R.headYaw, R.headRoll, R.tailUp])
            if (Math.abs(m.rig[j]! - last.rig[j]!) > 0.36) pops.push(`${at()} angle ${j}`);
          if (Math.abs(angleDiff(last.heading, m.heading)) > 0.35) pops.push(`${at()} heading`);
          for (let i = 0; i < 4; i++)
            if (Math.hypot(feet[i * 2]! - last.feet[i * 2]!, feet[i * 2 + 1]! - last.feet[i * 2 + 1]!) > 14)
              pops.push(`${at()} foot ${i}`);
        }
        last = { rig: [...m.rig], heading: m.heading, feet };
      }
    }
    expect(pops).toEqual([]);
  }, 30_000);
});

describe("feet", () => {
  test("a foot on the ground stays put in the room while the body walks, trots or runs over it", () => {
    const m = createPetMotion();
    const s = createPetState();
    for (const pet of pets("mochi", "bolu", "kopral", "baut")) {
      const size = buildOf(pet).size;
      let stood = 0;
      let slid = 0;
      let moved = 0;
      for (let k = K0; k < K0 + 60; k++) {
        for (const leg of planOf(pet, k).legs) {
          if (leg.points.length < 2) continue;
          let last: number[] | null = null;
          // From once the first step has blended in.
          for (let t = k * SEGMENT_MS + leg.from + 300; t < k * SEGMENT_MS + leg.to - 20; t += 16) {
            petStateAt(pet, t, s);
            petMotionAt(pet, t, m);
            const now = [0, 1, 2, 3].flatMap((i) => [
              s.x + m.feet[i * 3]! * size,
              s.y + m.feet[i * 3 + 1]! * size,
              m.feet[i * 3 + 2]!,
            ]);
            if (last)
              for (let i = 0; i < 4; i++) {
                if (now[i * 3 + 2]! > 0 || last[i * 3 + 2]! > 0) continue;
                stood++;
                slid = Math.max(slid, Math.hypot(now[i * 3]! - last[i * 3]!, now[i * 3 + 1]! - last[i * 3 + 1]!));
              }
            last = now;
            moved++;
          }
        }
      }
      expect(moved, pet.id).toBeGreaterThan(300);
      expect(stood, pet.id).toBeGreaterThan(300);
      expect(slid, pet.id).toBeLessThan(0.01);
    }
  });

  test("the body faces the way it walks", () => {
    const m = createPetMotion();
    const a = createPetState();
    const b = createPetState();
    for (const pet of ROOM_PETS)
      for (let k = K0; k < K0 + 40; k++)
        for (const leg of planOf(pet, k).legs) {
          if (leg.points.length !== 2) continue;
          const t = k * SEGMENT_MS + (leg.from + leg.to) / 2;
          petStateAt(pet, t, a);
          petStateAt(pet, t + 30, b);
          petMotionAt(pet, t, m);
          expect(Math.abs(angleDiff(m.heading, Math.atan2(b.y - a.y, b.x - a.x))), `${pet.id} ${k}`).toBeLessThan(0.05);
        }
  });
});

describe("the small signals", () => {
  test("are bounded, brief and at rest when the clock stands at 0", () => {
    expect(earFlick(0)).toBe(0);
    expect(breath(0, "sleep")).toBe(0);
    expect(blink(0)).toBe(1);
    expect(gaze(0, 5, 2_000, 200)).toBe(0);
    let flicking = 0;
    let shut = 0;
    let turning = 0;
    for (let t = 10; t < 42_000; t += 10) {
      if (earFlick(t) > 0) flicking++;
      if (blink(t) < 1) shut++;
      const g = gaze(t, 5, 2_000, 200);
      expect(Math.abs(g)).toBeLessThanOrEqual(1);
      if (Math.abs(gaze(t + 10, 5, 2_000, 200) - g) > 1e-9) turning++;
      expect(Math.abs(gaze(t + 10, 5, 2_000, 200) - g)).toBeLessThan(0.2);
    }
    expect(flicking).toBeGreaterThan(50);
    expect(flicking).toBeLessThan(600);
    expect(shut).toBeGreaterThan(100);
    expect(shut).toBeLessThan(400);
    // It mostly stares; the head moves in quick turns.
    expect(turning).toBeLessThan(4_200 * 0.12);
  });

  test("every pose fills a finite rig", () => {
    const r = createRig();
    for (const pet of ROOM_PETS)
      for (const pose of ["stand", "sit", "groom", "sleep", "play", "sniff", "stretch", "scratch", "chase"] as const)
        for (const tau of [0, 400, 1_600, 2_900]) {
          poseInto(r, pet, pose, tau, tau, 7);
          for (let i = 0; i < RIG_SIZE; i++) expect(Number.isFinite(r[i]!), `${pose} ${i}`).toBe(true);
          expect(r[R.hipZ]! > 0 && r[R.shoZ]! > 0).toBe(true);
        }
  });
});
