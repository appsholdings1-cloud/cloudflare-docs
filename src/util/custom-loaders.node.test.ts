import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";

import { downloadToDotTempIfNotPresent } from "./custom-loaders";

const url = "https://example.com/data.json";
const directory = `custom-loaders-test-${process.pid}`;
const destination = `${directory}/data.json`;

const dotTmp = new URL("../../.tmp/", import.meta.url);
const directoryPath = fileURLToPath(new URL(directory, dotTmp));
const destinationPath = fileURLToPath(new URL(destination, dotTmp));

describe("downloadToDotTempIfNotPresent", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		fs.rmSync(directoryPath, { recursive: true, force: true });
	});

	test("does not cache HTTP errors", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }))
			.mockResolvedValueOnce(new Response('{"ok":true}'));
		vi.stubGlobal("fetch", fetchMock);

		await expect(
			downloadToDotTempIfNotPresent(url, destination),
		).rejects.toThrow("HTTP 502");
		expect(fs.existsSync(destinationPath)).toBe(false);

		await downloadToDotTempIfNotPresent(url, destination);
		expect(fs.readFileSync(destinationPath, "utf8")).toBe('{"ok":true}');
	});

	test("reuses a successful download", async () => {
		const fetchMock = vi.fn(async () => new Response("first"));
		vi.stubGlobal("fetch", fetchMock);

		await downloadToDotTempIfNotPresent(url, destination);
		await downloadToDotTempIfNotPresent(url, destination);

		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
