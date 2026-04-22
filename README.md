# 🚌 DP World Bus Tracking

## Lancer le projet

Ouvrez simplement `app/index.html` dans un navigateur.  
**Recommandé** : utilisez un serveur local pour éviter les restrictions CORS :

```bash
# Python
python -m http.server 8080
# ou Node
npx serve app/
```

Puis ouvrez http://localhost:8080

---

## Configurer Firebase

### 1. Créer un projet Firebase
1. Allez sur https://console.firebase.google.com
2. Cliquez **Ajouter un projet**
3. Activez **Realtime Database** (mode test pour démarrer)

### 2. Récupérer la config
Dans les paramètres du projet → **Vos applications** → **Web** → copiez l'objet `firebaseConfig`

### 3. Remplir firebase.js
Remplacez les valeurs dans `app/firebase.js` :

```js
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  databaseURL: "https://VOTRE-PROJET-default-rtdb.firebaseio.com",
  projectId: "...",
  ...
};
```

### 4. Règles de sécurité (test)
Dans Firebase Console → Realtime Database → Règles, collez :

```json
{
  "rules": {
    "bus":      { ".read": true, ".write": true },
    "requests": { ".read": true, ".write": true }
  }
}
```

---

## Structure Firebase générée automatiquement

```
bus/
  bus1/
    lat: 14.6892
    lng: -17.4467
    updatedAt: 1713800000000

requests/
  -Nxyz123abc/
    lat: 14.6890
    lng: -17.4460
    timestamp: 1713800005000
```

---

## Pages

| Page | Rôle |
|------|------|
| `index.html` | Accueil / choix du profil |
| `user.html` | Employé – carte + demande de bus |
| `driver.html` | Chauffeur – tracking GPS + liste demandes |
