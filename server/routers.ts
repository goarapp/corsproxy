import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { generateApiKey, getApiKeyByKey, incrementRequestCount } from "./apiKeyDb";
import { wispTelemetry } from "./wispTelemetry";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  proxy: router({
    wispStats: publicProcedure.query(() => {
      return wispTelemetry.getActiveStats("wisp");
    }),
    transportStats: publicProcedure.query(() => {
      return wispTelemetry.getActiveStats();
    }),
  }),

  // API Key management (no auth required)
  apiKey: router({
    generate: publicProcedure
      .input(z.object({ label: z.string().optional() }))
      .mutation(async ({ input }) => {
        const result = await generateApiKey(input.label);
        return result;
      }),

    info: publicProcedure
      .input(z.object({ key: z.string() }))
      .query(async ({ input }) => {
        const apiKey = await getApiKeyByKey(input.key);
        if (!apiKey) {
          return null;
        }
        return {
          id: apiKey.id,
          key: apiKey.key,
          label: apiKey.label,
          requestCount: apiKey.requestCount,
          active: apiKey.active === 1,
          createdAt: apiKey.createdAt,
          lastUsedAt: apiKey.lastUsedAt,
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;
