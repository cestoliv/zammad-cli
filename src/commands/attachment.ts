import type { Command } from "commander";
import pc from "picocolors";
import { ZammadClient } from "../client.ts";
import { getConfig } from "../config.ts";
import { handleError } from "../utils/errors.ts";

export function registerAttachmentCommand(program: Command): void {
	program
		.command("attachment <ticketId> <articleId> <attachmentId>")
		.description("Download a ticket attachment to a file")
		.requiredOption("-o, --output <path>", "File to write the attachment to")
		.action(async (ticketId, articleId, attachmentId, opts) => {
			try {
				const client = new ZammadClient(getConfig());
				const bytes = await client.downloadAttachment(
					Number.parseInt(ticketId, 10),
					Number.parseInt(articleId, 10),
					Number.parseInt(attachmentId, 10),
				);
				const written = await Bun.write(opts.output, bytes);
				console.log(`${pc.green("✔")} Wrote ${written} bytes to ${opts.output}`);
			} catch (err) {
				handleError(err);
			}
		});
}
