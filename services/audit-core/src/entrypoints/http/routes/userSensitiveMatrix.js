import express from "express";
import {
  addAnchors,
  addContexts,
  compileOrApply,
  createGroup,
  deleteAnchor,
  deleteContext,
  deleteGroup,
  getGroup,
  listGroups,
  updateGroup,
  updateRule,
} from "../../../application/use-cases/userSensitiveMatrix/userSensitiveMatrix.js";

const router = express.Router();

router.get("/groups", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await listGroups({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.post("/groups", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await createGroup({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.get("/groups/:id", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await getGroup({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.put("/groups/:id", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await updateGroup({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router["delete"]("/groups/:id", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await deleteGroup({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.post("/groups/:id/anchors", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await addAnchors({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router["delete"]("/groups/:id/anchors/:anchorId", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await deleteAnchor({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.post("/groups/:id/contexts", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await addContexts({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router["delete"]("/groups/:id/contexts/:contextId", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await deleteContext({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.put("/groups/:id/rule", async (req, res) => {
  const request = { body: req.body, params: req.params, query: req.query, user: req.user };
  const deps = req.deps;
  const result = await updateRule({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

router.post("/compile-or-apply", async (req, res) => {
  const request = { body: {}, params: {}, query: {}, user: null };
  const deps = req.deps;
  const result = await compileOrApply({ deps, req: request });
  if (result.status !== 200) return res.status(result.status).json(result.body);
  return res.json(result.body);
});

export default router;
