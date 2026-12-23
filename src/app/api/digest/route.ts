import { NextResponse } from "next/server";
import { digestFeedEventProperties, getDigests } from "@/lib/digest";
import { getPostHogClient } from "@/lib/posthog-server";

export async function GET() {
  const result = await getDigests();

  const posthog = getPostHogClient();
  if (posthog) {
    posthog.capture({
      distinctId: "server",
      event: "digest_feed_requested",
      properties: digestFeedEventProperties(result),
    });
    await posthog.flush();
  }

  return NextResponse.json({ digests: result.digests });
}
