const https = require('https');
const fs = require('fs');
const path = require('path');

function getGithubToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    const { execSync } = require('child_process');
    const out = execSync('git credential fill', { input: 'protocol=https\nhost=github.com\n', encoding: 'utf8' });
    const match = out.match(/password=(.+)/);
    if (match) return match[1].trim();
  } catch (e) {}
  return '';
}

const GITHUB_TOKEN = getGithubToken();
const OWNER = 'hakimabderrahim18';
const REPO = 'CommercePro';
const TAG = 'v1.0.6';
const NAME = 'Commerce Pro v1.0.6';
const BODY = `## Commerce Pro v1.0.6 - Mise à jour Majeure (Packs, Historique Global, PIN, CA/Reste & Réception)

### Nouveautés & Améliorations :
- **Nouvelle Facture d'Achat / Bon de Réception en onglet dédié :**
  - S'ouvre comme un véritable onglet de travail (possibilité de basculer vers POS/Stock et revenir sans perdre la saisie).
  - Création, modification et suppression de produits directement depuis le bon de réception.
- **Gestion complète des Packs multi-produits :**
  - Créez un Pack comme un produit avec son propre code-barres et plusieurs produits inclus.
  - Modifiez la composition et les quantités du Pack en direct pendant la vente au POS (décompte automatique sur chaque composant).
- **Chiffre d'Affaires, Versements, Retours & Indicateur « Reste du Versement par Jour » :**
  - Le CA comptabilise uniquement le montant versé (ventes, réparations et versements comptes clients), retours déduits.
  - Les retours ne sont plus comptés dans les charges.
  - Nouvel indicateur quotidien du Reste du Versement par jour.
- **Nouvelle section « Historique Opérations » & Filtre « Hier » :**
  - Historique unifié de toutes les opérations (Ventes, Achats, Versements, Retours, SAV, Caisse, Pertes, Stock) avec filtre de date incluant **Hier**.
- **Sécurité & Ergonomie :**
  - Code PIN activable/désactivable dans les paramètres pour protéger l'accès au Tableau de Bord et à la Gestion de Stock.
  - Correction du blocage clavier (suppression des boîtes de dialogue natives) et accélération du changement d'onglet.
  - Recherche produits sans limite d'affichage et Catalogue Photos filtré aux produits avec images.
  - Affichage explicite du **Reste** sur les bons de commande et reçus de versement, et actualisation automatique du solde client.
`;

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${JSON.stringify(parsed)}`));
          }
        } catch (e) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(body);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${body}`));
          }
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function uploadAsset(uploadUrlTemplate, filePath, assetName) {
  const uploadUrlStr = uploadUrlTemplate.replace(/\{(\?.*?)\}/, `?name=${encodeURIComponent(assetName)}`);
  const urlObj = new URL(uploadUrlStr);
  const fileSize = fs.statSync(filePath).size;
  console.log(`Uploading ${assetName} (${(fileSize / 1024 / 1024).toFixed(2)} MB)...`);

  return new Promise((resolve, reject) => {
    const fileStream = fs.createReadStream(filePath);
    const req = https.request({
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
        'User-Agent': 'CommercePro-Publisher',
        'Content-Type': 'application/zip',
        'Content-Length': fileSize
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log(`✅ Asset ${assetName} uploaded successfully!`);
          resolve(JSON.parse(body));
        } else {
          reject(new Error(`Asset upload error HTTP ${res.statusCode}: ${body}`));
        }
      });
    });

    req.on('error', reject);

    let uploaded = 0;
    fileStream.on('data', (chunk) => {
      uploaded += chunk.length;
      process.stdout.write(`\rProgress: ${((uploaded / fileSize) * 100).toFixed(1)}%`);
    });

    fileStream.on('end', () => {
      process.stdout.write('\n');
    });

    fileStream.pipe(req);
  });
}

async function main() {
  console.log(`Creating GitHub Release ${TAG} on ${OWNER}/${REPO}...`);
  
  // 1. Create or get release
  let release;
  try {
    release = await request({
      hostname: 'api.github.com',
      path: `/repos/${OWNER}/${REPO}/releases`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
        'User-Agent': 'CommercePro-Publisher',
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json'
      }
    }, JSON.stringify({
      tag_name: TAG,
      target_commitish: 'main',
      name: NAME,
      body: BODY,
      draft: false,
      prerelease: false
    }));
    console.log(`✅ Release created: ${release.html_url}`);
  } catch (err) {
    console.warn(`Release create message: ${err.message}`);
    // Check if release already exists
    release = await request({
      hostname: 'api.github.com',
      path: `/repos/${OWNER}/${REPO}/releases/tags/${TAG}`,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${GITHUB_TOKEN}`,
        'User-Agent': 'CommercePro-Publisher',
        'Accept': 'application/vnd.github.v3+json'
      }
    });
    console.log(`Using existing release: ${release.html_url}`);
  }

  // 2. Upload the zip asset
  const zipPath = path.resolve(__dirname, `../release/CommercePro-${TAG}-windows.zip`);
  if (fs.existsSync(zipPath)) {
    await uploadAsset(release.upload_url, zipPath, `CommercePro-${TAG}-windows.zip`);
  } else {
    console.error(`Zip file not found at ${zipPath}`);
  }

  console.log('🎉 Release publication complete!');
}

main().catch((err) => {
  console.error('Fatal publication error:', err);
  process.exit(1);
});
