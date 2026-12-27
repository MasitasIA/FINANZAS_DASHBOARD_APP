import {
  resolveCentsAndAmount,
  sanitizeAmount,
  sanitizeTags,
} from "../../../worker/src/lib/sanitize";
import { verifyAccountWriteAccess, verifyCategoryAccess } from "../../../worker/src/lib/rls";

describe("security & authorization guards (Worker RLS + sanitization)", () => {
  it("resolveCentsAndAmount rejects NaN, Infinity, negative when disallowed, and enforces cents as source of truth", () => {
    expect(resolveCentsAndAmount(100, "not-a-number", false, false)).toBeNull();
    expect(resolveCentsAndAmount(NaN, undefined, false, false)).toBeNull();
    expect(resolveCentsAndAmount(-10, undefined, false, false)).toBeNull();
    expect(resolveCentsAndAmount(0, undefined, false, false)).toBeNull();

    // Exact cents overrides float drift
    const resolved = resolveCentsAndAmount(19.99, 2000, false, false);
    expect(resolved).toEqual({ cents: 2000, amount: 20 });

    // IEEE 754 halfway rounding
    expect(sanitizeAmount(1.005, false, false)).toBe(1.01);
  });

  it("sanitizeTags strips XSS/HTML, deduplicates, lowercases, and enforces max count", () => {
    const clean = sanitizeTags([
      "#Super",
      "super",
      "<script>alert(1)</script>Viaje",
      "javascript:evil",
      "tag3",
      "tag4",
      "tag5",
      "tag6",
      "tag7",
      "tag8",
      "tag9",
    ]);
    expect(clean.length).toBeLessThanOrEqual(8);
    expect(clean[0]).toBe("super");
    expect(clean).not.toContain("<script>alert(1)</script>");
    expect(clean.some((t) => t.includes("javascript:"))).toBe(false);
  });

  it("verifyAccountWriteAccess blocks viewer role and cross-user access via SQL query", async () => {
    const boundCalls: any[] = [];
    const mockDb = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => {
          boundCalls.push({ sql, args });
          return {
            first: async () => {
              // Simulate: user-owner owns acc-1; user-viewer is viewer on acc-1; user-other has no access
              const [accId, uid] = args;
              if (accId === "acc-1" && uid === "user-owner") return { id: "acc-1" };
              return null;
            },
          };
        },
      }),
    };

    const ownerAllowed = await verifyAccountWriteAccess(mockDb, "acc-1", "user-owner");
    const viewerAllowed = await verifyAccountWriteAccess(mockDb, "acc-1", "user-viewer");
    const crossUserAllowed = await verifyAccountWriteAccess(mockDb, "acc-1", "user-other");

    expect(ownerAllowed).toBe(true);
    expect(viewerAllowed).toBe(false);
    expect(crossUserAllowed).toBe(false);
    // Verify SQL explicitly filters role IN ('owner', 'editor')
    expect(boundCalls[0].sql).toContain("sm.role IN ('owner', 'editor')");
  });

  it("verifyCategoryAccess enforces system (user_id IS NULL) or owner user_id", async () => {
    const queries: string[] = [];
    const mockDb = {
      prepare: (sql: string) => {
        queries.push(sql);
        return {
          bind: (catId: string, uid: string) => ({
            first: async () =>
              catId === "cat-food" || (catId === "cat-u1" && uid === "u1")
                ? { id: catId }
                : null,
          }),
        };
      },
    };

    expect(await verifyCategoryAccess(mockDb, "cat-food", "u2")).toBe(true);
    expect(await verifyCategoryAccess(mockDb, "cat-u1", "u1")).toBe(true);
    expect(await verifyCategoryAccess(mockDb, "cat-u1", "u2")).toBe(false);
    expect(queries[0]).toContain("user_id IS NULL OR user_id = ?");
  });
});
