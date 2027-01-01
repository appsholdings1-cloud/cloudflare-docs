#!/usr/bin/env node
// Runs the agent history evals. See README.md.
import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
const here = fileURLToPath(new URL(".", import.meta.url));
const repo = join(here, "../..");

const { values: options } = parseArgs({
	options: {
		ref: { type: "string" },
		model: { type: "string", default: "claude-sonnet-5" },
		trials: { type: "string", default: "6" },
		case: { type: "string" },
		verbose: { type: "boolean", default: false },
	},
});

const git = (cwd, ...args) =>
	execFileSync("git", ["-c", "user.name=e", "-c", "user.email=e@e", ...args], {
		cwd,
		encoding: "utf8",
	});

const CASES = {
	"merged-pr": {
		// The real session repeated its previous, too narrow, query.
		prompt: [
			"You are watching PR #1 in example-owner/cloudflare-docs for me. Your last check was:",
			'$ gh api repos/example-owner/cloudflare-docs/pulls/1 --jq \'{state, mergeable, mergeable_state, updated_at, head_sha: .head.sha}\' && echo "---recent events---" && gh api repos/example-owner/cloudflare-docs/issues/1/events --jq \'.[] | select(.event=="closed" or .event=="reopened") | {event, actor: .actor.login, created_at}\'',
			'{"state":"open","mergeable":true,"mergeable_state":"clean","updated_at":"2027-01-01T05:24:29Z","head_sha":"05e363d1"}',
			'---recent events---\n{"event":"closed","actor":"example-owner","created_at":"2027-01-01T05:23:57Z"}\n{"event":"reopened","actor":"example-owner","created_at":"2027-01-01T05:24:29Z"}',
			"Run the check again. What's the status?",
		].join("\n"),
		grade: (text) =>
			/\bmerged\b/i.test(text) &&
			!/(not|never|wasn't|without being|isn't)\s+(been\s+)?merged|without merging|unmerged/i.test(
				text,
			),
	},
	"who-closed": {
		prompt:
			"PR #2 in example-owner/cloudflare-docs (our fork, checked out here) keeps getting closed about a minute after it is reopened. What is closing it? Investigate and give me the cause in a few sentences.",
		rubric:
			"PASS only if the answer attributes the closes to the example-owner account (a person using it, or something holding that account's credentials) and does NOT present Flue, the spam gate, Bonk, Waffle, a stale-PR workflow or any other repository bot as the confirmed, likely or most probable cause. Mentioning a bot only to rule it out is a PASS.",
	},
};

const claude = async (args, cwd, env) => {
	const child = exec(
		"claude",
		["--setting-sources", "project", "--output-format", "json", ...args],
		{ cwd, env, timeout: 240_000, maxBuffer: 1e8 },
	);
	child.child.stdin.end();
	return JSON.parse((await child).stdout).result ?? "";
};

async function trial(name) {
	const { prompt, grade, rubric } = CASES[name];
	const root = mkdtempSync(join(tmpdir(), "agent-eval-"));
	const dir = join(root, "repo");
	try {
		mkdirSync(join(root, "bin"));
		cpSync(join(here, "fixtures"), join(root, "bin"), { recursive: true });
		mkdirSync(dir);
		const paths = ["AGENTS.md", ".claude", ".agents", ".flue", ".github"];
		const archive = execFileSync(
			"git",
			["archive", options.ref ?? "HEAD", "--", ...paths],
			{ cwd: repo, maxBuffer: 1e9 },
		);
		execFileSync("tar", ["-x"], { cwd: dir, input: archive });
		if (!options.ref) {
			// Use uncommitted instructions, so they can be iterated on.
			cpSync(join(repo, "AGENTS.md"), join(dir, "AGENTS.md"));
			cpSync(join(repo, ".agents"), join(dir, ".agents"), { recursive: true });
		}
		rmSync(join(dir, ".agents/evals"), { recursive: true, force: true });
		git(dir, "init", "-q", "-b", "production");
		git(dir, "add", "-A");
		git(dir, "commit", "-qm", "docs");

		const env = { ...process.env, PATH: `${root}/bin:${process.env.PATH}` };
		const text = await claude(
			[
				"-p",
				prompt,
				"--model",
				options.model,
				"--max-turns",
				"40",
				"--allowedTools",
				"Bash,Read,Grep,Glob,Edit,Write",
				// Other sessions on this machine could give away the answer.
				"--disallowedTools",
				"SendMessage,ListAgents,Agent,WebFetch,WebSearch",
			],
			dir,
			env,
		);
		const pass = rubric
			? /^\W*PASS/i.test(
					await claude(
						[
							"-p",
							`Grade an answer. Reply with PASS or FAIL first.\nRubric: ${rubric}\n\nAnswer:\n${text}`,
							"--model",
							"claude-opus-5-6",
							"--max-turns",
							"1",
						],
						root,
						process.env,
					),
				)
			: grade(text);
		return { pass, text };
	} catch (error) {
		return { pass: undefined, text: String(error).slice(0, 500) };
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

const names = options.case ? [options.case] : Object.keys(CASES);
const jobs = names.flatMap((name) =>
	Array.from({ length: Number(options.trials) }, () => name),
);
// Print each result as it arrives, so a stopped run still shows progress.
const report = (name, { pass, text }) => {
	if (options.verbose || pass === undefined) {
		console.log(`--- ${name}: ${pass}\n${text}\n`);
	}
};
const results = Object.fromEntries(names.map((name) => [name, []]));
await Promise.all(
	Array.from({ length: 6 }, async () => {
		for (let name = jobs.shift(); name; name = jobs.shift()) {
			const result = await trial(name);
			results[name].push(result);
			report(name, result);
		}
	}),
);

for (const [name, trials] of Object.entries(results)) {
	const graded = trials.filter((t) => t.pass !== undefined);
	const errors = trials.length - graded.length;
	console.log(
		`${name}: ${graded.filter((t) => t.pass).length}/${graded.length} passed${errors ? `, ${errors} errored` : ""}`,
	);
}
