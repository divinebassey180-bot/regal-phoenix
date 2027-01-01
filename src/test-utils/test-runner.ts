import { describe, it as nodeIt, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

export { describe, beforeEach, afterEach };

export function it(
  name: string,
  fn: () => void | Promise<void>,
  timeoutMs?: number
): ReturnType<typeof nodeIt> {
  return timeoutMs !== undefined
    ? nodeIt(name, { timeout: timeoutMs }, fn)
    : nodeIt(name, fn);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

class ExpectAssertion<T> {
  constructor(
    private readonly actual: T,
    private readonly failureMessage?: string,
    private readonly negated = false
  ) {}

  get not(): ExpectAssertion<T> {
    return new ExpectAssertion(
      this.actual,
      this.failureMessage,
      !this.negated
    );
  }

  private assertCheck(condition: boolean, defaultMsg: string): void {
    const passed = this.negated ? !condition : condition;
    if (!passed) {
      const prefix = this.failureMessage ? `${this.failureMessage}: ` : "";
      const notTag = this.negated ? "NOT " : "";
      throw new assert.AssertionError({
        message: `${prefix}Expected assertion (${notTag}${defaultMsg})`,
        actual: this.actual,
      });
    }
  }

  toBe(expected: unknown): void {
    if (this.negated) {
      assert.notStrictEqual(this.actual, expected, this.failureMessage);
    } else {
      assert.strictEqual(this.actual, expected, this.failureMessage);
    }
  }

  toEqual(expected: unknown): void {
    if (this.negated) {
      assert.notDeepStrictEqual(this.actual, expected, this.failureMessage);
    } else {
      assert.deepStrictEqual(this.actual, expected, this.failureMessage);
    }
  }

  toMatchObject(expected: Record<string, unknown>): void {
    const matches =
      isRecord(this.actual) &&
      Object.entries(expected).every(([key, val]) => {
        try {
          assert.deepStrictEqual(
            (this.actual as Record<string, unknown>)[key],
            val
          );
          return true;
        } catch {
          return false;
        }
      });
    this.assertCheck(
      matches,
      `to match object ${JSON.stringify(expected)}`
    );
  }

  toBeDefined(): void {
    this.assertCheck(this.actual !== undefined, "to be defined");
  }

  toBeUndefined(): void {
    this.assertCheck(this.actual === undefined, "to be undefined");
  }

  toBeNull(): void {
    this.assertCheck(this.actual === null, "to be null");
  }

  toBeTruthy(): void {
    this.assertCheck(Boolean(this.actual), "to be truthy");
  }

  toBeFalsy(): void {
    this.assertCheck(!this.actual, "to be falsy");
  }

  toBeGreaterThan(n: number): void {
    this.assertCheck(
      typeof this.actual === "number" && this.actual > n,
      `to be > ${n}`
    );
  }

  toBeGreaterThanOrEqual(n: number): void {
    this.assertCheck(
      typeof this.actual === "number" && this.actual >= n,
      `to be >= ${n}`
    );
  }

  toBeLessThan(n: number): void {
    this.assertCheck(
      typeof this.actual === "number" && this.actual < n,
      `to be < ${n}`
    );
  }

  toBeCloseTo(expected: number, precision = 2): void {
    const tolerance = Math.pow(10, -precision) / 2;
    this.assertCheck(
      typeof this.actual === "number" &&
        Math.abs(this.actual - expected) < tolerance,
      `to be close to ${expected}`
    );
  }

  toContain(expected: unknown): void {
    let found = false;
    if (typeof this.actual === "string" && typeof expected === "string") {
      found = this.actual.includes(expected);
    } else if (Array.isArray(this.actual)) {
      found = this.actual.includes(expected);
    }
    this.assertCheck(found, `to contain ${String(expected)}`);
  }

  toHaveLength(len: number): void {
    const actualLen =
      typeof this.actual === "string" || Array.isArray(this.actual)
        ? this.actual.length
        : (this.actual as { length?: number } | null)?.length;
    this.assertCheck(actualLen === len, `to have length ${len}, got ${actualLen}`);
  }

  toHaveProperty(keyPath: string): void {
    const parts = keyPath.split(".");
    let cur: unknown = this.actual;
    let exists = true;
    for (const part of parts) {
      if (isRecord(cur) && part in cur) {
        cur = cur[part];
      } else {
        exists = false;
        break;
      }
    }
    this.assertCheck(exists, `to have property "${keyPath}"`);
  }

  toMatch(pattern: RegExp | string): void {
    const re = typeof pattern === "string" ? new RegExp(pattern) : pattern;
    const ok = typeof this.actual === "string" && re.test(this.actual);
    this.assertCheck(ok, `to match ${re.toString()}`);
  }

  toThrow(
    expected?: string | RegExp | (new (...args: never[]) => Error)
  ): void {
    if (typeof this.actual !== "function") {
      throw new assert.AssertionError({
        message: "expect(fn).toThrow() requires a function",
      });
    }
    let threw = false;
    let thrownErr: unknown;
    try {
      (this.actual as () => unknown)();
    } catch (err) {
      threw = true;
      thrownErr = err;
    }

    if (this.negated) {
      this.assertCheck(!threw, "not to throw");
      return;
    }

    if (!threw) {
      this.assertCheck(false, "to throw an error");
    }

    if (expected !== undefined) {
      if (typeof expected === "function") {
        this.assertCheck(
          thrownErr instanceof expected,
          `thrown error to be instance of ${expected.name}`
        );
        return;
      }
      const msg =
        thrownErr instanceof Error ? thrownErr.message : String(thrownErr);
      const matches =
        typeof expected === "string" ? msg.includes(expected) : expected.test(msg);
      this.assertCheck(matches, `thrown error "${msg}" to match ${expected}`);
    }
  }
}

export function expect<T>(actual: T, failureMessage?: string): ExpectAssertion<T> {
  return new ExpectAssertion(actual, failureMessage);
}
