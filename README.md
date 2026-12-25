# becut.fr

Site statique de l'association **Ça casse pas quatre pattes à un Bécut**, généré avec [Astro](https://astro.build) et déployé sur Netlify.

## Développement

```bash
npm install
npm run dev
```

## Contenu

| URL | Source |
|-----|--------|
| `/` | `src/pages/index.astro` |
| `/asso`, `/contact` | pages Astro |
| `/bal-imprononcable/2027` | `src/content/bal-imprononcable/2027.mdx` |
| `/rdv-becut/8` | `src/content/rdv-becut/8.yaml` |
| Fiches groupes | `src/content/acts/*.yaml` |

### Ajouter un groupe au programme

1. Créer `src/content/acts/2027-MonGroupe.yaml` (champs `year`, `id`, `title`, `time`, `imageCard`, `description`, …).
2. Ajouter la photo : `npm run migrate` adapte les images wiki, ou place des WebP dans `public/images/bal-imprononcable/2027/acts/`.
3. Dans le MDX de l'édition, insérer `<ActGrid year={2027} ids={["MonGroupe", …]} />` à l'emplacement voulu.

### Nouvelle édition du bal

1. Dupliquer `src/content/bal-imprononcable/2027.mdx` → `2028.mdx`.
2. Ajouter l'entrée dans `src/data/nav.ts` (`balEditions`).
3. Mettre à jour la page d'accueil si besoin.

## Migration depuis YesWiki

```bash
npm run migrate
```

Télécharge images et régénère les YAML actes depuis `becut.fr/?IdFiche/raw`.

## Build

```bash
npm run build
```

Sortie : `dist/` (publié par Netlify).

### Formulaire de contact

Le formulaire (`/contact`) utilise [Netlify Forms](https://docs.netlify.com/manage/forms/setup/). Après déploiement, dans **Site configuration → Forms → Form notifications**, ajoute une notification e-mail vers `collectif.becut@proton.me`.