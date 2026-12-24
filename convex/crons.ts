import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const crons = cronJobs();
crons.interval("expire guest memory", { minutes: 5 }, internal.memory.expire, {});
export default crons;
