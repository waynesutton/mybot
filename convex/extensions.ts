import type { ActionCtx, MutationCtx } from "./_generated/server";
import type { Fact } from "../shared/memory";

export interface Extensions {
  memory: {
    configured: () => boolean;
    sync(ctx: MutationCtx, space: string, before: Fact[], after: Fact[] | null): Promise<void>;
    rank(ctx: ActionCtx, space: string, question: string, facts: Fact[]): Promise<string[]>;
  };
}
