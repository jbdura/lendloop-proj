import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("requeue stale outbox events", { minutes: 5 }, internal.outbox.requeueStale, {});

export default crons;
