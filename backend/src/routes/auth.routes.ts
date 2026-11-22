// Partie 22.3 — Routes d'authentification
import type { FastifyInstance } from 'fastify';
import { authentifier } from '@backend/middlewares/auth.middleware';
import { minutesBloque, reinitialiser, signalerEchec } from '@backend/services/tentatives.service';
import { messageBlocage } from '@domain/rules/securite.rules';
import { changerMotDePasse, connecter, ErreurMetier, getUtilisateur, inscrire, validerInscription, type InscriptionData } from '@backend/services/auth.service';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: Partial<InscriptionData> }>('/api/auth/register', async (req, reply) => {
    const d = req.body ?? {};
    const problemes = validerInscription(d);
    if (problemes.length) return reply.code(400).send({ erreur: `Inscription invalide : ${problemes.join(', ')}.` });
    try {
      return reply.code(201).send(await inscrire(d as InscriptionData));
    } catch (e) {
      if (e instanceof ErreurMetier) return reply.code(e.statusCode).send({ erreur: e.message });
      throw e;
    }
  });

  app.post<{ Body: { email?: string; motDePasse?: string } }>('/api/auth/login', async (req, reply) => {
    const { email, motDePasse } = req.body ?? {};
    if (!email || !motDePasse) return reply.code(400).send({ erreur: 'Email et mot de passe obligatoires.' });

    // Sécurité — anti-bruteforce : email bloqué → 429, sans même vérifier le mot de passe
    const bloque = minutesBloque(email);
    if (bloque > 0) {
      return reply.code(429).header('Retry-After', String(bloque * 60)).send({ code: 'TROP_DE_TENTATIVES', erreur: messageBlocage(bloque) });
    }

    const resultat = await connecter(email, motDePasse);
    if (!resultat) {
      const minutes = signalerEchec(email);
      if (minutes > 0) {
        return reply.code(429).header('Retry-After', String(minutes * 60)).send({ code: 'TROP_DE_TENTATIVES', erreur: messageBlocage(minutes) });
      }
      return reply.code(401).send({ erreur: 'Email ou mot de passe incorrect.' });
    }
    reinitialiser(email);
    // Sécurité — mot de passe par défaut : le client doit rediriger vers le changement de mot de passe
    return { ...resultat, mustChangePassword: resultat.utilisateur.doitChangerMotDePasse };
  });

  app.get('/api/auth/me', { preHandler: authentifier }, async (req, reply) => {
    const u = await getUtilisateur(req.user!.userId);
    return u ?? reply.code(401).send({ erreur: 'Compte introuvable.' });
  });

  // Partie 26 — Changement de mot de passe de l'utilisateur connecté
  app.put<{ Body: { actuel?: string; nouveau?: string } }>('/api/auth/mot-de-passe', { preHandler: authentifier }, async (req, reply) => {
    const { actuel, nouveau } = req.body ?? {};
    if (!actuel || !nouveau) return reply.code(400).send({ erreur: 'Mot de passe actuel et nouveau mot de passe obligatoires.' });
    try {
      const token = await changerMotDePasse(req.user!.userId, actuel, nouveau);
      return { ok: true, token };
    } catch (e) {
      if (e instanceof ErreurMetier) return reply.code(e.statusCode).send({ erreur: e.message });
      throw e;
    }
  });
}
