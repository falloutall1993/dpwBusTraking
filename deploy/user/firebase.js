// ⚙️ Remplacez ces valeurs par votre config Firebase réelle
const firebaseConfig = {
  apiKey: "AIzaSyCPffSSoWr_qTYRhklbxS990qTaPB6IRUE",
  authDomain: "dpwbustracking.firebaseapp.com",
  databaseURL: "https://dpwbustracking-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "dpwbustracking",
  storageBucket: "dpwbustracking.firebasestorage.app",
  messagingSenderId: "436137267093",
  appId: "1:436137267093:web:25b093267d00b08222b09c",
  measurementId: "G-CQP4F45RJF"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
