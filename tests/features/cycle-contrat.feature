Feature: Cycle de vie d'un contrat
  En tant que back-office, je veux qu'un contrat puisse être souscrit,
  amendé, puis qu'un sinistre soit déclaré dessus, et que sa lecture
  reflète fidèlement l'historique des événements.

  Scenario: Souscription puis avenant puis sinistre — l'état projeté est cohérent
    Given un souscripteur "ACME Services"
    And je souscris un contrat avec la garantie "RC_PRO" plafond 1000000 franchise 500 et la garantie "MULTI_PRO" plafond 50000 franchise 200 pour une prime de 720
    When je signe un avenant qui ajoute la garantie "CYBER" plafond 200000 franchise 1000 pour une nouvelle prime de 900
    And je déclare un sinistre "cyber" avec la description "Compromission du serveur de facturation suite à un phishing"
    Then le contrat a 3 garanties souscrites
    And l'historique du contrat contient 3 événements dans l'ordre "ContratSouscrit, AvenantSigne, SinistreDeclare"
    And le contrat a 1 sinistre en statut "declare"

  Scenario: Un sinistre dont la garantie n'est pas souscrite est refusé
    Given un souscripteur "BTP Construct"
    And je souscris un contrat avec la garantie "RC_PRO" plafond 500000 franchise 300 pour une prime de 300
    When je déclare un sinistre "cyber" avec la description "Tentative de déclaration cyber sans la garantie souscrite"
    Then la déclaration est refusée avec un message contenant "CYBER non souscrite"
