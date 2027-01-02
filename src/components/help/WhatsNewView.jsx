import React, { useState, useEffect } from 'react';
import { Sparkles, CheckCircle2, Wrench, Zap, Search, Tag, Calendar, ArrowUpCircle } from 'lucide-react';
import { api } from '../../services/api';

const RELEASES = [
  {
    version: 'v1.0.47',
    date: '02/01/2027',
    title: 'Format des Prix en Mode Spécial & Taille de Police configurable pour les étiquettes',
    isLatest: true,
    highlights: [
      {
        type: 'improved',
        title: 'Format des Prix (0 / 2 décimales / Auto) appliqué au Mode Spécial',
        desc: 'Le prix imprimé sur les étiquettes en Mode Spécial suit désormais exactement votre choix dans Format des Prix (ex: 4 000 DA sans centimes ou 4 000.00 DA).'
      },
      {
        type: 'new',
        title: 'Taille de police configurable sur les étiquettes (70% à 150%)',
        desc: 'Ajustez la taille du texte des étiquettes Produit & SAV directement dans Paramètres → Imprimantes.'
      }
    ]
  },
  {
    version: 'v1.0.46',
    date: '02/01/2027',
    title: 'Thème d’affichage Grandes Icônes, Sous-Catégories du menu & Taille de Police configurable',
    highlights: [
      {
        type: 'new',
        title: 'Menu Latéral : Affichage Standard ou Grandes Icônes',
        desc: 'Dans Paramètres → Apparence, basculez entre la liste standard et une grille moderne à grandes icônes.'
      },
      {
        type: 'new',
        title: 'Regroupement par Sous-Catégories',
        desc: 'Activez les sous-catégories pour classer chaque module (Ventes & Caisse, Atelier & SAV, Stock & Achats, Finances & Clients, Administration).'
      },
      {
        type: 'new',
        title: 'Taille de Police (Font Size) configurable',
        desc: 'Ajustez la taille globale du texte de 11px à 20px (ou via les raccourcis Petit / Standard / Grand / Très Grand).'
      }
    ]
  },
  {
    version: 'v1.0.45',
    date: '02/01/2027',
    title: 'Style exact étiquette Produit Mode Spécial (marge haute nette & Prix uniforme)',
    highlights: [
      {
        type: 'fix',
        title: 'Mise en page exacte étiquette Produit (Mode Spécial)',
        desc: 'Ajout d’une marge haute propre évitant toute coupure du titre, suppression du style italique géant sur le prix et affichage uniforme « Prix : 4 000.00 DA ».'
      }
    ]
  },
  {
    version: 'v1.0.44',
    date: '02/01/2027',
    title: 'Correctif étiquettes Mode Spécial (Produit 40x20 sans coupure & SAV sans « Smartphone » + Date/Heure)',
    highlights: [
      {
        type: 'fix',
        title: 'Étiquette Produit Mode Spécial (40x20 / 45x35)',
        desc: 'Mise en page calibrée au millimètre pour afficher le nom complet, le code-barres, le numéro et le prix sans aucune coupure.'
      },
      {
        type: 'fix',
        title: 'Étiquette SAV Mode Spécial : données saisies uniquement + Date & Heure',
        desc: 'Suppression automatique du type générique (ex: Smartphone) au profit des données saisies (Marque / Modèle), et affichage complet du client, téléphone, date et heure.'
      }
    ]
  },
  {
    version: 'v1.0.43',
    date: '02/01/2027',
    title: 'Mode Spécial d’Impression (Sans Logo & Modèles d’étiquettes Pro Produit / SAV)',
    highlights: [
      {
        type: 'new',
        title: 'Mode Spécial d’Impression dans Paramètres',
        desc: 'Activez en 1 clic les paramètres automatiques : sans logo sur tickets/SAV, sans en-tête magasin sur étiquettes, et impression directe silencieuse.'
      },
      {
        type: 'new',
        title: 'Modèles d’étiquettes Produits (40x20 / 45x35 — Avec ou Sans Prix)',
        desc: 'Étiquettes épurées et centrées affichant uniquement la désignation, le code-barres haute netteté et le prix optionnel.'
      },
      {
        type: 'new',
        title: 'Modèle d’étiquette SAV Réception en Tableau encadré',
        desc: 'Présentation compacte en tableau (Appareil en haut, Panne + Code-barres au centre, Client / Tél / Réception N° & Date en bas) sans logo.'
      }
    ]
  },
  {
    version: 'v1.0.42',
    date: '30/12/2026',
    title: 'Correctif calcul Bénéfice Net sur retours (suppression de la double déduction x2)',
    highlights: [
      {
        type: 'fix',
        title: 'Calcul exact du Bénéfice Net après retour',
        desc: 'Correction de la double déduction (x2) lorsque le bon et son retour sont dans la même période, et ajustement du coût d’achat sur les quantités nettes après retour.'
      }
    ]
  },
  {
    version: 'v1.0.41',
    date: '30/12/2026',
    title: 'Retours avancés (Cassé -> Pertes vs Stock, Décaissement, Bénéfice Net) & POS -Quantité / Flèches',
    highlights: [
      {
        type: 'improved',
        title: 'KPI Bénéfice Net & Retours versés',
        desc: 'Lors d’un retour, seul le bénéfice correspondant au montant effectivement versé est retiré du Bénéfice Net (aucune déduction si non payé).'
      },
      {
        type: 'new',
        title: 'Cause du retour (Cassé -> Perte / Autre -> Stock) & Montant à décaisser',
        desc: 'Choisissez si un article retourné est cassé (ajouté aux Pertes KPI sans remise en stock) ou normal (réintégré en stock), avec saisie libre du montant de décaissement.'
      },
      {
        type: 'new',
        title: 'POS : Quantité négative (-quantite) = Retour automatique',
        desc: 'Saisir une quantité négative dans le panier POS (ou -2*code) enregistre automatiquement un bon de retour et réincrémente le stock.'
      },
      {
        type: 'improved',
        title: 'POS : Navigation flèches dans la recherche & champ client initialisé à vide',
        desc: 'Parcourez la liste déroulante des produits recherchés avec les flèches Haut/Bas + Entrée, et profitez d’un champ client libre prêt à la saisie.'
      }
    ]
  },
  {
    version: 'v1.0.40',
    date: '30/12/2026',
    title: 'KPI Somme de Retours, POS Flèches/F4/Catalogue, Impressions 80mm directes & Dates modifiables',
    highlights: [
      {
        type: 'new',
        title: 'KPI « Somme de Retours » & retours partiels/impayés',
        desc: 'Nouvelle carte KPI dédiée aux retours sur le Tableau de Bord (séparée des charges). Sur un retour lié à un bon impayé ou partiel, seul le montant versé s’ajoute aux retours et le reste impayé est supprimé.'
      },
      {
        type: 'new',
        title: 'POS : Flèches Haut/Bas, F4 Quantité & Modal Produits sur Entrée',
        desc: 'Naviguez dans le panier avec les flèches, appuyez sur F4 pour modifier directement la quantité de l’article choisi, et appuyez sur Entrée dans la barre de recherche vide pour ouvrir le catalogue avec filtre Stock Positif / Stock Nul.'
      },
      {
        type: 'improved',
        title: 'Stock : Packs exclus du CA Stock & défauts à 0',
        desc: 'Les packs ne sont plus ajoutés à la valorisation du stock (leurs composants étant déjà comptés), et les champs quantité / seuil d’alerte démarrent à 0.'
      },
      {
        type: 'improved',
        title: 'Impression directe 80mm rapide (Situation Client & Bons de Commande)',
        desc: 'Impression instantanée et silencieuse (sans confirmation ni boîte de dialogue) directement sur l’imprimante 80mm, en excluant automatiquement les imprimantes d’étiquettes.'
      },
      {
        type: 'new',
        title: 'Date modifiable sur Versements, Encaissements & Décaissements',
        desc: 'Un champ Date initialisé à la date du jour permet d’enregistrer ou de antidater librement les versements clients/fournisseurs et les opérations de caisse.'
      },
      {
        type: 'fix',
        title: 'Code Bon de Commande (BC) sans tiret',
        desc: 'Les codes BC sont désormais enregistrés au format compact sans tiret (ex : BC2026120001).'
      }
    ]
  },
  {
    version: 'v1.0.39',
    date: '26/12/2026',
    title: 'SAV Complet (Standard & Dinateck), WhatsApp auto sur Livré & Connexion sécurisée',
    highlights: [
      {
        type: 'new',
        title: 'Réception SAV enrichie (Standard & Dinateck)',
        desc: 'Ajout des champs Priorité, Délai estimé, État réception, Sous garantie, Versement/Acompte, Mode de paiement, Caisse d’encaissement et Réparateur.'
      },
      {
        type: 'improved',
        title: 'WhatsApp automatique au statut « Réparé » ou « Livré »',
        desc: 'Envoi WhatsApp disponible en Mode Standard et Dinateck, avec déclenchement automatique dès que le statut passe à Réparé ou Livré.'
      },
      {
        type: 'improved',
        title: 'Écran de connexion sécurisé',
        desc: 'Suppression du bouton Accès Direct sans mot de passe sur la page de connexion.'
      }
    ]
  },
  {
    version: 'v1.0.38',
    date: '24/12/2026',
    title: 'Photos de l’appareil en SAV, Modal Clients SAV & Filtre Vente/Réparation',
    highlights: [
      {
        type: 'new',
        title: 'Photos de l’appareil en panne (Ajout, Modif, Suppression)',
        desc: 'Ajoutez plusieurs photos à la réception d’une réparation, modifiez-les, supprimez-les ou agrandissez-les depuis la fiche SAV.'
      },
      {
        type: 'new',
        title: 'Modal Clients SAV & Filtre Clients Vente / Réparation',
        desc: 'Modal complet des clients SAV (soldes, dettes, téléphone, ajout/modif/suppression) et filtre dédié dans Clients & Dettes.'
      },
      {
        type: 'improved',
        title: 'WhatsApp SAV sur tous les changements de statut',
        desc: 'Ouverture automatique WhatsApp vérifiée sur Liste, Kanban, Calendrier et Fiche dès que le statut passe à Réparé.'
      }
    ]
  },
  {
    version: 'v1.0.37',
    date: '23/12/2026',
    title: 'Correction des couleurs du modal Sortie Atelier & Bouton WhatsApp visible',
    highlights: [
      {
        type: 'fix',
        title: 'Lisibilité du modal Sortie Téléphone',
        desc: 'Correction du contraste texte/fond dans l’en-tête du modal Sortie Atelier (Client, Tél, IMEI/Série).'
      },
      {
        type: 'improved',
        title: 'Bouton WhatsApp accessible partout dans le SAV',
        desc: 'Bouton « WhatsApp » / « Envoyer WhatsApp » disponible directement sur chaque ligne de la liste, dans la fiche réparation et dans le modal Sortie Téléphone.'
      }
    ]
  },
  {
    version: 'v1.0.36',
    date: '23/12/2026',
    title: 'SAV : Schéma 3×3, Clients SAV dédiés, WhatsApp auto & Icône barre des tâches',
    highlights: [
      {
        type: 'new',
        title: 'Schéma de déverrouillage & Clients SAV dédiés',
        desc: 'Ajout du schéma 3×3 optionnel sur les réparations et d’une base Clients SAV séparée avec historique des réparations, soldes et versements.'
      },
      {
        type: 'new',
        title: 'Notification WhatsApp SAV configurable',
        desc: 'Modèle de message et localisation configurables dans les Paramètres, avec ouverture WhatsApp automatique lorsque la réparation passe à « Réparé ».'
      },
      {
        type: 'fix',
        title: 'Correctifs Invalid Date & Icône barre des tâches',
        desc: 'Correction des dates sur les Bons d’Achat du Tableau de Bord et injection de l’icône CommercePro dans la barre des tâches Windows.'
      }
    ]
  },
  {
    version: 'v1.0.35',
    date: '23/12/2026',
    title: 'Correction d’affichage et alignement de la caisse POS',
    highlights: [
      {
        type: 'fix',
        title: 'Suppression du chevauchement des boutons dans le POS',
        desc: 'Alignement propre des sélecteurs Tarifs / Client Comptoir et des boutons d’impression (SPRT 80, Facture A4, Exporter PDF, Imprimer) dans le panneau de détail.'
      }
    ]
  },
  {
    version: 'v1.0.34',
    date: '22/12/2026',
    title: 'Essai gratuit automatique de 3 jours pour les nouveaux utilisateurs',
    highlights: [
      {
        type: 'new',
        title: 'Activation automatique d’un essai gratuit de 3 jours',
        desc: 'Tout nouvel utilisateur qui télécharge et installe CommercePro bénéficie immédiatement de 3 jours d’essai gratuit complet, sans affecter les licences déjà activées.'
      }
    ]
  },
  {
    version: 'v1.0.33',
    date: '22/12/2026',
    title: 'Correction du décalage d’une heure entre les bons et l’heure',
    highlights: [
      {
        type: 'fix',
        title: 'Alignement exact de l’heure des bons & tickets',
        desc: 'Normalisation des dates SQLite UTC vers l’heure locale sur les bons, les tickets, le Tableau de Bord et l’Historique (suppression du décalage de -1h).'
      }
    ]
  },
  {
    version: 'v1.0.32',
    date: '22/12/2026',
    title: 'Mode Plein Écran (F11) & Écran de connexion épuré',
    highlights: [
      {
        type: 'new',
        title: 'Option Plein Écran (F11)',
        desc: 'Bouton Plein écran dans la barre supérieure et dans les Paramètres, avec support du raccourci clavier F11.'
      },
      {
        type: 'improved',
        title: 'Écran de connexion simplifié',
        desc: 'Suppression des mentions et badges en bas de la fenêtre de connexion.'
      }
    ]
  },
  {
    version: 'v1.0.31',
    date: '22/12/2026',
    title: 'Module SAV & Réparations activable / désactivable',
    highlights: [
      {
        type: 'new',
        title: 'Activation / Désactivation du module SAV & Réparations',
        desc: 'Nouvel interrupteur dans les Paramètres permettant de masquer ou d’afficher le module SAV & Réparations dans le menu latéral et les onglets.'
      }
    ]
  },
  {
    version: 'v1.0.30',
    date: '22/12/2026',
    title: 'Amélioration visuelle des sections Nouveautés & Documentation',
    highlights: [
      {
        type: 'improved',
        title: 'Couleurs et contraste haute lisibilité',
        desc: 'En-têtes harmonisés avec le thème CommercePro (cartes blanches, texte sombre net, icônes et badges contrastés).'
      }
    ]
  },
  {
    version: 'v1.0.29',
    date: '22/12/2026',
    title: 'Nouvelles sections Nouveautés & Documentation complète',
    highlights: [
      {
        type: 'new',
        title: 'Section Nouveautés dans le menu latéral',
        desc: 'Consultez à tout moment les changements de la dernière version, l’historique des mises à jour et lancez la vérification en 1 clic.'
      },
      {
        type: 'new',
        title: 'Documentation & Guide d’utilisation complet',
        desc: 'Mode d’emploi détaillé étape par étape pour chaque module (POS, Tableau de Bord, Bons, Stock & Packs, Fournisseurs, Clients, Retours, SAV, Caisse, Historique, Paramètres) avec recherche rapide.'
      }
    ]
  },
  {
    version: 'v1.0.28',
    date: '19/12/2026',
    title: 'Horloge interne du logiciel & Paramètres avancés',
    highlights: [
      {
        type: 'new',
        title: 'Réglage Date & Heure du logiciel dans les Paramètres',
        desc: 'Nouveau champ Date & Heure à côté du format d’affichage (24h / AM-PM) pour définir l’horloge interne de CommercePro (avec persistance SQLite et bouton « Heure PC » pour réinitialiser).'
      },
      {
        type: 'improved',
        title: 'Synchronisation des ventes et des filtres temporels',
        desc: 'Les nouvelles ventes/bons et les filtres Aujourd’hui / Hier / Semaine / Mois du Tableau de Bord, des Bons et de l’Historique utilisent l’horloge configurée.'
      }
    ]
  },
  {
    version: 'v1.0.27',
    date: '19/12/2026',
    title: 'Modification Date/Heure des Bons & Format 24h / AM-PM',
    highlights: [
      {
        type: 'new',
        title: 'Modification de la Date & Heure sur les Bons',
        desc: 'Champ Date & Heure du Bon lors de l’édition d’un bon de commande ou d’une facture, avec mise à jour automatique des écritures de caisse liées.'
      },
      {
        type: 'new',
        title: 'Format de l’heure 24h ou 12h AM/PM',
        desc: 'Option dans les Paramètres pour choisir l’affichage 24h (19:35) ou 12h AM/PM (07:35 PM) dans tout le logiciel et les impressions.'
      }
    ]
  },
  {
    version: 'v1.0.26',
    date: '18/12/2026',
    title: 'Création de produit : Quantité & Seuil d’alerte initiaux à 0',
    highlights: [
      {
        type: 'improved',
        title: 'Valeurs par défaut à 0',
        desc: 'Lors de la création d’un nouveau produit, la quantité initiale et le seuil d’alerte démarrent à 0 (au lieu de 10 et 5) et la valeur 0 est strictement respectée.'
      }
    ]
  },
  {
    version: 'v1.0.25',
    date: '18/12/2026',
    title: 'Nettoyage automatique des écritures de caisse orphelines',
    highlights: [
      {
        type: 'fix',
        title: 'Alignement Argent en caisse & Bons supprimés',
        desc: 'Nettoyage automatique au démarrage des anciennes écritures de caisse liées à des bons supprimés avant la v1.0.20.'
      }
    ]
  },
  {
    version: 'v1.0.24',
    date: '18/12/2026',
    title: 'Détails Max dans l’Historique & Correction modification document',
    highlights: [
      {
        type: 'new',
        title: 'Bouton Détails dans l’Historique des Opérations',
        desc: 'Chaque ligne dispose d’un bouton Détails ouvrant une fenêtre complète avec articles, prix, vendeur, mode de règlement, caisse et motif complet.'
      },
      {
        type: 'fix',
        title: 'Correction erreur lors de la modification d’un bon',
        desc: 'Résolution de l’erreur « tiersNom is not defined » lors de l’enregistrement des modifications d’un bon de commande.'
      }
    ]
  },
  {
    version: 'v1.0.23',
    date: '18/12/2026',
    title: 'Journal & Filtres Suppressions et Modifications',
    highlights: [
      {
        type: 'new',
        title: 'Traçabilité complète des Suppressions & Modifications',
        desc: 'Chaque suppression et chaque modification (ventes, achats, produits, clients, fournisseurs, SAV, caisse, pertes) est enregistrée et filtrable dans Historique Opérations.'
      }
    ]
  },
  {
    version: 'v1.0.22',
    date: '18/12/2026',
    title: 'Pagination dans le Tableau de Bord',
    highlights: [
      {
        type: 'improved',
        title: 'Pagination des Bons de Commande & Bons d’Achat',
        desc: 'Navigation par pages (15 lignes par page, jusqu’à 500 documents) directement dans le Tableau de Bord.'
      }
    ]
  },
  {
    version: 'v1.0.21',
    date: '18/12/2026',
    title: 'Ré-intégration complète du stock sur les Retours',
    highlights: [
      {
        type: 'fix',
        title: 'Stock mis à jour sur retour (Produits, Packs & Séries)',
        desc: 'Les retours ré-incrémentent automatiquement le stock des produits simples, des composants de Packs et des Séries, et actualisent le Tableau de Bord.'
      }
    ]
  },
  {
    version: 'v1.0.20',
    date: '18/12/2026',
    title: 'Suppression d’opérations (hier & toutes dates)',
    highlights: [
      {
        type: 'fix',
        title: 'Mise à jour complète du Tableau de Bord & Caisse après suppression',
        desc: 'La suppression d’un bon supprime aussi ses écritures de caisse et ré-incrémente les composants de Packs quelle que soit la date.'
      }
    ]
  },
  {
    version: 'v1.0.19',
    date: '18/12/2026',
    title: 'Vente produits en rupture vs Packs à 0 & Impression directe',
    highlights: [
      {
        type: 'improved',
        title: 'Règles de vente Produits / Packs',
        desc: 'Les produits normaux en rupture restent vendables, tandis que les Packs à 0 sont bloqués.'
      },
      {
        type: 'fix',
        title: 'Suppression du dialogue d’impression Windows',
        desc: 'Impression directe silencieuse forcée sur le POS, les étiquettes et les documents.'
      }
    ]
  },
  {
    version: 'v1.0.18',
    date: '18/12/2026',
    title: 'Double moteur POS (Produits/Packs), Imprimante caisse & Catalogue Photos',
    highlights: [
      {
        type: 'new',
        title: 'Deux barres de recherche POS (Produits & Packs)',
        desc: 'Recherche dédiée pour les produits normaux et pour les Packs (activable/désactivable dans les Paramètres) + pagination du Catalogue Photos.'
      },
      {
        type: 'fix',
        title: 'Détection complète de l’imprimante de caisse',
        desc: 'Fusion avec Get-Printer Windows pour détecter toutes les imprimantes thermiques installées.'
      }
    ]
  }
];

