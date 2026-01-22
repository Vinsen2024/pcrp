import { toInt } from "../../../shared/http/params.js";
import { safeParseJson } from "./helpers.js";

export async function listMachineReviewJobs({ deps, req }) {
  const { machineReviewJobRepo } = deps;
  const taskId = toInt(req.query.taskId, null);
  const page = Math.max(1, toInt(req.query.page, 1));
  const pageSize = Math.min(100, Math.max(1, toInt(req.query.pageSize, 20)));

  const where = taskId ? { taskId } : {};
  const total = await machineReviewJobRepo.count({ where });
  const jobs = await machineReviewJobRepo.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  const items = jobs.map((job) => ({
    ...job,
    summary: typeof job.summary === "string" ? safeParseJson(job.summary, job.summary) : job.summary,
  }));

  return { page, pageSize, total, items };
}
