# Application التزكية والأخلاق — code source

Application web statique (HTML + JS, sans build), publiée comme artifact claude.ai.

- `index.html` : styles et squelette (RTL, Amiri + IBM Plex Sans Arabic).
- `app.js` : navigation par hash (#axis-nafs, #st-nafs-3, #courses, #course-3, #iksir, #wird-2, #notes), دفتري, visionneuse de pages.
- `data/courses.json` : citations des cours 1–5, générées depuis `/mnt/project-files/courses/cours-0N.md` par `tools/parse_courses.py` (`python3 -I tools/parse_courses.py /mnt/project-files/courses data/courses.json`). Les ids (c3-26…) dépendent de l'ordre des lignes : vérifier `axes.json` après régénération.
- `data/iksir.json` : أوراد du الإكسير (pages, thèmes, citations [نص] vérifiées sur l'imprimé) + منازل à venir.
- `data/axes.json` : les 3 محاور, leurs محطات (citations cours + livre + images, وقفة, خيط).
- `data/etudes.json` : fiches d'étude des شواهد (آية، حديث، قول، أثر، قصة) tirées des PDF des cours : texte, `sharh` (ce que dit le cours, sans ajout), `axis` + `station` (rattachement aux 3 محاور), `waqfa` (question de réflexion). Pas de lien vidéo. Affichées dans la page du cours et dans la page de la محطة.
- `pdf/cours-N.pdf` : ملخّص PDF de chaque cours (1–4), téléchargeable depuis la page du cours (champ `pdf` dans `courses.json`).
- Lancer en local : `powershell -ExecutionPolicy Bypass -File tools\serve.ps1` puis http://localhost:8080.
- `pages/pN.jpg` : pages 5–19 du livre (أوراد 1–3).

Ajouter un ورد : déposer les images `pages/pN.jpg`, ajouter le ورد et ses citations dans `iksir.json`, puis rattacher les citations aux محطات dans `axes.json`.

Notes (دفتري) : stockées dans la base privée de l'artifact (capacité db, chemin data/users/<id>), avec copie locale dans le navigateur.
