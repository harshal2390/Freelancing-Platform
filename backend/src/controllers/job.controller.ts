import type { Request, Response } from 'express';
import {
  createJob,
  deleteJob,
  getJobForViewer,
  listMyJobs,
  listOpenJobs,
  updateJob,
} from '../services/job.service';

// `:id` is checked by validateIdParam, and query strings by validateQuery (res.locals.query).

/** POST /api/jobs */
export async function postJob(req: Request, res: Response): Promise<void> {
  res.status(201).json({ job: await createJob(req.user!.id, req.body) });
}

/** GET /api/jobs?search=&category=&page= */
export async function browseJobs(_req: Request, res: Response): Promise<void> {
  res.json(await listOpenJobs(res.locals.query));
}

/** GET /api/jobs/mine?status= */
export async function showMyJobs(req: Request, res: Response): Promise<void> {
  res.json({ jobs: await listMyJobs(req.user!.id, res.locals.query) });
}

/** GET /api/jobs/:id */
export async function showJob(req: Request, res: Response): Promise<void> {
  res.json({ job: await getJobForViewer(req.params.id as string, req.user!) });
}

/** PUT /api/jobs/:id */
export async function editJob(req: Request, res: Response): Promise<void> {
  res.json({ job: await updateJob(req.params.id as string, req.user!.id, req.body) });
}

/** DELETE /api/jobs/:id */
export async function removeJob(req: Request, res: Response): Promise<void> {
  await deleteJob(req.params.id as string, req.user!.id);
  res.status(204).end();
}
