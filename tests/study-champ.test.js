const {
  computeDateRange,
  parseBoardIds,
  parseCsv,
  parseStudyChampCsv,
  rankRows,
} = require("../src/modules/community/services/study-champ.service");

const HEADER = '"Rank","UserId","Username","Tag","Day","TotalTime"';
const DAY = "الإجمالي";

function snowflake(index) {
  return String(1546178750142611527n + BigInt(index));
}

function csvRow(rank, userId, username, day, total) {
  const quoted = String(username).replace(/"/g, '""');
  return `${rank},"${userId}","${quoted}","${quoted}","${day}",${total}`;
}

function csvWith(count, { day = DAY } = {}) {
  return [
    HEADER,
    ...Array.from({ length: count }, (_, index) =>
      csvRow(index + 1, snowflake(index), `user${index}`, day, 1000 - index),
    ),
  ].join("\r\n");
}

describe("CSV parsing", () => {
  it("strips a BOM, accepts CRLF, unescapes doubled quotes, and keeps IDs as strings", () => {
    const csv = [
      `\uFEFF${HEADER}`,
      csvRow(1, "1546178750142611527", '8_tota_"x"', DAY, 1741.3333336815692),
    ].join("\r\n");
    const table = parseCsv(csv);
    expect(table[0]).toEqual(["Rank", "UserId", "Username", "Tag", "Day", "TotalTime"]);
    expect(table[1][1]).toBe("1546178750142611527");
    expect(table[1][2]).toBe('8_tota_"x"');

    const { rows } = parseStudyChampCsv(csvWith(10));
    expect(rows[0].user_id).toBe(snowflake(0));
    expect(typeof rows[0].user_id).toBe("string");
  });

  it("keeps only the الإجمالي rows and rounds TotalTime to whole minutes", () => {
    const csv = [
      HEADER,
      ...Array.from({ length: 10 }, (_, index) =>
        csvRow(index + 1, snowflake(index), `user${index}`, DAY, 100.6 + index),
      ),
      csvRow(11, snowflake(10), "other-day", "يوم آخر", 9999),
    ].join("\n");
    const { rows, ranking } = parseStudyChampCsv(csv);
    expect(rows).toHaveLength(10);
    expect(rows.some((row) => row.user_id === snowflake(10))).toBe(false);
    expect(ranking[0].minutes).toBe(110);
  });

  it("rejects wrong headers, bad IDs, bad totals, and fewer than 10 valid rows", () => {
    expect(() =>
      parseStudyChampCsv(
        ['"Rank","UserId","Username","Tag","Day"', csvRow(1, snowflake(0), "a", DAY, 1)].join("\n"),
      ),
    ).toThrow(/أعمدة/);

    const badId = [HEADER, ...csvWith(10).split("\r\n").slice(1)];
    badId[1] = csvRow(1, "12345", "bad", DAY, 10);
    expect(() => parseStudyChampCsv(badId.join("\n"))).toThrow(/UserId/);

    const badTotal = csvWith(10).split("\r\n");
    badTotal[1] = csvRow(1, snowflake(0), "bad", DAY, "abc");
    expect(() => parseStudyChampCsv(badTotal.join("\n"))).toThrow(/TotalTime/);

    expect(() => parseStudyChampCsv(csvWith(9))).toThrow(/10/);
  });
});

describe("ranking", () => {
  it("sorts by minutes descending and breaks ties by CSV rank ascending", () => {
    const rows = [
      { user_id: "a", minutes: 900, rank: 2 },
      { user_id: "b", minutes: 900, rank: 1 },
      { user_id: "c", minutes: 950, rank: 3 },
    ];
    expect(rankRows(rows).map((row) => row.user_id)).toEqual(["c", "b", "a"]);
  });
});

describe("week dates", () => {
  it("uses the Cairo week ending yesterday with an en dash", () => {
    expect(computeDateRange(new Date("2026-12-01T12:00:00Z"))).toBe("24–30 NOV");
    expect(computeDateRange(new Date("2026-12-05T12:00:00Z"))).toBe("28 NOV–4 DEC");
  });

  it("rolls over at Cairo midnight, not UTC midnight", () => {
    expect(computeDateRange(new Date("2026-11-30T22:30:00Z"))).toBe("24–30 NOV");
    expect(computeDateRange(new Date("2026-11-30T21:30:00Z"))).toBe("23–29 NOV");
  });
});

describe("modal ID parsing", () => {
  const rows = Array.from({ length: 12 }, (_, index) => ({
    user_id: snowflake(index),
    username: `user${index}`,
    minutes: 1000 - index,
    rank: index + 1,
  }));

  it("extracts the first ID from each non-empty line", () => {
    const text = rows
      .slice(2, 12)
      .map((row) => `  <@${row.user_id}>  `)
      .join("\n\n");
    expect(parseBoardIds(text, rows)).toEqual(rows.slice(2, 12).map((row) => row.user_id));
  });

  it("rejects duplicate, unknown, malformed, and wrong-count input", () => {
    const ten = rows.slice(0, 10).map((row) => row.user_id);
    expect(() => parseBoardIds([...ten.slice(0, 9), ten[0]].join("\n"), rows)).toThrow(/مكرر/);
    expect(() => parseBoardIds([...ten.slice(0, 9), snowflake(99)].join("\n"), rows)).toThrow(
      /مش موجود/,
    );
    expect(() => parseBoardIds([...ten.slice(0, 9), "not-an-id"].join("\n"), rows)).toThrow(
      /مفيش ID/,
    );
    expect(() => parseBoardIds(ten.slice(0, 9).join("\n"), rows)).toThrow(/10/);
  });
});
