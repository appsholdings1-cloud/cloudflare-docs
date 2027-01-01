// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import FieldCatalog from "./FieldCatalog";

const field = (name: string, keywords: string[]) => ({
	name,
	keywords,
	data_type: "String",
	categories: [],
	summary: "A field.",
});

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	document.body.innerHTML = "<div></div>";
	root = createRoot(document.querySelector("div")!);
});

afterEach(async () => {
	await act(async () => root.unmount());
	vi.unstubAllGlobals();
});

test("matches keywords in any case without adding history entries", async () => {
	history.replaceState(null, "", "/fields/?search-term=mTLS");
	const entries = history.length;

	await act(async () =>
		root.render(
			createElement(FieldCatalog, {
				fields: [
					field("cf.tls_client_auth.cert_verified", ["mtls"]),
					field("http.host", ["request"]),
				] as React.ComponentProps<typeof FieldCatalog>["fields"],
			}),
		),
	);

	const names = [...document.querySelectorAll("a [title]")].map(
		(el) => el.textContent,
	);
	expect(names).toEqual(["cf.tls_client_auth.cert_verified"]);
	expect(location.search).toBe("?search-term=mTLS");
	expect(history.length).toBe(entries);
});
