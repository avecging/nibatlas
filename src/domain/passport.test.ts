import { describe, expect, it } from "vitest";

import {
  buildPassport,
  countriesByRecency,
  findPassportCountry,
  findPassportLocality,
  groupByShop,
  impressionsFrom,
  localitiesByRecency,
  stampsAndShops,
} from "@/src/domain/passport";
import { prototypeSeedCollections } from "@/src/fixtures/prototype-passport";

describe("buildPassport", () => {
  const passport = buildPassport(prototypeSeedCollections);

  it("counts stamps, countries, and localities", () => {
    expect(passport.stampCount).toBe(prototypeSeedCollections.length);
    expect(passport.countryCount).toBe(3);
    expect(passport.localityCount).toBeGreaterThanOrEqual(3);
  });

  it("exposes no recent-impressions projection at all", () => {
    // Recent Impressions is deferred, so the shape it would need is absent.
    expect("recent" in passport).toBe(false);
  });

  it("orders a locality's impressions newest first", () => {
    const locality = passport.countries
      .flatMap((country) => country.localities)
      .find((candidate) => candidate.collections.length > 1);
    const dates = (locality?.collections ?? []).map(
      (collection) => collection.collectedOn,
    );

    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("groups by country and locality", () => {
    const japan = findPassportCountry(passport, "jp");

    expect(japan?.countryLabel).toBe("Japan");
    expect(japan?.localities.length).toBeGreaterThan(0);
    expect(findPassportLocality(japan!, japan!.localities[0]!.slug)).toBeDefined();
  });

  it("groups alphabetically, which is the order Me and List mode show", () => {
    const labels = passport.countries.map((country) => country.countryLabel);

    expect([...labels].sort()).toEqual(labels);

    for (const country of passport.countries) {
      const names = country.localities.map((locality) => locality.name);

      expect([...names].sort()).toEqual(names);
    }
  });

  it("carries a recency key so the book can fill up chronologically", () => {
    for (const country of passport.countries) {
      for (const locality of country.localities) {
        expect(locality.mostRecentOn).toBe(locality.collections[0]?.collectedOn);
      }

      expect(country.mostRecentOn).toBe(
        [...country.localities]
          .map((locality) => locality.mostRecentOn)
          .sort()
          .reverse()[0],
      );
    }
  });

  it("orders by recency without disturbing the grouping order", () => {
    const byRecency = countriesByRecency(passport);
    const dates = byRecency.map((country) => country.mostRecentOn);

    expect([...dates].sort().reverse()).toEqual(dates);
    // Singapore holds the newest impression in the seed.
    expect(byRecency[0]?.countryCode).toBe("SG");
    // The projection itself is untouched.
    expect(passport.countries[0]?.countryLabel).toBe("Japan");

    const japan = findPassportCountry(passport, "jp");
    const localityDates = localitiesByRecency(japan!).map(
      (locality) => locality.mostRecentOn,
    );

    expect([...localityDates].sort().reverse()).toEqual(localityDates);
  });

  it("breaks a recency tie on the label, so the order is total", () => {
    const sameDay = buildPassport([
      { ...prototypeSeedCollections[0]!, collectedOn: "2026-05-01" },
      { ...prototypeSeedCollections[2]!, collectedOn: "2026-05-01" },
      { ...prototypeSeedCollections[4]!, collectedOn: "2026-05-01" },
    ]);
    const once = countriesByRecency(sameDay).map((country) => country.countryLabel);
    const twice = countriesByRecency(sameDay).map((country) => country.countryLabel);

    expect(once).toEqual(twice);
    expect(once).toEqual([...once].sort());
  });

  it("is empty when nothing has been collected", () => {
    const empty = buildPassport([]);

    expect(empty.stampCount).toBe(0);
    expect(empty.countries).toEqual([]);
  });
});

describe("a shop with several stamps", () => {
  const seed = prototypeSeedCollections.find((row) => row.countryCode === "TW")!;
  const first = { ...seed, id: "a", collectedOn: "2026-01-02", collectedAt: "2026-01-02T01:00:00Z" };
  const second = { ...seed, id: "b", collectedOn: "2026-05-02", collectedAt: "2026-05-02T01:00:00Z" };
  const sameDay = { ...seed, id: "0", collectedOn: "2026-05-02", collectedAt: "2026-05-02T09:00:00Z" };
  const others = prototypeSeedCollections.filter((row) => row.shopId !== seed.shopId);

  it("counts one shop and every stamp", () => {
    const passport = buildPassport([...others, first, second]);

    expect(passport.stampCount).toBe(others.length + 2);
    expect(passport.shopCount).toBe(others.length + 1);
  });

  it("orders them newest first, settling a shared date by the exact time", () => {
    for (const input of [[first, second, sameDay], [sameDay, second, first]]) {
      expect(impressionsFrom([...others, ...input], seed.shopId).map((row) => row.id)).toEqual(["0", "b", "a"]);
      const localities = buildPassport(input).countries[0]!.localities;
      expect(localities[0]!.collections.map((row) => row.id)).toEqual(["0", "b", "a"]);
    }
  });

  it("shows the latest stamp even when a shop was renamed on the same day", () => {
    const earlier = { ...second, shopNameSnapshot: "Alpha" };
    const later = { ...sameDay, shopNameSnapshot: "Zulu" };
    expect(groupByShop([earlier, later])[0]?.[0]).toBe(later);
  });

  it("groups them under their shop without dropping one", () => {
    const groups = groupByShop(buildPassport([first, second, sameDay]).countries[0]!.localities[0]!.collections);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(3);
  });

  it("mentions shops only once they differ from stamps", () => {
    expect(stampsAndShops(1, 1)).toBe("1 stamp");
    expect(stampsAndShops(3, 3)).toBe("3 stamps");
    expect(stampsAndShops(3, 1)).toBe("1 shop · 3 stamps");
  });
});
