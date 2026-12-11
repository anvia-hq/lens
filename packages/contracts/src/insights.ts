import { z } from "zod";
import { metricsRangeSchema } from "./metrics.js";

export const insightCategories = [
  "tool_loop",
  "silent_tool_error",
  "error_cluster",
  "latency_regression",
  "token_spike",
  "eval_regression",
] as const;

export type InsightCategory = (typeof insightCategories)[number];
export const insightCategorySchema = z.enum(insightCategories);

export const insightSeverities = ["high", "medium", "low"] as const;
export type InsightSeverity = (typeof insightSeverities)[number];
export const insightSeveritySchema = z.enum(insightSeverities);

export const insightSampleTraceSchema = z.object({
  traceId: z.string(),
  name: z.string(),
  serviceName: z.string(),
  startedAt: z.string(),
  durationMs: z.number(),
  status: z.string(),
  detail: z.string().optional(),
});

export type InsightSampleTrace = z.infer<typeof insightSampleTraceSchema>;

export const insightItemSchema = z.object({
  id: z.string(),
  category: insightCategorySchema,
  severity: insightSeveritySchema,
  title: z.string(),
  summary: z.string(),
  recommendation: z.string(),
  affectedTraces: z.number().int().nonnegative(),
  totalOccurrences: z.number().int().nonnegative(),
  trafficShare: z.number().min(0).max(1),
  metricLabel: z.string(),
  serviceName: z.string().nullable(),
  toolName: z.string().nullable(),
  model: z.string().nullable(),
  suiteName: z.string().nullable(),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  sampleTraces: z.array(insightSampleTraceSchema),
});

export type InsightItem = z.infer<typeof insightItemSchema>;

export const projectInsightsSchema = z.object({
  range: z.object({
    preset: metricsRangeSchema,
    from: z.string(),
    to: z.string(),
    previousFrom: z.string(),
    previousTo: z.string(),
  }),
  scannedTraces: z.number().int().nonnegative(),
  scannedSpans: z.number().int().nonnegative(),
  summary: z.object({
    total: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
    affectedTraces: z.number().int().nonnegative(),
  }),
  items: z.array(insightItemSchema),
  lastEventAt: z.string().nullable(),
});

export type ProjectInsights = z.infer<typeof projectInsightsSchema>;
