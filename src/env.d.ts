/// <reference types="astro/client" />

declare namespace App {
	interface Locals {
		/** Per-page repeat counts for `stableId` (src/util/stable-id.ts). */
		stableIdCounts?: Map<string, number>;
	}
}

declare namespace Astro {
	interface ClientDirectives {
		/** Hydrate on first hover, focus or click (src/directives/interaction.ts). */
		"client:interaction"?: boolean;
	}
}
