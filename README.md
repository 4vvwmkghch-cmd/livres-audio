# NORiA

Bibliothèque personnelle de livres audio, de films et de séries, installable sur iPhone (web app).
Tout reste sur l'appareil : les fichiers sont gardés dans la mémoire du navigateur (IndexedDB), rien n'est envoyé en ligne.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure des pages : Accueil, Audio Book, Films & Série, Profil, recherche, ajout, mode veille, lecteur, barre du bas |
| `css/noria.css` | Design commun (thème sombre) : barre du bas, halo doré, mini lecteur, tuiles, recherche, ajout, menus |
| `css/livres.css` | Audio Book : carrousel des livres, fiche d'un livre, sons pour dormir, mode veille |
| `css/decouvrir.css` | Films & Série : grande affiche, filtre, fiches film et série |
| `css/profil.css` | Page Profil |
| `css/lecteur.css` | Lecteurs plein écran (audio et vidéo) |
| `js/icones.js` | Icônes Lucide (licence ISC) |
| `js/moteur.js` | Moteur : import, mémoire, métadonnées, lecture, conversion MKV, séries et films |
| `js/art.js` | Paysages et décors dessinés dans la page |
| `js/interface.js` | Pages, tuiles, fiches, recherche, ajout, favoris, watchlist, collections, temps de la semaine, sous-titres |
| `js/ambiance.js` | Mode veille et sons pour dormir (pluie, feu de bois, forêt) fabriqués dans la page |
| `js/demarrage.js` | Écran « Toucher pour entrer », musique d'ouverture et rechargement de la bibliothèque |
| `fonts/` | Polices Newsreader et Anton (licence SIL Open Font) |
| `sw.js` | Fonctionnement hors connexion |

Aucune étape de compilation : les fichiers sont servis tels quels par GitHub Pages.
