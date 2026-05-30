/**
 * Génère un identifiant idempotent (UUID v4) à passer dans `requestId` d'une mutation.
 * À appeler à chaque tentative d'envoi — pas à la création d'un dialog — pour qu'un
 * retry navigateur sur un timeout réseau rejoue exactement le même UUID.
 */
export function genRequestId(): string {
  return crypto.randomUUID();
}
