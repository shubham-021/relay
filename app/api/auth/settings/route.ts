import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import {
  getUserById,
  getUserPlayerSettings,
  updateUserPlayerSettings,
} from "@/lib/db";
import { isValidCustomTemplate, isValidPlayerProtocol } from "@/lib/players";
import { deriveMcpApiKey } from "@/mcp/auth";

const updateSchema = z
  .object({
    playerProtocol: z
      .string()
      .refine(isValidPlayerProtocol, "Unsupported media player"),
    customTemplate: z.string().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    const trimmed = data.customTemplate?.trim() ?? "";
    if (data.playerProtocol === "custom" && !trimmed) {
      ctx.addIssue({
        code: "custom",
        path: ["customTemplate"],
        message: "Custom URL template is required for Custom player",
      });
      return;
    }
    if (trimmed && !isValidCustomTemplate(trimmed)) {
      ctx.addIssue({
        code: "custom",
        path: ["customTemplate"],
        message: "Custom template must be a valid protocol URL containing {url}",
      });
    }
  });

export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const user = getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 401 });
    }

    const { playerProtocol, customTemplate } = getUserPlayerSettings(
      session.userId
    );
    const mcpApiKey = `${session.userId}:${deriveMcpApiKey(session.userId)}`;

    return NextResponse.json({ playerProtocol, customTemplate, mcpApiKey });
  } catch (error) {
    console.error("Settings fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body" },
        { status: 400 }
      );
    }

    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { playerProtocol, customTemplate } = parsed.data;
    const updated = updateUserPlayerSettings(session.userId, {
      playerProtocol,
      customTemplate,
    });
    if (!updated) {
      return NextResponse.json(
        { error: "Failed to update settings" },
        { status: 404 }
      );
    }

    revalidatePath("/");
    revalidatePath("/settings");

    return NextResponse.json({
      success: true,
      playerProtocol,
      customTemplate: customTemplate?.trim() ?? "",
    });
  } catch (error) {
    console.error("Settings update error:", error);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}