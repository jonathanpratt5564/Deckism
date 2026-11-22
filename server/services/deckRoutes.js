import { Router } from "express";
import { MAX_DECKS } from "../../shared/src/deckLimits.ts";

export function createDeckRouter(service, requireAuth) {
  const router = Router();
  router.use(requireAuth);
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  const handle = (fallback, operation) => async (req, res) => {
    try {
      await operation(req, res);
    } catch (error) {
      if (!error.status) console.error(fallback, error);
      res.status(error.status ?? 500).json({ error: error.status ? error.message : fallback });
    }
  };

  router.get("/", handle("Could not load decks.", async (req, res) => {
    res.json({ decks: await service.listDecks(req.user.id), maxDecks: MAX_DECKS });
  }));
  router.get("/:id", handle("Could not load deck.", async (req, res) => {
    res.json({ deck: await service.getDeck(req.user.id, req.params.id) });
  }));
  router.get("/:id/versions", handle("Could not load version history.", async (req, res) => {
    res.json({ versions: await service.listVersions(req.user.id, req.params.id) });
  }));
  router.post("/:id/versions/:versionId/restore", handle("Could not restore deck.", async (req, res) => {
    res.json({ deck: await service.restoreVersion(req.user.id, req.params.id, req.params.versionId, req.body) });
  }));
  router.post("/", handle("Could not create deck.", async (req, res) => {
    res.status(201).json({ deck: await service.createDeck(req.user.id, req.body) });
  }));
  router.patch("/:id", handle("Could not rename deck.", async (req, res) => {
    res.json({ deck: await service.renameDeck(req.user.id, req.params.id, req.body) });
  }));
  router.patch("/:id/settings", handle("Could not save deck settings.", async (req, res) => {
    res.json({ deck: await service.updateDeckSettings(req.user.id, req.params.id, req.body) });
  }));
  router.put("/:id", handle("Could not save deck.", async (req, res) => {
    res.json({ deck: await service.updateDeckContents(req.user.id, req.params.id, req.body) });
  }));
  router.post("/:id/duplicate", handle("Could not duplicate deck.", async (req, res) => {
    res.status(201).json({ deck: await service.duplicateDeck(req.user.id, req.params.id, req.body) });
  }));
  router.delete("/:id", handle("Could not delete deck.", async (req, res) => {
    await service.deleteDeck(req.user.id, req.params.id, req.body);
    res.sendStatus(204);
  }));
  return router;
}
