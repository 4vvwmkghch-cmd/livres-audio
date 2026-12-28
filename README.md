# NORiA

Bibliothèque personnelle de livres audio, de films et de séries, installable sur iPhone (web app).
Tout reste sur l'appareil : les fichiers sont gardés dans la mémoire du navigateur (IndexedDB), rien n'est envoyé en ligne.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure des pages : Accueil, Audio Book, Découvrir, Profil, lecteur, dock |
| `css/noria.css` | Design system : couleurs, espacements, rayons, dock flottant, tuiles, menus |
| `css/livres.css` | Univers Audio Book (livres audio) : naturel et lumineux, halo vert et jaune |
| `css/decouvrir.css` | Univers Découvrir (films et séries) : sombre et cinématographique |
| `css/profil.css` | Page Profil |
| `css/lecteur.css` | Lecteurs plein écran (audio et vidéo) |
| `js/icones.js` | Icônes Lucide (licence ISC) |
| `js/moteur.js` | Moteur : import, mémoire, métadonnées, lecture, conversion MKV, séries et films |
| `js/art.js` | Paysages et décors dessinés dans la page |
| `js/interface.js` | Pages, tuiles, favoris, watchlist, collections, historique, statistiques, sous-titres |
| `js/demarrage.js` | Écran « Toucher pour entrer », musique d'ouverture et rechargement de la bibliothèque |
| `sw.js` | Fonctionnement hors connexion |

Aucune étape de compilation : les fichiers sont servis tels quels par GitHub Pages.
