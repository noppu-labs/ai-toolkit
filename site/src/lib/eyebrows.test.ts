import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeEyebrow, makeEyebrows } from "./eyebrows.ts";

describe("makeEyebrow", () => {
  it("writes the two-digit number, a slash, then the label", () => {
    expect(makeEyebrow(1, "Plugins")).toBe("01 / Plugins");
  });

  it("does not pad a number that already has two digits", () => {
    expect(makeEyebrow(10, "Questions")).toBe("10 / Questions");
  });

  it("keeps any label whole, slashes included, and adds no dash", () => {
    const plain = fc.string().map((text) => text.replaceAll(/[—–]/g, "-"));
    const slashed = fc.tuple(plain, plain).map((parts) => parts.join(" / "));

    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 99 }),
        fc.oneof(plain, slashed),
        (position, label) => {
          const eyebrow = makeEyebrow(position, label);
          const prefix = `${String(position).padStart(2, "0")} / `;

          expect(eyebrow.startsWith(prefix)).toBe(true);
          expect(eyebrow.endsWith(label)).toBe(true);
          expect(eyebrow).not.toMatch(/[—–]/);
        },
      ),
    );
  });
});

describe("makeEyebrows", () => {
  it("numbers the present sections from 01, in order, with the label after a slash", () => {
    expect(
      makeEyebrows([
        { id: "what", label: "What it does", present: true },
        { id: "inside", label: "What's inside", present: true },
        { id: "faq", label: "Questions", present: true },
      ]),
    ).toEqual({
      what: "01 / What it does",
      inside: "02 / What's inside",
      faq: "03 / Questions",
    });
  });

  it("skips an absent section without leaving a gap", () => {
    const eyebrows = makeEyebrows([
      { id: "what", label: "What it does", present: true },
      { id: "inside", label: "What's inside", present: false },
      { id: "how", label: "How it works", present: true },
    ]);

    expect(eyebrows.what).toBe("01 / What it does");
    expect(eyebrows.how).toBe("02 / How it works");
  });

  it("pads the number to two digits", () => {
    const slots = Array.from({ length: 10 }, (_, index) => ({
      id: `s${index}`,
      label: "L",
      present: true,
    }));

    expect(makeEyebrows(slots).s9).toBe("10 / L");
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
          numbered.map((_, index) => `0${index + 1} / L`),
        );
      }),
    );
  });
});