const BADGE_MAP = {
  new: { label: 'Nouveau', icon: Sparkles, cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  improved: { label: 'Amélioration', icon: Zap, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  fix: { label: 'Correction', icon: Wrench, cls: 'bg-amber-50 text-amber-800 border-amber-200' }
};

export default function WhatsNewView() {
  const [search, setSearch] = useState('');
  const [installedVersion, setInstalledVersion] = useState('');

  useEffect(() => {
    if (api.update?.getVersion) {
      api.update.getVersion().then((res) => {
        if (res?.version) setInstalledVersion(res.version);
      }).catch(() => {});
    }
  }, []);

  const filtered = RELEASES.filter((rel) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      rel.version.toLowerCase().includes(q) ||
      rel.title.toLowerCase().includes(q) ||
      rel.highlights.some((h) => h.title.toLowerCase().includes(q) || h.desc.toLowerCase().includes(q))
    );
  });

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-blue-600 text-white rounded-2xl shadow-sm shrink-0">
            <Sparkles className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-black text-slate-900 tracking-tight">Nouveautés & Mises à jour</h2>
              {installedVersion && (
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-black">
                  Version installée : v{installedVersion}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 font-medium mt-1">
              Découvrez toutes les dernières améliorations, nouvelles fonctionnalités et corrections de CommercePro.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('app:open-update-modal'))}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-sm transition cursor-pointer shrink-0"
        >
          <ArrowUpCircle className="w-4 h-4" />
          <span>Vérifier les mises à jour</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher une nouveauté, une version (ex: v1.0.28, pack, horloge, impression)..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-blue-500 shadow-2xs"
        />
      </div>

      {/* Releases list */}
      <div className="space-y-4">
        {filtered.map((rel) => (
          <div
            key={rel.version}
            className={`bg-white rounded-2xl border p-5 shadow-2xs space-y-4 ${
              rel.isLatest ? 'border-blue-300 ring-2 ring-blue-500/10' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black ${
                  rel.isLatest ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'
                }`}>
                  <Tag className="w-3.5 h-3.5" />
                  {rel.version}
                </span>
                {rel.isLatest && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase">
                    Dernière version
                  </span>
                )}
                <h3 className="text-sm font-black text-slate-800">{rel.title}</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                <Calendar className="w-3.5 h-3.5" />
                {rel.date}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {rel.highlights.map((item, idx) => {
                const badge = BADGE_MAP[item.type] || BADGE_MAP.new;
                const Icon = badge.icon;
                return (
                  <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border shrink-0 mt-0.5 ${badge.cls}`}>
                      <Icon className="w-3 h-3" />
                      {badge.label}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{item.title}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400 text-xs font-semibold">
            Aucune nouveauté ne correspond à votre recherche.
          </div>
        )}
      </div>
    </div>
  );
}
