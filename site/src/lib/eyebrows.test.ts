import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeEyebrows } from "./eyebrows.ts";

describe("makeEyebrows", () => {
  it("numbers the present sections from 01, in order, with the label after a dash", () => {
    expect(
      makeEyebrows([
        { id: "what", label: "What it does", present: true },
        { id: "inside", label: "What's inside", present: true },
        { id: "faq", label: "Questions", present: true },
      ]),
    ).toEqual({
      what: "01 — What it does",
      inside: "02 — What's inside",
      faq: "03 — Questions",
    });
  });

  it("skips an absent section without leaving a gap", () => {
    const eyebrows = makeEyebrows([
      { id: "what", label: "What it does", present: true },
      { id: "inside", label: "What's inside", present: false },
      { id: "how", label: "How it works", present: true },
    ]);

    expect(eyebrows.what).toBe("01 — What it does");
    expect(eyebrows.how).toBe("02 — How it works");
  });

  it("pads the number to two digits", () => {
    const slots = Array.from({ length: 10 }, (_, index) => ({
      id: `s${index}`,
      label: "L",
      present: true,
    }));

    expect(makeEyebrows(slots).s9).toBe("10 — L");
  });

  it("counts exactly the present sections, whatever is absent", () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { maxLength: 9 }), (flags) => {
        const slots = flags.map((present, index) => ({
          id: `s${index}`,
          label: "L",
          present,
        }));
        const eyebrows = makeEyebrows(slots);
        const numbered = slots
          .filter((slot) => slot.present)
          .map((slot) => eyebrows[slot.id]);

        expect(numbered).toEqual(
          numbered.map((_, index) => `0${index + 1} — L`),
        );
      }),
    );
  });
});
