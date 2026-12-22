import React, { useState } from 'react';
import {
  BookOpen,
  Search,
  ShoppingBag,
  LayoutDashboard,
  ReceiptText,
  Package,
  Building,
  Users,
  RotateCcw,
  Wrench,
  Wallet,
  History,
  Settings,
  ChevronRight,
  CheckCircle2,
  Lightbulb
} from 'lucide-react';

const DOC_SECTIONS = [
  {
    id: 'pos',
    title: 'Caisse & Vente Directe (POS)',
    icon: ShoppingBag,
    color: 'blue',
    summary: 'Réaliser des ventes rapides au comptoir, scanner des codes-barres, gérer les Packs et imprimer les tickets.',
    guides: [
      {
        title: 'Comment effectuer une vente (produit ou code-barres)',
        steps: [
          'Ouvrez l’onglet POS 1 (ou appuyez sur + POS / F5 pour ouvrir une deuxième caisse en parallèle).',
          'Scannez directement le code-barres avec la douchette ou tapez le nom / référence dans la barre de recherche.',
          'Pour ajouter plusieurs unités rapidement, tapez par exemple 5*codebarre ou modifiez la quantité directement dans le panier.',
          'Sélectionnez le tarif (Détail, Demi-Gros, Gros, Super Gros, Série) puis choisissez le Client (ou laissez Client Comptoir).',
          'Saisissez le montant payé (ou laissez égal au total pour un paiement comptant) puis cliquez sur Valider & Imprimer.'
        ]
      },
      {
        title: 'Comment rechercher et vendre un Pack',
        steps: [
          'Utilisez la barre de recherche dédiée « Packs » (activable/désactivable dans Paramètres) ou la recherche unifiée.',
          'Un Pack n’est vendable que si tous ses composants ont un stock > 0. Si un composant est à 0, le pack est automatiquement bloqué.',
          'Une fois ajouté au panier, vous pouvez modifier la quantité du Pack et son prix avant de valider.'
        ]
      },
      {
        title: 'Utiliser le Catalogue Photos',
        steps: [
          'Cliquez sur le bouton « Catalogue Photos » en haut à droite du POS pour afficher uniquement les produits ayant une photo.',
          'Filtrez par catégorie ou par texte, puis naviguez entre les pages grâce à la barre de pagination en bas de la grille.',
          'Cliquez sur une photo pour ajouter immédiatement le produit au panier.'
        ]
      }
    ],
    tip: 'Astuce : Les produits normaux en rupture (0) restent vendables avec un avertissement, tandis que les Packs à 0 sont protégés.'
  },
  {
    id: 'dashboard',
    title: 'Tableau de Bord',
    icon: LayoutDashboard,
    color: 'indigo',
    summary: 'Suivre le chiffre d’affaires encaissé, l’argent en caisse, les bénéfices, les charges et les dettes.',
    guides: [
      {
        title: 'Comprendre les indicateurs (KPI)',
        steps: [
          'Chiffre d’Affaires (Encaissé) : Montant réellement encaissé sur les ventes + réparations livrées, déduit des retours sur la période.',
          'Argent en Caisse : Total net des mouvements de caisse (encaissements − décaissements) sur la période sélectionnée.',
          'Reste du versement : Montant non encore payé (crédit) sur les ventes de la période, avec le détail jour par jour.',
          'Versement Compte : Règlements de dettes clients encaissés séparément (n’est pas mélangé au bénéfice des ventes).',
          'Bénéfice Net : Marge brute encaissée moins les charges d’exploitation et pertes de la période.'
        ]
      },
      {
        title: 'Filtrer par date et consulter les bons',
        steps: [
          'Utilisez les boutons Tout, Aujourd’hui, Hier, Cette semaine, Ce mois ou Personnalisé en haut à droite.',
          'Basculez entre Bons de Commande (Ventes) et Bons d’Achat (Fournisseurs) en bas du Tableau de Bord et naviguez avec la pagination.'
        ]
      }
    ],
    tip: 'Sécurité : Vous pouvez protéger le Tableau de Bord par un code PIN dans Paramètres → Sécurité.'
  },
  {
    id: 'invoices',
    title: 'Bons de Commande & Factures',
    icon: ReceiptText,
    color: 'emerald',
    summary: 'Consulter, modifier (y compris date/heure), réimprimer, encaisser ou supprimer des ventes.',
    guides: [
      {
        title: 'Comment modifier un bon de commande (articles, prix, client, date/heure)',
        steps: [
          'Dans Bons de Commande & Factures (ou depuis le POS), cliquez sur l’icône Crayon (Modifier) sur la ligne du bon.',
          'Modifiez le type de pièce, la caisse, le client, la Date & Heure du Bon, les articles ou les quantités et le montant payé.',
          'Cliquez sur Enregistrer les modifications : le stock, la dette client, la caisse et le Tableau de Bord sont automatiquement recalculés.'
        ]
      },
      {
        title: 'Comment supprimer un bon ou encaisser un reste',
        steps: [
          'Pour encaisser un paiement complémentaire sur un bon partiel/non payé, ouvrez le bon ou passez par la fiche client.',
          'Pour supprimer un bon, cliquez sur l’icône Corbeille : les articles retournent en stock, la dette et les écritures de caisse sont annulées, et la suppression est tracée dans Historique Opérations.'
        ]
      }
    ]
  },
  {
    id: 'stock',
    title: 'Gestion des Stocks, Produits & Packs',
    icon: Package,
    color: 'amber',
    summary: 'Créer des produits, gérer les Packs multi-produits, imprimer des étiquettes et contrôler les seuils.',
    guides: [
      {
        title: 'Comment créer un nouveau produit',
        steps: [
          'Cliquez sur + Nouveau Produit dans Gestion du Stock (ou directement depuis un Bon de Réception Fournisseur).',
          'Renseignez le nom, les prix (achat, vente, gros, série) et éventuellement la photo ou plusieurs codes-barres.',
          'La quantité initiale et le seuil d’alerte sont par défaut à 0 : ajustez-les selon votre besoin puis enregistrez.'
        ]
      },
      {
        title: 'Comment créer un Pack multi-produits',
        steps: [
          'Dans la fenêtre Nouveau Produit, cochez l’option « Pack (Lot multi-produits) ».',
          'Ajoutez les produits composants et leur quantité dans le pack : le prix d’achat et de vente se calculent automatiquement (vous pouvez réduire le prix de vente du pack si souhaité).',
          'Le pack possède son propre code-barres et sa disponibilité est calculée en temps réel selon le stock de ses composants.'
        ]
      },
      {
        title: 'Imprimer des étiquettes QR / Code-barres',
        steps: [
          'Cliquez sur l’icône QR / Étiquette d’un produit, choisissez le nombre de copies et le format.',
          'Cliquez sur Imprimer : l’impression part directement sur votre imprimante d’étiquettes sans fenêtre de confirmation.'
        ]
      }
    ]
  },
  {
    id: 'suppliers',
    title: 'Fournisseurs & Bons de Réception (Achats)',
    icon: Building,
    color: 'purple',
    summary: 'Enregistrer les réceptions de marchandise, créer des produits à la volée et suivre les dettes fournisseurs.',
    guides: [
      {
        title: 'Comment enregistrer une facture d’achat / bon de réception',
        steps: [
          'Allez dans Fournisseurs & Achats (ou Bons de Commande → Achats) et cliquez sur + Nouvelle Facture d’Achat.',
          'Sélectionnez ou saisissez le fournisseur, puis recherchez les articles à approvisionner.',
          'Si un article n’existe pas encore, cliquez sur + Nouveau Produit directement dans la fenêtre du bon de réception.',
          'Vérifiez la TVA, la remise, le timbre fiscal et le montant réglé puis enregistrez pour incrémenter le stock automatiquement.'
        ]
      }
    ]
  },
  {
    id: 'customers',
    title: 'Clients, Dettes & Versements',
    icon: Users,
    color: 'cyan',
    summary: 'Gérer le carnet de clients, les plafonds de crédit et encaisser les versements.',
    guides: [
      {
        title: 'Comment enregistrer un versement client (règlement de dette)',
        steps: [
          'Ouvrez Clients & Dettes et cliquez sur le client concerné (ou son bouton Versement / Situation).',
          'Saisissez le montant versé, choisissez la caisse et le mode de paiement puis validez.',
          'La dette client diminue immédiatement, l’écriture apparaît dans la Caisse et dans Versement Compte du Tableau de Bord.'
        ]
      }
    ]
  },
  {
    id: 'returns',
    title: 'Retours & Avoirs',
    icon: RotateCcw,
    color: 'rose',
    summary: 'Traiter les retours clients avec ré-intégration automatique du stock et remboursement.',
    guides: [
      {
        title: 'Comment enregistrer un retour sur vente',
        steps: [
          'Depuis POS, Bons de Commande ou Retours & Avoirs, cliquez sur Retour / + Nouvel Avoir.',
          'Sélectionnez le bon concerné, indiquez la quantité retournée pour chaque article et le motif.',
          'Validez : les articles (y compris les composants de Packs et les Séries) sont automatiquement ré-ajoutés au stock et le Tableau de Bord est mis à jour.'
        ]
      }
    ]
  },
  {
    id: 'sav',
    title: 'SAV & Réparations',
    icon: Wrench,
    color: 'teal',
    summary: 'Suivre les réparations d’appareils, affecter des pièces détachées, techniciens et étiquettes.',
    guides: [
      {
        title: 'Comment gérer une réparation de la réception à la livraison',
        steps: [
          'Créez une fiche SAV avec les coordonnées client, l’appareil, la panne et le prix estimé.',
          'Ajoutez les pièces détachées utilisées (déduites du stock) et assignez le technicien.',
          'Passez le statut à LIVRÉ lors de la remise au client pour comptabiliser l’encaissement et le gain technicien.',
          'Les attributs d’impression des tickets/étiquettes SAV sont personnalisables dans les Paramètres.'
        ]
      }
    ]
  },
  {
    id: 'treasury',
    title: 'Trésorerie, Caisses, Charges & Pertes',
    icon: Wallet,
    color: 'slate',
    summary: 'Contrôler les soldes de caisses, saisir les charges d’exploitation et déclarer les pertes.',
    guides: [
      {
        title: 'Gérer les caisses, charges et pertes',
        steps: [
          'Dans Trésorerie & Caisses, créez ou sélectionnez vos caisses (Caisse 1, Caisse Maison, etc.) et enregistrez les entrées/sorties manuelles.',
          'Dans Charges & Dépenses, saisissez vos frais (loyer, électricité, salaires...) pour qu’ils soient déduits du Bénéfice Net.',
          'Dans Pertes & Casse, déclarez les articles endommagés ou perdus pour ajuster le stock et la comptabilité.'
        ]
      }
    ]
  },
  {
    id: 'history',
    title: 'Historique Global des Opérations',
    icon: History,
    color: 'blue',
    summary: 'Audit unifié de toutes les opérations, modifications et suppressions avec vue détaillée.',
    guides: [
      {
        title: 'Retrouver une opération, une modification ou une suppression',
        steps: [
          'Ouvrez Historique Opérations dans le menu latéral.',
          'Filtrez par période (Aujourd’hui, Hier, Semaine, Mois, Personnalisé) et par catégorie (Ventes, Achats, Versements, Retours, SAV, Caisse, Pertes, Stock, Modifications, Suppressions).',
          'Cliquez sur le bouton Détails sur n’importe quelle ligne pour afficher toutes les informations complètes (articles, montants, caisse, motif).'
        ]
      }
    ]
  },
  {
    id: 'settings',
    title: 'Paramètres, Horloge, Imprimantes & Sécurité',
    icon: Settings,
    color: 'indigo',
    summary: 'Configurer les imprimantes, le format d’heure AM/PM, la date/heure interne, le code PIN et les mises à jour.',
    guides: [
      {
        title: 'Configurer les imprimantes (Caisse & Étiquettes)',
        steps: [
          'Ouvrez Paramètres (en bas du menu latéral).',
          'Choisissez votre imprimante de caisse (80mm / 58mm) et votre imprimante d’étiquettes (ex: Xprinter XP-350B).',
          'Personnalisez l’en-tête du magasin, le logo et les attributs visibles sur les tickets.'
        ]
      },
      {
        title: 'Régler le format d’heure (24h / AM-PM) et la Date & Heure du logiciel',
        steps: [
          'Dans Paramètres, utilisez le sélecteur « Format d’affichage de l’heure » pour basculer entre 24h et 12h AM / PM.',
          'Juste à côté, dans « Date & Heure du logiciel », choisissez la date/heure souhaitée et cliquez sur Appliquer (ou « Heure PC » pour revenir à l’heure Windows).'
        ]
      },
      {
        title: 'Activer le code PIN et les mises à jour en 1 clic',
        steps: [
          'Activez ou désactivez le code PIN de protection pour le Tableau de Bord et la Gestion du Stock dans Paramètres → Sécurité.',
          'Cliquez sur Mise à jour (en bas à gauche) pour vérifier, télécharger et installer automatiquement la dernière version sans configuration.'
        ]
      }
    ]
  }
];

