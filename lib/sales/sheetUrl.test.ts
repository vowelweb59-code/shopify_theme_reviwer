import { describe, expect, it } from "vitest";
import { spreadsheetIdFromUrl } from "./sheetUrl";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc";

describe("spreadsheetIdFromUrl", () => {
  it("reads the id from a sheet address", () => {
    expect(spreadsheetIdFromUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`)).toBe(ID);
    expect(spreadsheetIdFromUrl(`  https://docs.google.com/spreadsheets/d/${ID}  `)).toBe(ID);
  });
  it("accepts a bare id", () => {
    expect(spreadsheetIdFromUrl(ID)).toBe(ID);
  });
  it("refuses anything else", () => {
    expect(spreadsheetIdFromUrl("")).toBeNull();
    expect(spreadsheetIdFromUrl("https://example.com/spreadsheets/d/" + ID)).toBeNull();
    expect(spreadsheetIdFromUrl("hello")).toBeNull();
  });
});