export default function DocumentationView() {
  const [search, setSearch] = useState('');
  const [activeSectionId, setActiveSectionId] = useState('ALL');

  const filteredSections = DOC_SECTIONS.filter((sec) => {
    if (activeSectionId !== 'ALL' && sec.id !== activeSectionId) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      sec.title.toLowerCase().includes(q) ||
      sec.summary.toLowerCase().includes(q) ||
      sec.guides.some(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.steps.some((s) => s.toLowerCase().includes(q))
      )
    );
  });

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-emerald-600 text-white rounded-2xl shadow-sm shrink-0">
            <BookOpen className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Documentation & Guide d’Utilisation</h2>
            <p className="text-xs text-slate-600 font-medium mt-1">
              Mode d’emploi complet de chaque section de CommercePro et réponses étape par étape à toutes vos opérations.
            </p>
          </div>
        </div>
        <span className="px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-black shrink-0">
          {DOC_SECTIONS.length} modules documentés
        </span>
      </div>

      {/* Search & Section Pills */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Comment faire pour... (ex: vendre un pack, modifier date bon, retour stock, imprimante, code PIN, AM/PM)"
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:outline-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSectionId('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
              activeSectionId === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Toutes les sections
          </button>
          {DOC_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSectionId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sec.title.split(' (')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Documentation Sections */}
      <div className="space-y-5">
        {filteredSections.map((sec) => {
          const Icon = sec.icon;
          return (
            <div key={sec.id} className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-5 bg-slate-50/80 border-b border-slate-200 flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-blue-600 text-white shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">{sec.title}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">{sec.summary}</p>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {sec.guides.map((guide, gIdx) => (
                  <div key={gIdx} className="rounded-xl border border-slate-200 p-4 bg-white space-y-2.5">
                    <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <ChevronRight className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{guide.title}</span>
                    </h4>
                    <ol className="space-y-1.5 pl-1">
                      {guide.steps.map((step, sIdx) => (
                        <li key={sIdx} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                          <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                            {sIdx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}

                {sec.tip && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                    <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{sec.tip}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredSections.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-xs font-semibold">
            Aucun guide trouvé pour cette recherche. Essayez un autre mot-clé.
          </div>
        )}
      </div>
    </div>
  );
}
